/* xcalc UI. Depends on Plotly + XCalc (js/xcalc.js). */
(function () {
  "use strict";
  const X = window.XCalc;
  const $ = (id) => document.getElementById(id);
  const num = (id) => { const v = parseFloat($(id).value); return isFinite(v) ? v : NaN; };

  // ── formatting ───────────────────────────────────────────────────────
  function fmt(v, p = 4) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    if (v === 0) return "0";
    const a = Math.abs(v);
    if (a >= 1e5 || a < 1e-3) return v.toExponential(p - 1).replace("e", "×10^").replace(/\^\+?(-?)0*(\d)/, "^$1$2").replace(/\^(-?\d+)/, (m, e) => sup(e));
    return (+v.toPrecision(p)).toString();
  }
  function sup(e) { const m = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" }; return [...e].map((c) => m[c]).join(""); }
  function fmtLen(cm) { // auto unit
    if (!isFinite(cm)) return "—";
    const um = cm * 1e4;
    if (um < 1) return fmt(um * 1000) + " nm";
    if (um < 1000) return fmt(um) + " µm";
    if (um < 1e4) return fmt(um / 1000) + " mm";
    if (um < 1e6) return fmt(cm) + " cm";
    return fmt(cm / 100) + " m";
  }
  function fmtTime(s) {
    if (!isFinite(s)) return "—";
    if (s < 120) return fmt(s, 3) + " s";
    if (s < 7200) return fmt(s / 60, 3) + " min";
    return fmt(s / 3600, 3) + " h";
  }
  function fmtBytes(b) {
    if (b < 1e9) return fmt(b / 1e6, 3) + " MB";
    if (b < 1e12) return fmt(b / 1e9, 3) + " GB";
    return fmt(b / 1e12, 3) + " TB";
  }
  function outGrid(el, rows) {
    el.innerHTML = rows.map((r) => r === "-" ? '<div class="sep"></div>' : `<div class="k">${r[0]}</div><div class="v">${r[1]}</div>`).join("");
  }
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const COLORS = () => ["--c1", "--c2", "--c3", "--c4", "--c5", "--c6"].map(css);

  // ── Plotly helpers ───────────────────────────────────────────────────
  function layout(title, xt, yt, extra = {}) {
    const fg = css("--fg"), grid = css("--border"), muted = css("--muted");
    const ax = (t) => ({ title: { text: t, font: { size: 12, color: muted } }, gridcolor: grid, zerolinecolor: grid, linecolor: grid, color: fg, automargin: true });
    return Object.assign({
      title: { text: title, font: { size: 13, color: fg }, x: 0.02 },
      paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
      margin: { l: 60, r: 14, t: 34, b: 44 },
      xaxis: ax(xt), yaxis: ax(yt),
      legend: { font: { color: fg, size: 11 }, bgcolor: "rgba(0,0,0,0)", orientation: "h", y: -0.22 },
      hovermode: "x unified", font: { family: "system-ui, sans-serif", color: fg },
      hoverlabel: { bgcolor: css("--card"), bordercolor: grid, font: { color: fg } },
      modebar: { bgcolor: "rgba(0,0,0,0)", color: muted, activecolor: fg },
    }, extra);
  }
  const PCFG = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ["lasso2d", "select2d"] };
  function plot(id, traces, lay) { Plotly.react(id, traces, lay, PCFG); }

  // ── tabs ─────────────────────────────────────────────────────────────
  document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  function showTab(name) {
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".tab").forEach((s) => s.classList.toggle("active", s.id === "tab-" + name));
    document.querySelectorAll("#tab-" + name + " .plot").forEach((p) => { if (p.data) Plotly.Plots.resize(p); });
    if (name === "edges" && !$("plotEl").data) selectElement(26);
    if (name === "xanes") { xanes(); nearby(); }
  }

  // ════════════════════════════ Transmission ══════════════════════════
  const PRESETS = [
    ["Air (dry, 1 atm)", "N1.5617O0.4199Ar0.0093C0.0003", 0.001205],
    ["Helium gas", "He", 0.0001664],
    ["Water", "H2O", 1.0],
    ["Ethanol", "C2H6O", 0.789],
    ["Kapton (polyimide)", "C22H10N2O5", 1.42],
    ["Mylar (PET)", "C10H8O4", 1.38],
    ["PMMA", "C5H8O2", 1.18],
    ["Polystyrene", "C8H8", 1.05],
    ["Polyethylene", "C2H4", 0.94],
    ["Polycarbonate", "C16H14O3", 1.2],
    ["PEEK", "C19H12O3", 1.32],
    ["Teflon (PTFE)", "C2F4", 2.2],
    ["Paraffin", "C25H52", 0.9],
    ["Protein (typical)", "H50C30N9O10S1", 1.35],
    ["Glucose", "C6H12O6", 1.54],
    ["Hydroxyapatite", "Ca5(PO4)3OH", 3.16],
    ["Calcite", "CaCO3", 2.71],
    ["Fused silica", "SiO2", 2.2],
    ["Quartz", "SiO2", 2.65],
    ["Sapphire", "Al2O3", 3.98],
    ["Silicon nitride", "Si3N4", 3.17],
    ["Diamond", "C", 3.51],
    ["Graphite", "C", 2.2],
    ["Boron carbide", "B4C", 2.52],
    ["Beryllium", "Be", 1.848],
    ["Aluminum", "Al", 2.699],
    ["Copper", "Cu", 8.96],
    ["Gold", "Au", 19.32],
    ["Tungsten", "W", 19.3],
    ["Lead", "Pb", 11.35],
    ["Stainless steel 304", "Fe0.70Cr0.20Ni0.09Mn0.01", 8.0],
    ["LuAG scintillator", "Lu3Al5O12", 6.73],
    ["YAG scintillator", "Y3Al5O12", 4.56],
    ["GGG scintillator", "Gd3Ga5O12", 7.08],
    ["LSO scintillator", "Lu2SiO5", 7.4],
    ["LYSO scintillator", "Lu1.8Y0.2SiO5", 7.1],
    ["CdWO4 scintillator", "CdWO4", 7.9],
    ["CsI", "CsI", 4.51],
    ["Gadox (Gd2O2S)", "Gd2O2S", 7.32],
  ];
  const PRESET_BY_FORMULA = {};
  PRESETS.forEach(([n, f, d]) => { if (!(f in PRESET_BY_FORMULA)) PRESET_BY_FORMULA[f] = [n, d]; });
  const UNITS = { nm: 1e-7, "µm": 1e-4, mm: 0.1, cm: 1, m: 100 };

  let layers = [];
  let selected = 0;
  let last = null; // last computed result, for CSV

  function presetOptions(sel) {
    return '<option value="">—</option>' + PRESETS.map((p, i) => `<option value="${i}"${String(i) === String(sel) ? " selected" : ""}>${p[0]}</option>`).join("");
  }
  function renderLayers() {
    const tb = document.querySelector("#layers tbody");
    const cols = COLORS();
    tb.innerHTML = layers.map((L, i) => `
      <tr data-i="${i}">
        <td class="swatch"><label title="Plot δ, β, attenuation length for this layer"><input type="radio" name="selLayer" ${i === selected ? "checked" : ""}><span style="background:${cols[i % cols.length]}"></span></label></td>
        <td><select class="p">${presetOptions(L.preset)}</select></td>
        <td><input class="f" value="${L.formula}" spellcheck="false"></td>
        <td><input class="d" value="${L.density}" placeholder="auto"></td>
        <td><input class="t" value="${L.thick}"> <select class="u">${Object.keys(UNITS).map((u) => `<option${u === L.unit ? " selected" : ""}>${u}</option>`).join("")}</select></td>
        <td class="info"></td>
        <td>${layers.length > 1 ? '<button class="icon del" title="Remove layer">✕</button>' : ""}</td>
      </tr>`).join("");
  }
  function readLayers() {
    document.querySelectorAll("#layers tbody tr").forEach((tr) => {
      const L = layers[+tr.dataset.i];
      L.preset = tr.querySelector(".p").value;
      L.formula = tr.querySelector(".f").value.trim();
      L.density = tr.querySelector(".d").value.trim();
      L.thick = tr.querySelector(".t").value.trim();
      L.unit = tr.querySelector(".u").value;
    });
  }
  const layersEl = $("layers");
  layersEl.addEventListener("change", (ev) => {
    const tr = ev.target.closest("tr"); if (!tr) return;
    const i = +tr.dataset.i;
    if (ev.target.name === "selLayer") { selected = i; compute(); return; }
    readLayers();
    if (ev.target.classList.contains("p") && ev.target.value !== "") {
      const p = PRESETS[+ev.target.value];
      layers[i].formula = p[1]; layers[i].density = String(p[2]);
      renderLayers();
    } else if (ev.target.classList.contains("f")) {
      layers[i].preset = ""; tr.querySelector(".p").value = "";
    }
    compute();
  });
  layersEl.addEventListener("click", (ev) => {
    if (!ev.target.classList.contains("del")) return;
    readLayers();
    const i = +ev.target.closest("tr").dataset.i;
    layers.splice(i, 1);
    if (selected >= layers.length) selected = layers.length - 1;
    renderLayers(); compute();
  });
  layersEl.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { readLayers(); compute(); } });
  $("addLayer").addEventListener("click", () => {
    readLayers();
    layers.push({ preset: "0", formula: PRESETS[0][1], density: String(PRESETS[0][2]), thick: "10", unit: "cm" });
    renderLayers(); compute();
  });
  ["energies", "refE", "targetT"].forEach((id) => $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") compute(); }));
  ["energies", "refE", "targetT"].forEach((id) => $(id).addEventListener("change", compute));
  $("logY").addEventListener("change", compute);
  $("compute").addEventListener("click", () => { readLayers(); compute(); });

  function resolveDensity(L, mat) {
    if (L.density !== "") {
      const v = parseFloat(L.density);
      if (isFinite(v) && v > 0) return [v, "user"];
    }
    const p = PRESET_BY_FORMULA[L.formula];
    if (p) return [p[1], p[0]];
    if (mat.element && mat.element.rho > 0) return [mat.element.rho, "elemental"];
    return [1.0, "unknown → 1.0 g/cm³"];
  }

  function compute() {
    readLayers();
    const msg = [];
    const rows = document.querySelectorAll("#layers tbody tr");
    const mats = [];
    layers.forEach((L, i) => {
      const tr = rows[i];
      const fIn = tr.querySelector(".f"), tIn = tr.querySelector(".t"), info = tr.querySelector(".info");
      fIn.classList.remove("bad"); tIn.classList.remove("bad"); info.textContent = "";
      let mat;
      try { mat = X.material(L.formula); } catch (e) {
        fIn.classList.add("bad"); msg.push(`<span class="err">Layer ${i + 1}: ${e.message}</span>`); mats.push(null); return;
      }
      const [rho, src] = resolveDensity(L, mat);
      const t = parseFloat(L.thick) * UNITS[L.unit];
      if (!(t >= 0)) { tIn.classList.add("bad"); msg.push(`<span class="err">Layer ${i + 1}: invalid thickness</span>`); mats.push(null); return; }
      if (src.startsWith("unknown")) msg.push(`<span class="warn">Layer ${i + 1} (${L.formula}): density unknown, using 1.0 g/cm³ — enter it.</span>`);
      info.textContent = `ρ = ${fmt(rho)} (${src}) · M = ${fmt(mat.molarMass, 5)} g/mol`;
      mats.push({ mat, rho, t, L, i });
    });
    let E = X.parseEnergies($("energies").value);
    $("energies").classList.toggle("bad", !E.length);
    const nIn = E.length;
    E = E.filter((e) => e >= X.EMIN && e <= X.EMAX);
    if (nIn && E.length < nIn) msg.push(`<span class="warn">Energies outside ${X.EMIN}–${X.EMAX} keV were dropped.</span>`);
    $("transMsg").innerHTML = msg.join("<br>");
    const good = mats.filter(Boolean);
    if (!good.length || !E.length) return;

    const cols = COLORS();
    const total = E.map(() => 1);
    const traces = [];
    good.forEach((m) => {
      m.T = E.map((e, k) => { const T = Math.exp(-X.muRho(m.mat, e) * m.rho * m.t); total[k] *= T; return T; });
      traces.push({ x: E, y: m.T, name: `${m.i + 1}: ${m.L.formula} ${m.L.thick} ${m.L.unit}`, mode: "lines", line: { color: cols[m.i % cols.length], width: good.length > 1 ? 1.4 : 2.2, dash: good.length > 1 ? "dot" : "solid" }, hovertemplate: "%{y:.4g}" });
    });
    if (good.length > 1) traces.push({ x: E, y: total, name: "Stack total", mode: "lines", line: { color: css("--fg"), width: 2.4 }, hovertemplate: "%{y:.4g}" });
    const logY = $("logY").checked;
    plot("plotT", traces, layout("Transmission", "Energy (keV)", "T", { yaxis: Object.assign(layout("", "", "T").yaxis, logY ? { type: "log", exponentformat: "power" } : { range: [0, 1.02] }) }));

    const sm = mats[selected] || good[0];
    const col = cols[sm.i % cols.length];
    const dl = E.map((e) => X.delta(sm.mat, e, sm.rho));
    const bt = E.map((e) => X.beta(sm.mat, e, sm.rho));
    const att = E.map((e) => 1e4 / (X.muRho(sm.mat, e) * sm.rho));
    const lbl = `${sm.L.formula}, ρ=${fmt(sm.rho)}`;
    const logAx = (t) => Object.assign(layout("", "", t).yaxis, { type: "log", exponentformat: "power" });
    plot("plotDB", [
      { x: E, y: dl, name: "δ", mode: "lines", line: { color: cols[0], width: 2 }, hovertemplate: "%{y:.4e}" },
      { x: E, y: bt, name: "β", mode: "lines", line: { color: cols[1], width: 2 }, hovertemplate: "%{y:.4e}" },
    ], layout(`Refractive index n = 1 − δ + iβ — ${lbl}`, "Energy (keV)", "δ, β", { yaxis: logAx("δ, β") }));
    plot("plotAtt", [{ x: E, y: att, name: "1/µ", mode: "lines", line: { color: col, width: 2 }, hovertemplate: "%{y:.4g} µm" }],
      layout(`Attenuation length (1/e) — ${lbl}`, "Energy (keV)", "µm", { yaxis: logAx("µm"), showlegend: false }));
    plot("plotDR", [{ x: E, y: dl.map((d, k) => d / bt[k]), name: "δ/β", mode: "lines", line: { color: col, width: 2 }, hovertemplate: "%{y:.4g}" }],
      layout(`δ/β (Paganin ratio) — ${lbl}`, "Energy (keV)", "δ/β", { yaxis: logAx("δ/β"), showlegend: false }));

    refTable(good);
    last = { E, good, total, dl, bt, att, sm };
  }

  function refTable(good) {
    const Er = num("refE"), Tt = num("targetT");
    const el = $("refTable");
    if (!(Er >= X.EMIN && Er <= X.EMAX)) { el.innerHTML = `<tr><td class="l">Reference energy must be ${X.EMIN}–${X.EMAX} keV</td></tr>`; return; }
    const lam = X.lambdaA(Er) * 1e-8; // cm
    let Ttot = 1, muTot = 0;
    const head = ["Layer", "ρ (g/cm³)", "t", "µ/ρ (cm²/g)", "µ (1/cm)", "Att. length", "T", "Absorbed", "Photo-abs.", "δ", "β", "δ/β", "Phase φ (rad)", "θc (mrad)", `t for T=${fmt(Tt)}`];
    const body = good.map((m) => {
      const mr = X.muRho(m.mat, Er), mu = mr * m.rho, T = Math.exp(-mu * m.t);
      const ph = X.photoRho(m.mat, Er);
      const d = X.delta(m.mat, Er, m.rho), b = X.beta(m.mat, Er, m.rho);
      Ttot *= T; muTot += mu * m.t;
      return [`${m.i + 1}: ${m.L.formula}`, fmt(m.rho), fmtLen(m.t), fmt(mr), fmt(mu), fmtLen(1 / mu), fmt(T), fmt(1 - T), fmt((1 - T) * ph / mr),
        fmt(d), fmt(b), fmt(d / b), fmt(2 * Math.PI * d * m.t / lam), fmt(Math.sqrt(2 * d) * 1e3), Tt > 0 && Tt < 1 ? fmtLen(-Math.log(Tt) / mu) : "—"];
    });
    let foot = "";
    if (good.length > 1) foot = `<tr><td class="l"><b>Stack total</b></td><td></td><td></td><td></td><td></td><td></td><td class="num"><b>${fmt(Ttot)}</b></td><td class="num">${fmt(1 - Ttot)}</td>${"<td></td>".repeat(7)}</tr>`;
    // energy at which the stack reaches target T (highest-energy crossing)
    let eT = "—";
    if (Tt > 0 && Tt < 1) {
      const Eg = Array.from({ length: 4000 }, (_, k) => X.EMIN * Math.pow(X.EMAX / X.EMIN, k / 3999));
      const Tg = Eg.map((e) => good.reduce((p, m) => p * Math.exp(-X.muRho(m.mat, e) * m.rho * m.t), 1));
      for (let k = Tg.length - 1; k > 0; k--) {
        if ((Tg[k] - Tt) * (Tg[k - 1] - Tt) <= 0) { eT = fmt(Eg[k - 1] + (Eg[k] - Eg[k - 1]) * (Tt - Tg[k - 1]) / (Tg[k] - Tg[k - 1])) + " keV"; break; }
      }
      if (eT === "—" && Tg[0] > Tt) eT = `T > ${fmt(Tt)} everywhere in 1–200 keV`;
      if (eT === "—" && Tg[Tg.length - 1] < Tt) eT = `T < ${fmt(Tt)} up to 200 keV`;
    }
    el.innerHTML = `<thead><tr>${head.map((h, k) => `<th class="${k ? "" : "l"}">${h}</th>`).join("")}</tr></thead><tbody>` +
      body.map((r) => `<tr>${r.map((c, k) => `<td class="${k ? "num" : "l"}">${c}</td>`).join("")}</tr>`).join("") + foot + "</tbody>" +
      `<caption style="caption-side:bottom;text-align:left;padding-top:8px" class="hint">E = ${fmt(Er)} keV, λ = ${fmt(X.lambdaA(Er))} Å. Photo-abs. = fraction absorbed by photoelectric effect (e.g. scintillator efficiency). φ = 2πδt/λ. θc = √(2δ). Energy where the stack transmits T = ${fmt(Tt)}: <b>${eT}</b>.</caption>`;
  }

  $("csv").addEventListener("click", () => {
    if (!last) return;
    const { E, good, total, dl, bt, att, sm } = last;
    const hdr = ["E_keV", ...good.map((m) => `T_${m.i + 1}_${m.L.formula}`), "T_total", `delta_${sm.L.formula}`, `beta_${sm.L.formula}`, `attlen_um_${sm.L.formula}`];
    const lines = [hdr.join(",")];
    E.forEach((e, k) => lines.push([e, ...good.map((m) => m.T[k].toPrecision(6)), total[k].toPrecision(6), dl[k].toPrecision(6), bt[k].toPrecision(6), att[k].toPrecision(6)].join(",")));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "xray_transmission.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // shareable state in URL hash
  function stateToHash() {
    readLayers();
    const s = { L: layers.map((L) => [L.formula, L.density, L.thick, L.unit]), e: $("energies").value, r: $("refE").value, t: $("targetT").value, s: selected };
    return "#" + encodeURIComponent(JSON.stringify(s));
  }
  $("share").addEventListener("click", async () => {
    const url = location.href.split("#")[0] + stateToHash();
    history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url); $("share").textContent = "Copied!"; } catch (e) { $("share").textContent = "Link in address bar"; }
    setTimeout(() => { $("share").textContent = "Copy link"; }, 1500);
  });
  function loadHash() {
    try {
      const s = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      layers = s.L.map(([f, d, t, u]) => ({ preset: "", formula: f, density: d, thick: t, unit: UNITS[u] ? u : "mm" }));
      $("energies").value = s.e; $("refE").value = s.r; $("targetT").value = s.t; selected = Math.min(s.s || 0, layers.length - 1);
      return layers.length > 0;
    } catch (e) { return false; }
  }

  // ════════════════════════════ Edges ═════════════════════════════════
  const EDGE_COLS = ["K", "L1", "L2", "L3", "M5"];
  const LINE_COLS = [["Ka1", "Kα₁"], ["Ka2", "Kα₂"], ["Kb1", "Kβ₁"], ["La1", "Lα₁"], ["Lb1", "Lβ₁"], ["Ma1", "Mα₁"]];
  let edgeSort = { key: "Z", dir: 1 };
  let selZ = null;
  function edgeColumns() {
    const c = [["Z", "Z"], ["s", "Symbol"], ["n", "Element"]];
    const t = $("edgeType").value;
    (t === "All" ? EDGE_COLS : [t]).forEach((e) => c.push(["e:" + e, e + " edge"]));
    if ($("showLines").checked) LINE_COLS.forEach(([k, l]) => c.push(["l:" + k, l]));
    return c;
  }
  const val = (el, key) => key.startsWith("e:") ? el.edges[key.slice(2)] : key.startsWith("l:") ? el.lines[key.slice(2)] : el[key];
  function renderEdges() {
    const q = $("edgeSearch").value.trim().toLowerCase();
    const t = $("edgeType").value;
    const mn = parseFloat($("edgeMin").value), mx = parseFloat($("edgeMax").value);
    const inR = (v) => v != null && !(isFinite(mn) && v < mn) && !(isFinite(mx) && v > mx);
    let rows = X.DATA.filter((el) => !q || el.s.toLowerCase() === q || el.n.toLowerCase().includes(q) || (q.length > 2 && el.s.toLowerCase().startsWith(q)));
    if (isFinite(mn) || isFinite(mx)) rows = rows.filter((el) => (t === "All" ? EDGE_COLS : [t]).some((e) => inR(el.edges[e])));
    else if (t !== "All") rows = rows.filter((el) => el.edges[t] != null);
    const cols = edgeColumns();
    const { key, dir } = edgeSort;
    rows = rows.slice().sort((a, b) => {
      const va = val(a, key), vb = val(b, key);
      if (va == null) return 1; if (vb == null) return -1;
      return (typeof va === "string" ? va.localeCompare(vb) : va - vb) * dir;
    });
    const fe = (v) => v == null ? "—" : v >= 1000 ? Math.round(v).toLocaleString("en-US") : (+v.toPrecision(4)).toString();
    $("edgeTable").innerHTML = `<thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${k === "s" || k === "n" ? "l" : ""}">${l}${k === key ? (dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>` +
      rows.map((el) => `<tr data-z="${el.Z}" class="${el.Z === selZ ? "sel" : ""}">${cols.map(([k]) => {
        const v = val(el, k);
        return k === "s" || k === "n" ? `<td class="l">${v}</td>` : k === "Z" ? `<td class="num">${v}</td>` : `<td class="num">${fe(v)}</td>`;
      }).join("")}</tr>`).join("") + "</tbody>";
  }
  $("edgeTable").addEventListener("click", (ev) => {
    const th = ev.target.closest("th");
    if (th) { const k = th.dataset.k; edgeSort = { key: k, dir: edgeSort.key === k ? -edgeSort.dir : 1 }; renderEdges(); return; }
    const tr = ev.target.closest("tr[data-z]");
    if (tr) selectElement(+tr.dataset.z);
  });
  ["edgeSearch", "edgeMin", "edgeMax"].forEach((id) => $(id).addEventListener("input", renderEdges));
  ["edgeType", "showLines"].forEach((id) => $(id).addEventListener("change", renderEdges));
  $("edgeClear").addEventListener("click", () => { ["edgeSearch", "edgeMin", "edgeMax"].forEach((id) => { $(id).value = ""; }); $("edgeType").value = "All"; renderEdges(); });

  function selectElement(Z) {
    selZ = Z;
    document.querySelectorAll("#edgeTable tr[data-z]").forEach((tr) => tr.classList.toggle("sel", +tr.dataset.z === Z));
    const el = X.DATA[Z - 1];
    const cols = COLORS();
    const shapes = [], ann = [];
    Object.entries(el.edges).forEach(([k, v]) => {
      const e = v / 1000; if (e < X.EMIN || e > X.EMAX) return;
      shapes.push({ type: "line", x0: e, x1: e, yref: "paper", y0: 0, y1: 1, line: { color: css("--muted"), width: 1, dash: "dot" } });
      ann.push({ x: Math.log10(e), yref: "paper", y: 1, text: k, showarrow: false, font: { size: 10, color: css("--muted") }, yanchor: "bottom" });
    });
    const logx = Object.assign(layout("", "", "").xaxis, { type: "log", title: { text: "Energy (keV)" }, exponentformat: "power" });
    const logy = Object.assign(layout("", "", "").yaxis, { type: "log", title: { text: "cm²/g" }, exponentformat: "power" });
    plot("plotEl", [
      { x: el.E, y: el.mu, name: "µ/ρ total", mode: "lines", line: { color: cols[0], width: 2 }, hovertemplate: "%{y:.4g}" },
      { x: el.E, y: el.ph, name: "photoabsorption", mode: "lines", line: { color: cols[1], width: 1.4, dash: "dash" }, hovertemplate: "%{y:.4g}" },
    ], layout(`${el.n} (${el.s}, Z = ${el.Z}) — mass attenuation, ρ = ${el.rho} g/cm³, A = ${el.A}`, "", "", { xaxis: logx, yaxis: logy, shapes, annotations: ann, margin: { l: 60, r: 14, t: 50, b: 44 } }));
  }

  // ════════════════════════════ Energy & Bragg ════════════════════════
  function cvFrom(src) {
    let E;
    const v = num(src);
    if (!(v > 0)) return;
    if (src === "cvE") E = v;
    if (src === "cvL") E = X.energyFromLambda(v);
    if (src === "cvLnm") E = X.energyFromLambda(v * 10);
    if (src === "cvK") E = X.energyFromLambda(2 * Math.PI / v);
    const L = X.lambdaA(E);
    const set = (id, x) => { if (id !== src) $(id).value = +x.toPrecision(7); };
    set("cvE", E); set("cvL", L); set("cvLnm", L / 10); set("cvK", 2 * Math.PI / L);
  }
  ["cvE", "cvL", "cvLnm", "cvK"].forEach((id) => $(id).addEventListener("input", () => cvFrom(id)));

  const DARWIN = { "3.13560": 1.33e-4, "1.92016": 5.6e-5, "1.63748": 2.7e-5, "1.04520": 8e-6, "3.26633": 3.2e-4, "2.05929": 6e-5 };
  function bragg(src) {
    const d = num("brD");
    if (!(d > 0)) return;
    let E, th;
    if (src === "brTh") {
      th = num("brTh") * Math.PI / 180; if (!(th > 0 && th < Math.PI / 2)) return;
      E = X.energyFromLambda(2 * d * Math.sin(th)); $("brE").value = +E.toPrecision(7);
    } else {
      E = num("brE"); if (!(E > 0)) return;
      const s = X.lambdaA(E) / (2 * d);
      if (s >= 1) { $("brTh").value = ""; outGrid($("brOut"), [["", `<span style="color:var(--err)">Below the minimum energy for this d (${fmt(X.energyFromLambda(2 * d))} keV)</span>`]]); return; }
      th = Math.asin(s); $("brTh").value = +(th * 180 / Math.PI).toPrecision(7);
    }
    const lam = X.lambdaA(E);
    const xt = $("brXtal").value;
    const dw = DARWIN[xt];
    const rows = [
      ["λ", fmt(lam, 6) + " Å"],
      ["θ", `${fmt(th * 180 / Math.PI, 6)}° = ${fmt(th * 1e3, 6)} mrad`],
      ["2θ (scattering)", fmt(2 * th * 180 / Math.PI, 6) + "°"],
      ["Min. energy (θ = 90°)", fmt(X.energyFromLambda(2 * d)) + " keV"],
      ["dE/dθ", fmt(E / Math.tan(th) * 1e-3 * 1000) + " eV/mrad"],
    ];
    if (dw) rows.push(["Intrinsic ΔE/E (approx.)", `${fmt(dw, 2)} → ΔE ≈ ${fmt(dw * E * 1000, 3)} eV`]);
    if (xt === "3.13560" || xt === "1.63748" || xt === "3.26633") rows.push(["Harmonics passed", `${fmt(3 * E)} keV (3rd); 2nd forbidden`]);
    else if (xt !== "custom") rows.push(["Harmonics passed", `${fmt(2 * E)}, ${fmt(3 * E)} keV …`]);
    else rows.push(["Multilayer ΔE/E", "typically 1–5 %"]);
    outGrid($("brOut"), rows);
  }
  $("brXtal").addEventListener("change", () => { if ($("brXtal").value !== "custom") $("brD").value = $("brXtal").value; bragg("brE"); });
  $("brD").addEventListener("input", () => { const o = [...$("brXtal").options].find((x) => x.value === $("brD").value.trim()); $("brXtal").value = o ? o.value : "custom"; bragg("brE"); });
  $("brE").addEventListener("input", () => bragg("brE"));
  $("brTh").addEventListener("input", () => bragg("brTh"));

  // ════════════════════════════ Phase contrast ════════════════════════
  function matOrNull(fId, rId) {
    const f = $(fId).value.trim();
    $(fId).classList.remove("bad");
    if (!f) return null;
    try {
      const m = X.material(f);
      let rho = num(rId);
      if (!(rho > 0)) rho = PRESET_BY_FORMULA[m.formula]?.[1] || (m.element ? m.element.rho : NaN);
      return { m, rho };
    } catch (e) { $(fId).classList.add("bad"); return undefined; }
  }
  function phase() {
    const E = num("phE"), p = num("phP") * 1e-6, z = num("phZ") * 1e-3, R1 = num("phR1");
    const lam = X.lambdaA(E) * 1e-10;
    const rows = [["λ", fmt(lam * 1e10) + " Å"]];
    if (E > 0 && p > 0 && z > 0) {
      let zeff = z;
      if (R1 > 0) { const M = (R1 + z) / R1; zeff = z / M; rows.push(["Geometric magnification", fmt(M, 5)], ["Effective distance z/M", fmt(zeff * 1e3) + " mm"]); }
      const NF = p * p / (lam * zeff);
      const regime = NF >= 1 ? "edge enhancement (direct contrast)" : NF >= 0.1 ? "holographic near field (multiple fringes)" : "far field";
      rows.push(
        ["Fresnel number N<sub>F</sub> = p²/(λz)", fmt(NF)],
        ["Regime", regime],
        ["First Fresnel zone √(λz)", fmt(Math.sqrt(lam * zeff) * 1e6) + " µm"],
        ["√(λz) / pixel", fmt(Math.sqrt(lam * zeff) / p)],
        "-",
        ["z for √(λz) = 1 pixel (N<sub>F</sub> = 1)", fmt(p * p / lam * 1e3) + " mm"],
        ["z for √(λz) = 2 pixels", fmt(4 * p * p / lam * 1e3) + " mm"],
      );
    }
    outGrid($("phOut"), rows);
    // Paganin
    const F = matOrNull("pgF", "pgFr"), M = matOrNull("pgM", "pgMr");
    const out = [];
    if (F && F.rho > 0 && E >= X.EMIN && E <= X.EMAX) {
      const dF = X.delta(F.m, E, F.rho), bF = X.beta(F.m, E, F.rho);
      out.push(["Feature δ", fmt(dF)], ["Feature β", fmt(bF)], ["Feature δ/β", `<b>${fmt(dF / bF)}</b>`], ["Feature attenuation length", fmtLen(1 / (X.muRho(F.m, E) * F.rho))]);
      if (M && M.rho > 0) {
        const dM = X.delta(M.m, E, M.rho), bM = X.beta(M.m, E, M.rho);
        out.push("-", ["Matrix δ", fmt(dM)], ["Matrix β", fmt(bM)], ["Matrix δ/β", fmt(dM / bM)], ["Δδ/Δβ (feature vs matrix)", `<b>${fmt((dF - dM) / (bF - bM))}</b>`]);
      } else if (M && !(M.rho > 0)) out.push(["", '<span style="color:var(--warn)">Enter matrix density</span>']);
    } else if (F && !(F.rho > 0)) out.push(["", '<span style="color:var(--warn)">Enter feature density</span>']);
    else if (F === undefined || M === undefined) out.push(["", '<span style="color:var(--err)">Cannot parse formula</span>']);
    outGrid($("pgOut"), out);
  }
  ["phE", "phP", "phZ", "phR1", "pgF", "pgFr", "pgM", "pgMr"].forEach((id) => $(id).addEventListener("input", phase));

  // ════════════════════════════ Zone plate ════════════════════════════
  function zp() {
    const pre = $("zpPre").value !== "" ? TXM.zps[+$("zpPre").value] : null;
    if (pre) { $("zpDr").value = pre[1]; $("zpD").value = pre[2]; $("zpM").value = 1; }
    ["zpD", "zpDr", "zpM"].forEach((id) => { $(id).readOnly = !!pre; $(id).title = pre ? "Fixed: specs of the installed 32-ID zone plate" : ""; });
    const E = num("zpE"), D = num("zpD") * 1e-6, dr = num("zpDr") * 1e-9, m = Math.max(1, Math.round(num("zpM")) || 1);
    if (!(E > 0 && D > 0 && dr > 0)) return;
    const lam = X.lambdaA(E) * 1e-10;
    const f = D * dr / (m * lam);
    const NA = m * lam / (2 * dr);
    const N = D / (4 * dr);
    const res = 1.22 * dr / m;
    const dof = lam / (NA * NA);
    outGrid($("zpOut"), [
      ["λ", fmt(lam * 1e10) + " Å"],
      ["Focal length f", fmt(f * 1e3) + " mm"],
      ["Numerical aperture", fmt(NA)],
      ["Number of zones N", fmt(N, 5)],
      ["Rayleigh resolution 1.22Δr/m", fmt(res * 1e9) + " nm"],
      ["Depth of focus λ/NA² (full)", fmt(dof * 1e6) + " µm"],
      ["Required E/ΔE ≥ N", `${fmt(N * m, 4)} (ΔE ≤ ${fmt(E * 1000 / (N * m), 3)} eV)`],
    ]);
    // geometry
    const mode = $("zpMode").value, txm = mode === "txm";
    $("zpVlab").classList.toggle("hide", txm);
    document.querySelectorAll("#tab-zp .txmOnly").forEach((el) => el.classList.toggle("hide", !txm));
    $("zpVlab").firstChild.textContent = mode === "mag" ? "Magnification M" : "Sample → detector L (mm)";
    if (txm) { const bin = +$("zpBin").value; $("zpPix").value = +(TXM.pix * bin / +$("zpObj").value).toFixed(4); $("zpNpx").value = Math.floor(TXM.nh / bin); }
    ["zpPix", "zpNpx"].forEach((id) => { $(id).readOnly = txm; });
    const v = num("zpV"), pix = num("zpPix") * 1e-6, npx = num("zpNpx");
    let M, txmNote = null;
    if (txm) {
      const g = txmGeom(E * 1000, D * 1e6, dr * 1e9 / m, TXM.camDist, TXM.monoOff);
      if (!g) { outGrid($("zpGeo"), [["", '<span style="color:var(--err)">No focus solution</span>']]); return; }
      M = g.M;
      txmNote = E < TXM.eMin / 1000 || E > TXM.eMax / 1000 ? '<span style="color:var(--warn)">Outside 6.5–12 keV (bl_gui energy range)</span>' : "within 6.5–12 keV ✓";
    } else if (mode === "mag") M = v;
    else {
      const r = v * 1e-3 / f;
      if (!(r >= 4)) { outGrid($("zpGeo"), [["", `<span style="color:var(--err)">L must be ≥ 4f = ${fmt(4 * f * 1e3)} mm</span>`]]); return; }
      M = ((r - 2) + Math.sqrt((r - 2) ** 2 - 4)) / 2;
    }
    if (!(M > 0)) return;
    const fg = txm ? txmGeom(E * 1000, D * 1e6, dr * 1e9 / m, TXM.camDist, TXM.monoOff).f * 1e-3 : f; // offset-corrected f in 32-ID mode
    const p = fg * (1 + 1 / M), q = fg * (1 + M);
    const effPix = pix / M;
    outGrid($("zpGeo"), [
      ["Magnification M", fmt(M, 5)],
      ["Sample → ZP  p", fmt(p * 1e3, 6) + " mm"],
      ["ZP → detector  q", fmt(q * 1e3, 6) + " mm"],
      ["Sample → detector L", fmt((p + q) * 1e3, 6) + " mm"],
      ["Effective pixel", fmt(effPix * 1e9) + " nm"],
      ["Field of view", npx > 0 ? fmt(effPix * npx * 1e6) + " µm" : "—"],
      ["Pixel vs. resolution", effPix <= res / 2 ? "Nyquist-sampled ✓" : `undersampled (need M ≥ ${fmt(2 * pix / res)})`],
    ].concat(txm ? [["Energy", txmNote], ["Fixed geometry", `L = ${TXM.camDist} mm + f, mono offset ${TXM.monoOff} eV`]] : []));
  }
  ["zpE", "zpD", "zpDr", "zpM", "zpV", "zpPix", "zpNpx"].forEach((id) => $(id).addEventListener("input", zp));
  $("zpMode").addEventListener("change", () => { if ($("zpMode").value !== "txm") $("zpV").value = $("zpMode").value === "mag" ? "67" : "3550"; zp(); });
  ["zpObj", "zpBin"].forEach((id) => $(id).addEventListener("change", zp));

  // ════════════════════════════ Tomography ════════════════════════════
  function tomo() {
    const pix = num("tmPix"), mag = num("tmMag"), W = num("tmW"), H = num("tmH"), B = +$("tmB").value;
    const range = +$("tmRange").value;
    const eff = pix / mag;
    const Wr = range === 360 ? 2 * W : W;
    outGrid($("tmOut1"), [
      ["Effective pixel", fmt(eff) + " µm"],
      ["Field of view (W × H)", `${fmt(eff * W / 1000)} × ${fmt(eff * H / 1000)} mm`],
      ["Spatial resolution (2 px)", fmt(2 * eff) + " µm"],
      ["Raw frame size", fmtBytes(W * H * B)],
      ["Recon. volume (float32)", `${fmtBytes(Wr * Wr * H * 4)} (${Wr}×${Wr}×${H})`],
    ]);
    const nyq = Math.ceil(Math.PI / 2 * Wr);
    const Nin = num("tmN"), N = Nin > 0 ? Math.round(Nin) : nyq;
    const exp = num("tmExp"), ov = num("tmOv") || 0, fd = num("tmFD") || 0;
    const frames = N + fd;
    const t = frames * (exp + ov) / 1000;
    outGrid($("tmOut2"), [
      ["Nyquist projections (π/2 · width)", nyq.toLocaleString("en-US") + (range === 360 ? " (off-axis, 2W)" : "")],
      ["Projections used", N.toLocaleString("en-US") + (Nin > 0 ? ` (${fmt(N / nyq * 100, 3)} % of Nyquist)` : "")],
      ["Angular step", fmt(range / N, 4) + "°"],
      ["Scan time", fmtTime(t)],
      ["Frame rate", fmt(1000 / (exp + ov), 4) + " fps"],
      ["Rotation speed (fly scan)", fmt(range / (N * (exp + ov) / 1000), 4) + " °/s"],
      ["Raw data size", fmtBytes(frames * W * H * B)],
      ["Data rate", fmtBytes(W * H * B * 1000 / (exp + ov)).replace(/B$/, "B/s")],
    ]);
  }
  ["tmPix", "tmMag", "tmW", "tmH", "tmN", "tmExp", "tmOv", "tmFD"].forEach((id) => $(id).addEventListener("input", tomo));
  ["tmB", "tmRange"].forEach((id) => $(id).addEventListener("change", tomo));

  // ════════════════════════════ XANES / edge planner ══════════════════
  const SHELL_ORDER = ["K", "L1", "L2", "L3", "M1", "M2", "M3", "M4", "M5"];
  const SHELL_LINES = { K: ["Ka1", "Kb1"], L3: ["La1"], L2: ["Lb1"], M5: ["Ma1"] };
  const LINE_LABEL = { Ka1: "Kα₁", Ka2: "Kα₂", Kb1: "Kβ₁", La1: "Lα₁", La2: "Lα₂", Lb1: "Lβ₁", Lb2: "Lβ₂", Lg1: "Lγ₁", Ma1: "Mα₁" };
  const inRangeEv = (ev) => ev / 1000 > X.EMIN * 1.001 && ev / 1000 < X.EMAX * 0.999;
  let xnMat = null, xnPlan = [];

  function xnUpdateSelectors() {
    const f = $("xnF").value.trim();
    $("xnF").classList.remove("bad");
    try { xnMat = X.material(f); } catch (e) { $("xnF").classList.add("bad"); xnMat = null; return false; }
    const prevEl = $("xnEl").value, prevEdge = $("xnEdge").value;
    const els = xnMat.els.map((x) => x.el).filter((el) => SHELL_ORDER.some((k) => el.edges[k] && inRangeEv(el.edges[k])));
    if (!els.length) { $("xnEl").innerHTML = ""; $("xnEdge").innerHTML = ""; return false; }
    els.sort((a, b) => b.Z - a.Z);
    $("xnEl").innerHTML = els.map((el) => `<option${el.s === prevEl ? " selected" : ""}>${el.s}</option>`).join("");
    const el = X.BY_SYM[$("xnEl").value];
    const shells = SHELL_ORDER.filter((k) => el.edges[k] && inRangeEv(el.edges[k]));
    $("xnEdge").innerHTML = shells.map((k) => `<option value="${k}"${k === prevEdge ? " selected" : ""}>${k} — ${fmt(el.edges[k], 6)} eV</option>`).join("");
    return true;
  }

  function convolve(y, kernel) {
    const n = y.length, h = (kernel.length - 1) / 2, out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0, w = 0;
      for (let j = -h; j <= h; j++) { const k = i + j; if (k < 0 || k >= n) continue; s += y[k] * kernel[j + h]; w += kernel[j + h]; }
      out[i] = s / w;
    }
    return out;
  }
  function kernelL(fwhm, step) {
    const g = fwhm / 2, h = Math.min(4000, Math.ceil(25 * g / step));
    return Array.from({ length: 2 * h + 1 }, (_, i) => { const x = (i - h) * step; return g / (x * x + g * g); });
  }
  function kernelG(fwhm, step) {
    const s = fwhm / 2.3548, h = Math.ceil(4 * s / step);
    return Array.from({ length: 2 * h + 1 }, (_, i) => { const x = (i - h) * step; return Math.exp(-x * x / (2 * s * s)); });
  }

  function xanes() {
    if (!xnUpdateSelectors()) { outGrid($("xnOut"), [["", '<span style="color:var(--err)">Enter a valid formula containing an element with an edge in 1–200 keV</span>']]); return; }
    const el = X.BY_SYM[$("xnEl").value], shell = $("xnEdge").value;
    const E0 = el.edges[shell];
    const sd = (el.sh && el.sh[shell]) || {};
    const gam = sd.w > 0 ? sd.w : 0.5;
    let rho = num("xnR");
    let rhoSrc = "user";
    if (!(rho > 0)) { rho = PRESET_BY_FORMULA[xnMat.formula]?.[1] || (xnMat.element ? xnMat.element.rho : 1); rhoSrc = PRESET_BY_FORMULA[xnMat.formula] || xnMat.element ? "auto" : "unknown → 1.0"; }
    const tcm = (num("xnT") || 0) * 1e-4;
    const res = +$("xnRes").value * E0;
    const lo = num("xnLo"), hi = num("xnHi");
    if (!(hi > lo)) return;
    const mu = (ev) => X.muRho(xnMat, ev / 1000) * rho; // 1/cm
    // tabulated grid with padding for convolution
    const pad = 25 * gam / 2 + 3 * res + 2;
    const step = Math.max(0.02, Math.min(0.1, (hi - lo) / 3000, gam / 5));
    const n = Math.ceil((hi - lo + 2 * pad) / step) + 1;
    const ev = Array.from({ length: n }, (_, i) => E0 + lo - pad + i * step);
    let y = Float64Array.from(ev, mu);
    const tab = Array.from(y);
    if (gam > 0) y = convolve(y, kernelL(gam, step));
    const muB = mu(E0 * (1 - 2e-5)), muA = mu(E0 * (1 + 2e-5));
    const dmu = muA - muB;
    const wl = num("xnWL") || 0;
    if (wl > 0) {
      const c = E0 + Math.max(2, gam), g = Math.max(gam, 1.5);
      y = y.map((v, i) => v + wl * dmu * (g * g) / ((ev[i] - c) ** 2 + g * g));
    }
    if (res > 0) y = convolve(y, kernelG(res, step));
    const keep = ev.map((e, i) => i).filter((i) => ev[i] >= E0 + lo && ev[i] <= E0 + hi);
    const X1 = keep.map((i) => ev[i] - E0);
    const cols = COLORS();
    xnPlan = scanPlan(E0);
    const yMin = Math.min(...keep.map((i) => tab[i] * tcm));
    const traces = [
      { x: X1, y: keep.map((i) => tab[i] * tcm), name: "tabulated (atomic)", mode: "lines", line: { color: css("--muted"), width: 1, dash: "dot" }, hovertemplate: "%{y:.4g}" },
      { x: X1, y: keep.map((i) => y[i] * tcm), name: `broadened (Γ=${fmt(gam, 3)} eV${res > 0 ? `, mono ${fmt(res, 2)} eV` : ""})${wl > 0 ? " + model white line" : ""}`, mode: "lines", line: { color: cols[0], width: 2.2 }, hovertemplate: "%{y:.4g}" },
    ];
    const pts = xnPlan.filter((e) => e - E0 >= lo && e - E0 <= hi);
    if (pts.length) traces.push({ x: pts.map((e) => e - E0), y: pts.map(() => yMin), name: `scan points (${xnPlan.length})`, mode: "markers", marker: { symbol: "line-ns-open", size: 8, color: cols[2] }, hovertemplate: "%{x:.2f} eV" });
    // other edges in window
    const shapes = [], ann = [];
    X.DATA.forEach((o) => SHELL_ORDER.forEach((k) => {
      const e = o.edges[k]; if (!e || (o === el && k === shell)) return;
      if (e - E0 > lo && e - E0 < hi && inRangeEv(e)) {
        shapes.push({ type: "line", x0: e - E0, x1: e - E0, yref: "paper", y0: 0, y1: 1, line: { color: xnMat.atoms[o.s] ? cols[1] : css("--border"), width: 1, dash: "dot" } });
        if (xnMat.atoms[o.s]) ann.push({ x: e - E0, yref: "paper", y: 1, text: `${o.s} ${k}`, showarrow: false, font: { size: 10, color: cols[1] }, yanchor: "bottom" });
      }
    }));
    plot("plotXn", traces, layout(`${el.s} ${shell} edge in ${xnMat.formula} — E₀ = ${fmt(E0, 6)} eV, t = ${fmt(num("xnT"))} µm`, "E − E₀ (eV)", "µt (absorbance)", { shapes, annotations: ann, margin: { l: 60, r: 14, t: 50, b: 44 } }));

    // summary
    const w = xnMat.els.find((x) => x.el === el).w;
    const dmr = dmu / rho; // Δ(µ/ρ) cm²/g
    const tOpt = 1 / dmu;
    const muHi = mu(E0 + 50);
    const lines = (SHELL_LINES[shell] || []).filter((k) => el.lines[k]).map((k) => `${LINE_LABEL[k]} ${fmt(el.lines[k], 6)} eV`).join(", ") || "—";
    const ratio = dmu / muA;
    let tUse = tOpt, note = "Δµt = 1";
    if (muHi * tOpt > 2.5) { tUse = 2.5 / muHi; note = `limited by µt(E₀+50) = 2.5 → Δµt = ${fmt(dmu * tUse, 2)}`; }
    outGrid($("xnOut"), [
      ["Edge energy E₀", `${fmt(E0, 6)} eV (λ = ${fmt(X.lambdaA(E0 / 1000), 5)} Å)`],
      ["Core-hole width Γ", fmt(sd.w, 3) + " eV"],
      ["Fluorescence yield ω", fmt(sd.y, 3)],
      ["Atomic jump ratio r", fmt(sd.j, 4)],
      ["Main emission lines", lines],
      "-",
      ["Absorber mass fraction", fmt(w * 100, 4) + " %"],
      ["Density", `${fmt(rho)} g/cm³ (${rhoSrc})`],
      ["µ below / above edge", `${fmt(muB)} / ${fmt(muA)} cm⁻¹`],
      ["Edge step Δµ", fmt(dmu) + " cm⁻¹"],
      ["At t = " + fmt(num("xnT")) + " µm", `Δµt = <b>${fmt(dmu * tcm, 3)}</b>, µt above = ${fmt(muA * tcm, 3)}, T above = ${fmt(Math.exp(-muA * tcm), 3)}`],
      ["Step / total above edge", fmt(ratio, 3)],
      "-",
      ["Optimal thickness (transmission)", `<b>${fmtLen(tUse)}</b> (${note})`],
      ["Mass for Δµt = 1, 13 mm pellet", fmt(1 / dmr * 1.327 * 1000, 3) + " mg (" + fmt(1 / dmr * 1000, 3) + " mg/cm²)"],
      $("spInst").value !== "gen"
        ? ["Full-field contrast (TXM)", dmu * tcm < 0.05 ? `<span style="color:var(--warn)">Edge step Δµt = ${fmt(dmu * tcm, 2)} is weak for transmission imaging — aim for ≳ 0.1–0.2 (thicker region or more exposure)</span>` : muA * tcm > 3 ? '<span style="color:var(--warn)">Sample too opaque above edge (µt &gt; 3) — little transmitted signal</span>' : `good (Δµt = ${fmt(dmu * tcm, 2)}, T above = ${fmt(Math.exp(-muA * tcm), 2)})`]
        : ["Suggested mode", ratio < 0.1 ? '<span style="color:var(--warn)">Fluorescence (dilute absorber: step &lt; 10 % of total µ)</span>' : (muA * tcm > 0.5 && ratio > 0.3 ? "Transmission (fluorescence would suffer self-absorption)" : "Transmission")],
    ]);
    planSummary(E0);
    txmOptics(E0);
  }

  // ── 32-ID TXM instrument data (TXMOptics optics_config.json, bl_gui, XANES GUI docs) ──
  const TXM = {
    zps: [ // label, drn nm, D µm, smallest feature nm, efficiency %
      ["30nm ZP", 30, 300, 30, 35], ["16nm ZP", 16, 150, 16, 35], ["40nm ZP", 40, 180, 20, 30],
      ["50nm ZP", 50, 180, 25, 25], ["60nm ZP", 60, 180, 30, 20]],
    pix: 3.45, nh: 6464, nv: 4852,
    camDist: 3500, monoOff: 30, // mm, eV — fixed (optics_config.json / energy_scan)
    hw: { mono: 1.0, zp: 0.1, axis: 0.05, ro: 0.25 }, // s, hardware motion/readout estimated from XANES 2D logs
    ovFrame: 0.01, ovEnergy: 30, // s, 3D XANES estimates
    eMin: 6500, eMax: 12000, // bl_gui Energy panel accepts 6.5–12 keV
    edges: [["Mn", "K"], ["Fe", "K"], ["Co", "K"], ["Ni", "K"], ["Cu", "K"], ["Zn", "K"], ["Ta", "L3"], ["W", "L3"], ["Ga", "K"],
      ["Re", "L3"], ["Os", "L3"], ["Ge", "K"], ["Ir", "L3"], ["Pt", "L3"], ["As", "K"], ["Au", "L3"], ["Se", "K"], ["Br", "K"], ["Kr", "K"], ["Rb", "K"], ["Sr", "K"]],
  };
  $("txZP").innerHTML = TXM.zps.map((z, i) => `<option value="${i}">${z[0]} — D ${z[2]} µm, Δr ${z[1]} nm</option>`).join("");
  $("xnPreset").innerHTML = '<option value="">—</option>' + TXM.edges.map(([s, k]) => {
    const e = X.BY_SYM[s].edges[k];
    const out = e < TXM.eMin || e > TXM.eMax;
    return `<option value="${s}|${k}">${s} ${k} — ${fmt(e / 1000, 5)} keV${out ? " (XANES GUI only)" : ""}</option>`;
  }).join("");
  $("zpPre").innerHTML = '<option value="">custom</option>' + TXM.zps.map((z, i) => `<option value="${i}">${z[0]} — D ${z[2]} µm, Δr ${z[1]} nm</option>`).join("");
  $("zpPre").addEventListener("change", zp);
  $("zpPre").value = "0";
  $("xnPreset").addEventListener("change", () => {
    const v = $("xnPreset").value; if (!v) return;
    const [s, k] = v.split("|");
    $("xnF").value = s; $("xnR").value = "";
    xnUpdateSelectors(); $("xnEl").value = s; xnUpdateSelectors(); $("xnEdge").value = k;
    xanes();
    $("nbE").value = +(X.BY_SYM[s].edges[k] / 1000).toFixed(5); nearby();
  });

  function txmGeom(EeV, D_um, drn_nm, camMm, offEv) {
    const lamNm = 1239.84198 / (EeV - offEv);
    if (!(lamNm > 0)) return null;
    const f = D_um * 1000 * drn_nm / lamNm * 1e-6; // mm
    const L = camMm + f;
    const disc = L * L - 4 * L * f;
    if (disc < 0) return null;
    const s = (L - Math.sqrt(disc)) / 2;
    return { f, s, q: L - s, M: (L - s) / s, lamNm };
  }

  function planMode() {
    const inst = $("spInst").value;
    if (inst === "2d") $("spGrid").value = "uni";
    $("spGrid").disabled = inst === "2d";
    const grid = $("spGrid").value;
    $("spUniBox").classList.toggle("hide", grid !== "uni");
    $("spRegBox").classList.toggle("hide", grid !== "reg");
    $("spGenBox").classList.toggle("hide", inst !== "gen");
    $("sp2dBox").classList.toggle("hide", inst !== "2d");
    $("sp3dBox").classList.toggle("hide", inst !== "3d");
    $("spRepBox").classList.toggle("hide", inst === "gen");
    return { inst, grid };
  }

  function scanPlan(E0) {
    const { inst, grid } = planMode();
    const rel = [];
    if (grid === "uni") {
      const a = num("spU0"), b = num("spU1"), st = num("spUS");
      if (st > 0 && b >= a) {
        const n = Math.floor((b - a) / st + 1e-9) + 1;
        if (inst === "3d" && n > 1 && Math.abs((n - 1) * st - (b - a)) > 1e-6) {
          // XANES window "Manual": points spread evenly from Start to End
          const sp = (b - a) / (n - 1);
          for (let i = 0; i < n; i++) rel.push(a + i * sp);
        } else for (let i = 0; i < n; i++) rel.push(a + i * st);
      }
    } else {
      const pre = num("spPre"), preS = num("spPreS"), x0 = num("spX0"), x1 = num("spX1"), xS = num("spXS"), kmax = num("spK") || 0, kS = num("spKS");
      if (preS > 0 && x0 > pre) for (let i = 0; pre + i * preS < x0 - 1e-9; i++) rel.push(pre + i * preS);
      if (xS > 0 && x1 >= x0) for (let i = 0; x0 + i * xS <= x1 + 1e-9; i++) rel.push(x0 + i * xS);
      if (kmax > 0 && kS > 0) {
        const k0 = 0.5123 * Math.sqrt(Math.max(x1, 0));
        for (let i = 1; k0 + i * kS <= kmax + 1e-9; i++) rel.push(((k0 + i * kS) / 0.5123) ** 2);
      }
    }
    return rel.length > 50000 ? [] : rel.map((e) => +(E0 + e).toFixed(2));
  }

  function planSummary(E0) {
    const { inst, grid } = planMode();
    const P = xnPlan, N = P.length;
    const warn = [];
    const rows = [
      ["Points", N.toLocaleString("en-US")],
      ["Energy range", N ? `${fmt(P[0], 6)} – ${fmt(P[N - 1], 6)} eV (${fmt(P[0] - E0, 4)} … +${fmt(P[N - 1] - E0, 4)} eV)` : "—"],
    ];
    const steps = P.slice(1).map((e, i) => e - P[i]);
    const minStep = steps.length ? Math.min(...steps) : NaN;
    if (grid === "reg" && (num("spK") || 0) > 0) rows.push(["EXAFS reach", `k = ${fmt(num("spK"))} Å⁻¹ → E₀ + ${fmt((num("spK") / 0.5123) ** 2, 4)} eV`]);
    let T = NaN;
    const R = Math.max(1, Math.round(num("spR") || 1)), I = Math.max(0, num("spI") || 0) * 60;
    if (inst === "gen") {
      T = N * ((num("spDw") || 0) + (num("spOv") || 0));
      rows.push(["Estimated time", fmtTime(T)]);
    } else if (inst === "2d") {
      const exp = num("s2Exp") || 0, every = Math.max(1, Math.round(num("s2Ref") || 1));
      const pe = Math.max(0, num("s2PE") || 0), ms = Math.max(0, num("s2MS") || 0), H = TXM.hw;
      const acq = exp + H.ro, mv = 2 * (H.axis + ms), tE = H.mono + pe, tZP = H.zp + ms;
      let nRef = 0;
      for (let i = 0; i < N; i++) if (i % every === 0 || i === N - 1) nRef++;
      const perE = tE + tZP + mv + acq;
      T = N * perE + nRef * (mv + acq);
      rows.push(["Per-energy breakdown", `E ${fmt(tE, 3)} · ZP ${fmt(tZP, 3)} · move ${fmt(mv, 3)}/${fmt(mv, 3)} · acq ${fmt(acq, 3)}/${fmt(acq, 3)} s`], ["Reference images", `${nRef} of ${N}`], ["Time per energy", `≈ ${fmt(perE + (nRef / Math.max(N, 1)) * (mv + acq), 3)} s`], ["Time per scan", fmtTime(T)]);
      if (R > 1) rows.push(["Total, " + R + " repeats", `${fmtTime(R * T + (R - 1) * I)} (interval = pause after each scan)`]);
      const st = num("spUS");
      rows.push("-", ["Type in XANES 2D → Energy range (eV)", `Start <b>${fmt(P[0], 7)}</b> · End <b>${fmt(P[N - 1], 7)}</b> · Step <b>${fmt(st, 4)}</b>`]);
      rows.push(["Output", "one HDF5 master file per scan (xanes2d_scan_NNN.h5)"]);
    } else {
      const nP = Math.max(1, Math.round(num("s3N") || 0)), exp = num("s3Exp") || 0, ov = TXM.ovFrame, fd = num("s3FD") || 0, eo = TXM.ovEnergy;
      const tomo = (nP + fd) * (exp + ov) + eo;
      T = N * tomo;
      rows.push(["Instrument overheads (fixed est.)", `${fmt(ov * 1000)} ms/frame, ${eo} s/energy (energy change, optics moves, flats)`], ["Time per tomography", fmtTime(tomo)], ["Time per XANES 3D series", fmtTime(T)]);
      if (R > 1) rows.push(["Total, " + R + " repeats", `${fmtTime((R - 1) * Math.max(I, T) + T)} (interval = start-to-start)`]);
      if (R > 1 && I > 0 && I < T) warn.push(`<span class="warn">Interval (${fmtTime(I)}) is shorter than one series (${fmtTime(T)}): repeats will run back to back.</span>`);
      const frames = N * (nP + fd);
      const bin = +$("txBin").value;
      const bytes = frames * Math.floor(TXM.nh / bin) * Math.floor(TXM.nv / bin) * 2;
      rows.push(["Frames / raw data", `${frames.toLocaleString("en-US")} · ${fmtBytes(bytes)} (ORX, bin ${bin}, 16-bit)`]);
      rows.push("-");
      if (grid === "uni") {
        rows.push(["XANES → Manual (Start/End/Step)", `Start <b>${fmt(P[0] / 1000, 7)}</b> keV · End <b>${fmt(P[N - 1] / 1000, 7)}</b> keV · Step <b>${fmt(num("spUS"), 4)}</b> eV`]);
        if (Math.abs(num("spUS") - Math.round(num("spUS"))) > 1e-9) {
          const fl = Math.floor(num("spUS"));
          const n2 = fl >= 1 ? Math.floor((P[N - 1] - P[0]) / fl + 1e-9) + 1 : NaN;
          warn.push(`<span class="warn">3D XANES script rounds the step down to a whole eV (${fl} eV → ${fmt(n2)} energies instead of ${N}). Use an integer step.</span>`);
        }
      } else {
        rows.push(["XANES → Import custom energy array", "use <b>Energy list (keV, .txt)</b> below"]);
        if (R > 1) warn.push('<span class="warn">Custom energy lists (~/energies.npy) are only guaranteed for the first repeat. For repeated 3D scans use a uniform grid (Manual) with a whole-eV step.</span>');
      }
    }
    if (inst !== "gen" && N) {
      if (P[0] < TXM.eMin || P[N - 1] > TXM.eMax) warn.push(`<span class="warn">Energies outside 6.5–12 keV: the bl_gui Energy panel refuses them; check the mono/undulator range and the ZP calibration before scanning.</span>`);
      if (minStep < 1 - 1e-9) warn.push(`<span class="warn">Step &lt; 1 eV (min. recommended by the XANES GUIs).</span>`);
      warn.push(`<span class="hint">Keep the whole range inside the bl_gui ZP Energy Calibration points (extrapolated cubic fits can run away).</span>`);
    }
    outGrid($("spOut"), rows);
    $("spWarn").innerHTML = warn.join("<br>");
  }

  function txmOptics(E0) {
    const z = TXM.zps[+$("txZP").value] || TXM.zps[0];
    const [, drn, D, feat, eff] = z;
    const cam = TXM.camDist, off = TXM.monoOff, obj = +$("txObj").value, bin = +$("txBin").value;
    const g0 = txmGeom(E0, D, drn, cam, off);
    if (!g0) { outGrid($("txOut"), [["", '<span style="color:var(--err)">No focus solution (L &lt; 4f)</span>']]); return; }
    const pxEff = (M) => TXM.pix * bin / (M * obj) * 1000; // nm
    const NA = g0.lamNm / (2 * drn);
    const dof = g0.lamNm / (NA * NA) * 1e-6; // mm
    const P = xnPlan.length ? xnPlan : [E0];
    const gs = P.map((e) => txmGeom(e, D, drn, cam, off));
    const ok = gs.every(Boolean);
    const ga = gs[0], gb = gs[gs.length - 1];
    const steps = ok ? gs.slice(1).map((g, i) => Math.abs(g.s - gs[i].s)) : [];
    const maxStep = steps.length ? Math.max(...steps) : 0;
    const nh = Math.floor(TXM.nh / bin), nv = Math.floor(TXM.nv / bin);
    const rows = [
      ["Fixed: ZP → camera · mono offset", `${cam} mm · ${off} eV`],
      ["Zone plate (fixed specs)", `D ${D} µm · Δr ${drn} nm`],
      ["At E₀ = " + fmt(E0, 6) + " eV", `λ = ${fmt(g0.lamNm * 10, 5)} Å (E − ${fmt(off)} eV offset)`],
      ["Focal length f", fmt(g0.f, 5) + " mm"],
      ["ZP position s (sample → ZP)", fmt(g0.s, 6) + " mm"],
      ["X-ray magnification M", fmt(g0.M, 4) + ` (× ${obj} objective = ${fmt(g0.M * obj, 4)})`],
      ["Effective pixel", `${fmt(pxEff(g0.M), 4)} nm (bin ${bin})`],
      ["Field of view", `${fmt(pxEff(g0.M) * nh / 1000, 4)} × ${fmt(pxEff(g0.M) * nv / 1000, 4)} µm`],
      ["Resolution (1.22 Δr / spec.)", `${fmt(1.22 * drn, 3)} nm / ${feat} nm smallest feature`],
      ["NA · depth of focus (λ/NA²)", `${fmt(NA, 3)} · ${fmt(dof * 1000, 3)} µm`],
      ["ZP efficiency (config)", eff + " %"],
    ];
    if (ok && P.length > 1) {
      const dM = (gb.M - ga.M) / ga.M;
      const shiftPx = Math.abs(dM) * nh / 2;
      rows.push("-",
        ["ZP travel over scan", `${fmt(ga.s, 6)} → ${fmt(gb.s, 6)} mm (Δ = ${fmt((gb.s - ga.s) * 1000, 4)} µm)`],
        ["Largest ZP move per step", `${fmt(maxStep * 1000, 3)} µm = ${fmt(maxStep / dof, 3)} × DOF`],
        ["Magnification change", `${fmt(dM * 100, 3)} % → edge of FOV moves ≈ ${fmt(shiftPx, 3)} px`],
        ["Effective pixel range", `${fmt(pxEff(ga.M), 5)} → ${fmt(pxEff(gb.M), 5)} nm`],
      );
      if (shiftPx > 1) rows.push(["Note", '<span style="color:var(--warn)">Rescale images to a common pixel size before XANES fitting (magnification changes &gt; 1 px across the FOV).</span>']);
      if (maxStep < dof / 4) rows.push(["Note", "ZP move per step ≪ DOF: refocusing every few energies is enough."]);
    }
    outGrid($("txOut"), rows);
    if (ok) {
      const cols = COLORS();
      const lay = layout(`${z[0]} focus tracking over the scan`, "Energy (eV)", "ZP position s (mm)", { margin: { l: 64, r: 64, t: 34, b: 44 } });
      lay.yaxis2 = Object.assign(layout("", "", "").yaxis, { overlaying: "y", side: "right", rangemode: "tozero", title: { text: "ZP move per step (µm)", font: { size: 12, color: css("--muted") } }, showgrid: false });
      const tr = [{ x: P, y: gs.map((g) => g.s), name: "ZP position s (mm)", mode: "lines", line: { color: cols[0], width: 2 }, customdata: gs.map((g) => pxEff(g.M)), hovertemplate: "%{y:.5f} mm · pixel %{customdata:.3f} nm" }];
      if (P.length > 1) tr.push(
        { x: P.slice(1), y: steps.map((v) => v * 1000), name: "ZP move per step", yaxis: "y2", type: "bar", marker: { color: cols[2], opacity: 0.55 }, hovertemplate: "%{y:.2f} µm" },
        { x: [P[0], P[P.length - 1]], y: [dof * 1000, dof * 1000], name: "depth of focus", yaxis: "y2", mode: "lines", line: { color: cols[1], width: 1.4, dash: "dash" }, hovertemplate: "DOF %{y:.1f} µm" });
      plot("plotTx", tr, lay);
    }
  }

  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $("spCsv").addEventListener("click", () => { if (xnPlan.length) download(`scan_${$("xnEl").value}_${$("xnEdge").value}_eV.csv`, "energy_eV\n" + xnPlan.join("\n") + "\n", "text/csv"); });
  $("spCsvKeV").addEventListener("click", () => { if (xnPlan.length) download(`energies_${$("xnEl").value}_${$("xnEdge").value}_keV.txt`, xnPlan.map((e) => (e / 1000).toFixed(5)).join("\n") + "\n", "text/plain"); });
  $("xnF").addEventListener("change", () => { $("xnR").value = ""; $("xnPreset").value = ""; xanes(); });
  ["xnR", "xnT", "xnLo", "xnHi", "xnWL", "spU0", "spU1", "spUS", "spPre", "spPreS", "spX0", "spX1", "spXS", "spK", "spKS", "spDw", "spOv",
    "s2Exp", "s2Ref", "s2PE", "s2MS", "s3N", "s3Exp", "s3FD", "spR", "spI"].forEach((id) => $(id).addEventListener("input", xanes));
  ["spInst", "spGrid", "txZP", "txObj", "txBin"].forEach((id) => $(id).addEventListener("change", xanes));
  ["xnEl", "xnEdge", "xnRes"].forEach((id) => $(id).addEventListener("change", () => { xanes(); if (id !== "xnRes") { $("nbE").value = +(X.BY_SYM[$("xnEl").value].edges[$("xnEdge").value] / 1000).toFixed(5); nearby(); } }));

  // edges/lines near energy
  function nearby() {
    const E = num("nbE") * 1000, W = num("nbW");
    if (!(E > 0 && W > 0)) return;
    const rows = [];
    X.DATA.forEach((o) => {
      SHELL_ORDER.forEach((k) => { const e = o.edges[k]; if (e && Math.abs(e - E) <= W) rows.push({ o, type: "edge", k, e }); });
      if ($("nbLines").checked) Object.entries(o.lines).forEach(([k, e]) => { if (Math.abs(e - E) <= W) rows.push({ o, type: "line", k, e }); });
    });
    rows.sort((a, b) => Math.abs(a.e - E) - Math.abs(b.e - E));
    $("nbTable").innerHTML = `<thead><tr><th class="l">Element</th><th class="l">Type</th><th class="l">Name</th><th>Energy (eV)</th><th>ΔE (eV)</th></tr></thead><tbody>` +
      rows.map((r) => `<tr ${r.type === "edge" ? `data-s="${r.o.s}" data-k="${r.k}"` : ""}><td class="l">${r.o.s} (${r.o.Z})</td><td class="l">${r.type}</td><td class="l">${r.type === "edge" ? r.k + " edge" : LINE_LABEL[r.k] || r.k}</td><td class="num">${fmt(r.e, 6)}</td><td class="num">${r.e - E >= 0 ? "+" : ""}${fmt(r.e - E, 4)}</td></tr>`).join("") + "</tbody>";
    // overlay of normalized edge steps (arctan = Lorentzian-broadened step)
    const cols = COLORS();
    const edges = rows.filter((r) => r.type === "edge" && inRangeEv(r.e)).slice(0, 12);
    const xs = Array.from({ length: 801 }, (_, i) => E - W + (2 * W * i) / 800);
    const traces = edges.map((r, i) => {
      const g = Math.max(0.3, (r.o.sh && r.o.sh[r.k] && r.o.sh[r.k].w) || 0.5);
      return { x: xs.map((x) => x / 1000), y: xs.map((x) => 0.5 + Math.atan((x - r.e) / (g / 2)) / Math.PI), name: `${r.o.s} ${r.k} ${fmt(r.e, 6)} eV`, mode: "lines", line: { color: cols[i % cols.length], width: 1.8, dash: i >= cols.length ? "dash" : "solid" }, hovertemplate: "%{y:.3f}" };
    });
    const shapes = rows.filter((r) => r.type === "line").map((r) => ({ type: "line", x0: r.e / 1000, x1: r.e / 1000, yref: "paper", y0: 0, y1: 1, line: { color: css("--muted"), width: 1, dash: "dot" } }));
    const ann = rows.filter((r) => r.type === "line").slice(0, 15).map((r) => ({ x: r.e / 1000, yref: "paper", y: 1, text: `${r.o.s} ${LINE_LABEL[r.k] || r.k}`, showarrow: false, textangle: -60, font: { size: 9, color: css("--muted") }, yanchor: "bottom" }));
    plot("plotNb", traces, layout(`Normalized edge steps within ±${fmt(W)} eV of ${fmt(E / 1000, 6)} keV (dotted: emission lines)`, "Energy (keV)", "normalized µ", { shapes, annotations: ann, margin: { l: 60, r: 14, t: 70, b: 70 }, hovermode: "closest", legend: Object.assign(layout("", "", "").legend, { y: -0.32 }) }));
  }
  ["nbE", "nbW"].forEach((id) => $(id).addEventListener("input", nearby));
  $("nbLines").addEventListener("change", nearby);
  $("nbTable").addEventListener("click", (ev) => {
    const tr = ev.target.closest("tr[data-s]"); if (!tr) return;
    $("xnF").value = tr.dataset.s; $("xnR").value = "";
    xnUpdateSelectors();
    $("xnEl").value = tr.dataset.s; xnUpdateSelectors(); $("xnEdge").value = tr.dataset.k;
    xanes();
  });

  // ════════════════════════════ Flux & dose ═══════════════════════════
  const QE = 1.602176634e-19;
  function ionChamber() {
    const E = num("icE"), L = num("icL");
    const [f, rhoS, WS] = $("icGas").value.split("|");
    const rho = +rhoS, W = +WS;
    let I = num("icI") * 1e-9;
    const V = num("icV"), G = num("icG");
    if (V > 0 && G > 0) I = V * G;
    if (!(E >= X.EMIN && E <= X.EMAX && L > 0 && I > 0)) { outGrid($("icOut"), [["", "Enter energy (1–200 keV), length and current"]]); return; }
    const m = X.material(f);
    const T = Math.exp(-X.muRho(m, E) * rho * L);
    const a = (1 - T) * X.photoRho(m, E) / X.muRho(m, E);
    const flux = I / QE * W / (E * 1000) / a;
    outGrid($("icOut"), [
      ["Current used", fmt(I * 1e9) + " nA"],
      ["Gas transmission", fmt(T)],
      ["Photoabsorbed fraction", fmt(a)],
      ["Incident flux", `<b>${fmt(flux)} ph/s</b>`],
      ["Flux transmitted downstream", fmt(flux * T) + " ph/s"],
      ["Beam power", fmt(flux * E * 1000 * QE * 1e3) + " mW"],
    ]);
  }
  ["icE", "icL", "icI", "icV", "icG"].forEach((id) => $(id).addEventListener("input", ionChamber));
  $("icGas").addEventListener("change", ionChamber);

  function dose() {
    const E = num("dsE"), F = num("dsF"), rho = num("dsR"), t = num("dsT") * 1e-4, tx = num("dsX");
    const b = $("dsB").value.split(/[x×*,\s]+/).map(Number).filter((v) => v > 0);
    const area = (b[0] || NaN) * (b[1] || b[0]) * 1e-8; // cm²
    let m;
    try { m = X.material($("dsM").value); $("dsM").classList.remove("bad"); } catch (e) { $("dsM").classList.add("bad"); return; }
    if (!(E >= X.EMIN && E <= X.EMAX && F > 0 && rho > 0 && t > 0 && area > 0)) { outGrid($("dsOut"), [["", "Fill in all fields (energy 1–200 keV)"]]); return; }
    const mr = X.muRho(m, E), pr = X.photoRho(m, E);
    const T = Math.exp(-mr * rho * t);
    const Ej = E * 1000 * QE;
    const absW = F * (1 - T) * (pr / mr) * Ej;
    const mass = rho * area * t / 1000; // kg
    const rate = absW / mass;
    const surf = F / area * Ej * pr * 1000; // Gy/s
    const gy = (v) => v >= 1e6 ? fmt(v / 1e6) + " MGy" : v >= 1e3 ? fmt(v / 1e3) + " kGy" : fmt(v) + " Gy";
    outGrid($("dsOut"), [
      ["Flux density", fmt(F / (area * 1e8)) + " ph/s/µm²"],
      ["Sample transmission", fmt(T)],
      ["Absorbed power", fmt(absW * 1e3) + " mW"],
      ["Mean dose rate (irradiated volume)", gy(rate) + "/s"],
      ["Entrance-surface dose rate", gy(surf) + "/s"],
      ["Mean dose per scan", `<b>${gy(rate * (tx || 0))}</b>`],
      ["Surface dose per scan", gy(surf * (tx || 0))],
    ]);
  }
  ["dsE", "dsF", "dsB", "dsM", "dsR", "dsT", "dsX"].forEach((id) => $(id).addEventListener("input", dose));

  // ── theme toggle (default dark, remembered per browser) ──────────────
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches; };
  const themeLabel = () => { $("themeBtn").textContent = isDark() ? "☀ Light" : "☾ Dark"; };
  function redrawAll() { renderLayers(); compute(); if (selZ) selectElement(selZ); xanes(); nearby(); }
  $("themeBtn").addEventListener("click", () => {
    const t = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("xcalc-theme", t); } catch (e) {}
    themeLabel(); redrawAll();
  });
  themeLabel();
  // ── theme changes → redraw plots with new colours ────────────────────
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { renderLayers(); compute(); if (selZ) selectElement(selZ); xanes(); nearby(); });

  // ── init ─────────────────────────────────────────────────────────────
  if (!window.Plotly) {
    window.Plotly = { react() {}, Plots: { resize() {} } };
    document.querySelector("main").insertAdjacentHTML("afterbegin", '<div class="card msg"><span class="warn">Plot library failed to load (offline?). Tables and numbers still work.</span></div>');
  }
  if (!loadHash()) layers = [{ preset: "17", formula: "SiO2", density: "2.2", thick: "1", unit: "mm" }];
  renderLayers();
  compute();
  renderEdges();
  cvFrom("cvE");
  bragg("brE");
  phase();
  zp();
  tomo();
  xanes();
  nearby();
  ionChamber();
  dose();
  const qt = new URLSearchParams(location.search).get("tab");
  if (qt && $("tab-" + qt)) showTab(qt);
})();
