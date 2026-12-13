/* xcalc physics core — no DOM. Uses window.XRAYDATA (data/xraydata.js).
 * Formulas follow xraylib 4.x:
 *   mu/rho (compound)  = Σ w_i · CS_Total_i(E)
 *   delta = ρ · 4.15179082788e-4 / E² · Σ w_i (Z_i + f'_i(E)) / A_i
 *   beta  = ρ · 9.8663479e-9 / E · Σ w_i · CS_Total_i(E)
 * E in keV, ρ in g/cm³, lengths in cm unless stated.
 */
(function (root) {
  "use strict";
  const D = root.XRAYDATA || [];
  const BY_SYM = {};
  D.forEach((el) => { BY_SYM[el.s] = el; });

  const HC = 12.398419843320026; // keV·Å
  const EMIN = 1.0, EMAX = 200.0;

  // ── interpolation ────────────────────────────────────────────────────
  function bracket(arr, x) {
    let lo = 0, hi = arr.length - 1;
    if (x <= arr[0]) return 0;
    if (x >= arr[hi]) return hi - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (arr[m] > x) hi = m; else lo = m;
    }
    return lo;
  }
  function interpLogLog(E, Y, x) {
    const i = bracket(E, x);
    const y0 = Y[i], y1 = Y[i + 1];
    if (y0 <= 0 || y1 <= 0) return y0 + (y1 - y0) * (x - E[i]) / (E[i + 1] - E[i]);
    const t = Math.log(x / E[i]) / Math.log(E[i + 1] / E[i]);
    return Math.exp(Math.log(y0) + t * Math.log(y1 / y0));
  }
  function interpLin(E, Y, x) {
    const i = bracket(E, x);
    return Y[i] + (Y[i + 1] - Y[i]) * (x - E[i]) / (E[i + 1] - E[i]);
  }

  // ── formula parser ───────────────────────────────────────────────────
  // Supports: Ca5(PO4)3OH, N1.562O0.42Ar0.0093, [Fe(CN)6]3, CuSO4·5H2O (also * as separator)
  function parseFormula(input) {
    let s = (input || "").replace(/\s+/g, "");
    if (!s) throw new Error("empty formula");
    if (/^[a-z]{1,2}$/i.test(s)) s = s[0].toUpperCase() + s.slice(1).toLowerCase();
    const total = {};
    const add = (dst, src, k) => { for (const e in src) dst[e] = (dst[e] || 0) + src[e] * k; };
    for (const part of s.split(/[·*]/)) {
      const m = part.match(/^(\d+(?:\.\d+)?)(.*)$/);
      const k = m ? parseFloat(m[1]) : 1;
      const body = m ? m[2] : part;
      let pos = 0;
      const num = () => {
        const mm = body.slice(pos).match(/^\d+(?:\.\d*)?|^\.\d+/);
        if (!mm) return 1;
        pos += mm[0].length;
        return parseFloat(mm[0]);
      };
      const group = (close) => {
        const out = {};
        while (pos < body.length) {
          const c = body[pos];
          if (c === "(" || c === "[") {
            pos++;
            const inner = group(c === "(" ? ")" : "]");
            add(out, inner, num());
          } else if (c === ")" || c === "]") {
            if (c !== close) throw new Error(`unbalanced '${c}'`);
            pos++;
            return out;
          } else {
            const mm = body.slice(pos).match(/^[A-Z][a-z]?/);
            if (!mm) throw new Error(`unexpected '${c}' at position ${pos + 1}`);
            if (!BY_SYM[mm[0]]) throw new Error(`unknown element '${mm[0]}'`);
            pos += mm[0].length;
            out[mm[0]] = (out[mm[0]] || 0) + num();
          }
        }
        if (close) throw new Error(`missing '${close}'`);
        return out;
      };
      add(total, group(null), k);
    }
    if (!Object.keys(total).length) throw new Error("no elements");
    return total; // {sym: atoms}
  }

  // Material object: element list with mass fractions
  function material(formula) {
    const atoms = parseFormula(formula);
    let M = 0;
    for (const e in atoms) M += atoms[e] * BY_SYM[e].A;
    const els = Object.keys(atoms).map((e) => ({ el: BY_SYM[e], n: atoms[e], w: atoms[e] * BY_SYM[e].A / M }));
    const single = els.length === 1 ? els[0].el : null;
    return { formula, atoms, els, molarMass: M, element: single };
  }

  function muRho(mat, E) { // cm²/g
    let s = 0;
    for (const x of mat.els) s += x.w * interpLogLog(x.el.E, x.el.mu, E);
    return s;
  }
  function photoRho(mat, E) {
    let s = 0;
    for (const x of mat.els) s += x.w * interpLogLog(x.el.E, x.el.ph, E);
    return s;
  }
  function delta(mat, E, rho) {
    let s = 0;
    for (const x of mat.els) s += x.w * (x.el.Z + interpLin(x.el.E, x.el.fi, E)) / x.el.A;
    return rho * 4.15179082788e-4 / (E * E) * s;
  }
  function beta(mat, E, rho) { return muRho(mat, E) * rho * 9.8663479e-9 / E; }

  function lambdaA(E) { return HC / E; } // Å
  function energyFromLambda(lA) { return HC / lA; }

  // Energy list: "a:b:c" or "x" or "a,b,c"
  function parseEnergies(text) {
    text = (text || "").trim();
    if (!text) return [];
    if (text.includes(":")) {
      const p = text.split(":").map(Number);
      if (p.length !== 3 || p.some((v) => !isFinite(v)) || p[2] <= 0 || p[1] < p[0]) return [];
      const n = Math.floor((p[1] - p[0]) / p[2] + 1e-9) + 1;
      if (n > 20000) return [];
      return Array.from({ length: n }, (_, i) => +(p[0] + i * p[2]).toPrecision(12));
    }
    const v = text.split(/[,\s]+/).map(Number);
    return v.every((x) => isFinite(x)) ? v : [];
  }

  root.XCalc = {
    DATA: D, BY_SYM, HC, EMIN, EMAX,
    parseFormula, material, muRho, photoRho, delta, beta,
    lambdaA, energyFromLambda, parseEnergies,
  };
})(typeof window !== "undefined" ? window : globalThis);
