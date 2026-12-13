"""Generate data/xraydata.js from xraylib (run once; output is static).

Usage:  python tools/make_data.py
Per element (Z=1..98) stores on an energy grid (keV) with edge jumps inserted:
  mu  : CS_Total  (cm^2/g)      -> transmission, attenuation length, beta
  ph  : CS_Photo  (cm^2/g)      -> photoabsorption (absorbed dose fraction)
  fi  : Fi anomalous f' (e/atom)-> delta  (xraylib Refractive_Index_Re)
plus edges, fluorescence lines, jump ratios, fluorescence yields, core-hole widths, atomic weight, density.
"""
import json, math, os
import numpy as np
import xraylib as xl

ZMAX = 98
EMIN, EMAX, NGRID = 1.0, 200.0, 360
NAMES = ["Hydrogen", "Helium", "Lithium", "Beryllium", "Boron", "Carbon", "Nitrogen", "Oxygen", "Fluorine", "Neon", "Sodium", "Magnesium", "Aluminum", "Silicon", "Phosphorus", "Sulfur", "Chlorine", "Argon", "Potassium", "Calcium", "Scandium", "Titanium", "Vanadium", "Chromium", "Manganese", "Iron", "Cobalt", "Nickel", "Copper", "Zinc", "Gallium", "Germanium", "Arsenic", "Selenium", "Bromine", "Krypton", "Rubidium", "Strontium", "Yttrium", "Zirconium", "Niobium", "Molybdenum", "Technetium", "Ruthenium", "Rhodium", "Palladium", "Silver", "Cadmium", "Indium", "Tin", "Antimony", "Tellurium", "Iodine", "Xenon", "Cesium", "Barium", "Lanthanum", "Cerium", "Praseodymium", "Neodymium", "Promethium", "Samarium", "Europium", "Gadolinium", "Terbium", "Dysprosium", "Holmium", "Erbium", "Thulium", "Ytterbium", "Lutetium", "Hafnium", "Tantalum", "Tungsten", "Rhenium", "Osmium", "Iridium", "Platinum", "Gold", "Mercury", "Thallium", "Lead", "Bismuth", "Polonium", "Astatine", "Radon", "Francium", "Radium", "Actinium", "Thorium", "Protactinium", "Uranium", "Neptunium", "Plutonium", "Americium", "Curium", "Berkelium", "Californium"]
grid = np.geomspace(EMIN, EMAX, NGRID)

SHELLS = [("K", xl.K_SHELL), ("L1", xl.L1_SHELL), ("L2", xl.L2_SHELL), ("L3", xl.L3_SHELL),
          ("M1", xl.M1_SHELL), ("M2", xl.M2_SHELL), ("M3", xl.M3_SHELL), ("M4", xl.M4_SHELL), ("M5", xl.M5_SHELL)]
LINES = [("Ka1", xl.KL3_LINE), ("Ka2", xl.KL2_LINE), ("Kb1", xl.KM3_LINE),
         ("La1", xl.L3M5_LINE), ("La2", xl.L3M4_LINE), ("Lb1", xl.L2M4_LINE), ("Lb2", xl.L3N5_LINE),
         ("Lg1", xl.L2N4_LINE), ("Ma1", xl.M5N7_LINE)]

def safe(f, *a):
    try:
        v = f(*a)
        return v if v and math.isfinite(v) else None
    except Exception:
        return None

def r(v, n=5):
    return float(f"{v:.{n}g}")

out = []
for Z in range(1, ZMAX + 1):
    edges = {k: safe(xl.EdgeEnergy, Z, s) for k, s in SHELLS}
    lines = {k: safe(xl.LineEnergy, Z, s) for k, s in LINES}
    sh = {}
    for k, shell in SHELLS:
        if not edges.get(k):
            continue
        sh[k] = dict(j=r(safe(xl.JumpFactor, Z, shell) or 0, 4),
                     y=r(safe(xl.FluorYield, Z, shell) or 0, 4),
                     w=r((safe(xl.AtomicLevelWidth, Z, shell) or 0) * 1000, 4))  # eV
    E = list(grid)
    for e in edges.values():
        if e and EMIN < e < EMAX:
            E += [e * (1 - 1e-5), e * (1 + 1e-5)]
    E = np.unique(np.array(E))
    mu, ph, fi = [], [], []
    for e in E:
        mu.append(r(safe(xl.CS_Total, Z, e) or 0))
        ph.append(r(safe(xl.CS_Photo, Z, e) or 0))
        fi.append(r(safe(xl.Fi, Z, e) or 0, 4))
    out.append(dict(
        Z=Z, s=xl.AtomicNumberToSymbol(Z), n=NAMES[Z - 1], A=r(xl.AtomicWeight(Z), 6),
        rho=r(safe(xl.ElementDensity, Z) or 0, 5),
        edges={k: r(v * 1000, 6) for k, v in edges.items() if v},   # eV
        lines={k: r(v * 1000, 6) for k, v in lines.items() if v},   # eV
        sh=sh,  # per shell: jump ratio, fluorescence yield, core-hole width (eV)
        E=[r(e, 6) for e in E], mu=mu, ph=ph, fi=fi))

path = os.path.join(os.path.dirname(__file__), "..", "data", "xraydata.js")
with open(path, "w") as fh:
    fh.write(f"// Generated from xraylib {xl.__version__} by tools/make_data.py — do not edit.\n")
    fh.write("window.XRAYDATA=" + json.dumps(out, separators=(",", ":")) + ";\n")
print("wrote", path, os.path.getsize(path) // 1024, "kB")

# reference values for the JS self-test
ref = {}
for f, rho, e in [("SiO2", 2.2, 10.0), ("Au", 19.3, 30.0), ("H2O", 1.0, 20.0), ("Ca5(PO4)3OH", 3.16, 25.0)]:
    ref[f"{f}@{e}"] = dict(mu=xl.CS_Total_CP(f, e), delta=1 - xl.Refractive_Index_Re(f, e, rho),
                           beta=xl.Refractive_Index_Im(f, e, rho), rho=rho)
print(json.dumps(ref, indent=1))
