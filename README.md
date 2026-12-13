# xcalc — X-ray calculator

Static web page with X-ray calculators for synchrotron imaging / spectroscopy, extending the
*X-ray Tools* of the pystream bl32ID add-on. Everything runs client-side — host on GitHub Pages.

**Live:** https://mittoalb.github.io/xcalc/  (link to a tab with `?tab=xanes`, `?tab=edges`, …)

## Tabs
| Tab | What it does |
|---|---|
| Transmission & δ/β | Multi-layer stack transmission vs energy, δ, β, attenuation length, δ/β; table at a reference energy (µ, photo-absorbed fraction, phase shift, critical angle, thickness/energy for a target T); CSV export; shareable link |
| Edges & lines | K/L/M edges and Kα/Kβ/Lα/Lβ/Mα emission lines for Z = 1–98, filter/sort, µ/ρ plot per element |
| XANES / edge planner | **32-ID TXM**: edge presets, XANES 2D / XANES 3D (tomo per energy) planners with timing from the beamline sequence, values to type into the XANES GUIs, keV energy list for *Import custom energy array*, range/step warnings, ZP focus tracking (thin-lens model of pystream `energy_scan`), magnification drift. Also: µt around any edge of any compound (tabulated step broadened by core-hole width + mono resolution, optional model white line), edge step, optimal thickness, pellet mass, transmission vs fluorescence hint, scan planner (pre-edge / XANES / k-space EXAFS) with energy-list export, nearby edges & lines finder |
| Energy & Bragg | E ↔ λ ↔ k converter; Bragg angle for Si/Ge/diamond crystals and multilayers |
| Phase contrast | Fresnel number, regime, propagation distances; Paganin δ/β and Δδ/Δβ |
| Zone plate / TXM | 32-ID zone-plate presets; focal length, NA, resolution, DOF, monochromaticity; TXM geometry from magnification or length |
| Tomography scan | Effective pixel, FOV, Nyquist projections, scan time, data size & rate |
| Flux & dose | Ion-chamber current → flux; absorbed dose rate / dose per scan |

## Data
`data/xraydata.js` is generated from [xraylib](https://github.com/tschoonj/xraylib) (CS_Total, CS_Photo,
Fi, edges, lines, jump factors, fluorescence yields, level widths) on a 1–200 keV log grid with edges
inserted. The JS reproduces xraylib's `CS_Total_CP` / `Refractive_Index_Re/Im` to ≲0.1 %.

Regenerate (needs xraylib + numpy):

    python tools/make_data.py

Note: XANES curves contain no measured near-edge fine structure — only the atomic edge step
(and an optional, clearly labelled model white line).

## Local test

    python -m http.server 8000   # then open http://localhost:8000
