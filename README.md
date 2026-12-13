# Virtual Strength of Materials (SOM) Lab

An offline-ready, browser-based interactive **Strength of Materials (SOM) Virtual Laboratory** featuring **11 core engineering experiments** designed to give students the hands-on feel of conducting real laboratory tests alongside live visual mechanics diagrams, worked-out step-by-step calculations, Viva concept checks, CSV export, and printable lab sheets.

## Experiments Included

1. **Tensile Test on Mild Steel, Aluminum & Cast Iron (UTM)** — Live Universal Testing Machine with crosshead pull, elastic point logger (least-squares fit for E), necking, cup-and-cone vs brittle fracture, 100-division extensometer dial, and live Load–Extension / Stress–Strain curve (IS 1608-1:2022).
2. **Compression Test on Cast Iron, Brass & M25 Concrete Cube** — Spherical-seat hydraulic platens showing oblique shear failure (~50–55°) in Cast Iron, barrelling in Brass, and standard 150 mm concrete cube crushing (IS 516-1-1:2021 / IS 456:2000).
3. **Torsion Test on Solid & Hollow Circular Shafts** — Fixed/rotating chucks twisting shafts with helical surface deformation lines, radial shear stress distribution, 100-division troptometer scale, and least-squares G fit from elastic (T, θ) points (IS 1717:2018).
4. **Charpy & Izod Impact Toughness Test** — Latch & release pendulum hammer animation, drag-pointer follow-through angle β, energy balance breakdown, and Ductile-to-Brittle Transition Temperature (DBTT) at −40°C (IS 1757-1:2020, IS 1598:2024).
5. **Brinell & Rockwell Hardness Testing** — Sequential Minor Load → Major Load → Release lever steps, 20× optical microscope reticle for Brinell diameter d, and Rockwell differential depth dial gauge (IS 1500-1:2019, IS 1586-1:2025).
6. **Deflection of Beams & Maxwell's Reciprocal Theorem** — Simply supported and cantilever beams with movable load, movable 100-division dial gauge (1 mm/rev, 0.001 mm digital readout), Flat vs Edgewise stiffness comparison, and Maxwell swap test (δ_AB = δ_BA) (IS 800:2007).
7. **Bending Stress Distribution & Neutral Axis (4-Point Bending)** — Constant-moment pure bending zone with Rectangle, Symmetric I-Beam, and Asymmetric T-Section showing Neutral Axis shift, 5-depth strain gauges, and linear stress profile (IS 800:2007).
8. **Buckling of Slender Columns (Euler's Critical Load)** — Four end-fixity conditions (Pinned–Pinned, Fixed–Free, Fixed–Fixed, Fixed–Pinned), live mode-shape buckling animation, and Southwell plot (IS 800:2007).
9. **Close-Coiled Helical Spring Stiffness & Rigidity** — Slotted weight hanger with damped spring bounce animation, vertical millimeter scale, Wahl stress factor, and Single / Series / Parallel combinations (IS 7906-1:1997).
10. **Thin Cylindrical Pressure Vessel & Mohr's Circle of Stress** — Pressurized cylinder with Hoop & Longitudinal strain gauges, plus interactive 2D stress block rotation (θ) linked to Mohr's Circle (2θ) (IS 2825:1969).
11. **Double Shear Test on Mild Steel & Metal Pins (UTM)** — Double-shear clevis & tongue fixture (with Single-Shear comparison), 2-plane pin fracture, Load–Displacement curve, and ultimate shear strength τ = P / (2 × π d²/4) (IS 5242:1979).

## How to Run & Share

- **Online:** https://sahaankuran.github.io/somlab/ (PC or phone, nothing to install).

- Extract the ZIP folder anywhere and double-click `index.html` in Chrome, Edge, or Firefox.
- Works 100% offline via `file://` with zero build tools, internet access, or dependencies.

## Student Details & Student Mode (added in the corrected version)

- **Data Mode** (sidebar dropdown):
  - **Data: Individual (by Roll No)** — each roll number (`23UME001`, `24UME001`, etc.) gets its own specimen properties (about ±3–8% around handbook values) plus repeatable instrument scatter.
  - **Data: Group / Class Code** — enter the Group/Class Code given by your teacher (`G1`, `CLASS-2026`, etc.). Everyone using the same code gets the exact same specimen data while keeping their own Name, Roll No, and saved browser records.
  - **Data: Same Textbook Data for All** — everyone gets the exact same standard textbook nominal dataset.
- **Student mode** (sidebar checkbox, ON by default): calculated answers are hidden. They show as `____` in the worked steps, as "(calculate)" in the observation table, as blurred readouts and as blank cells in the printed sheet. Raw readings (loads, extensions, dial readings, strains) stay visible. In student mode the tensile test plots the raw **Load–Extension** diagram, as a real UTM records it. The box is **locked ON**: students cannot untick it by themselves.
- **Answer-release code:** after the students have finished their calculations, the teacher gives them a short code (e.g. `ABC-DEF`). They type it under Student Details → *Answer-release code* → **Unlock**; the Student mode box can then be unticked to check their results. A code works only for the data it was issued for (that group / class code, that roll number, or the textbook data) and only on the day it was issued. Changing the roll number, group code or data option locks Student mode again.
- **Saved readings**: recorded readings are kept in the browser (per roll number) when you switch experiments or reload the page. Use **Clear** to delete them.
- **Printed lab sheet** now has Name, Roll No, Date and Instructor's Signature at the top.

Note: student mode deters copying but is not exam-grade security, because a determined student could read the page source. Use it for practice and lab records, not for graded exams.

## Teacher Tools

The teacher's class-allotment and answer-key page is not part of this public copy. It is kept in the teacher's private offline copy.

## Pressure Vessels — Allowable Stress Checks (Experiment 10)

- **Thin cylinder:** choose the material, factor of safety N and weld joint efficiency η. Hoop (σh/η), longitudinal (σl/η) and radial (−p) stresses, plus Tresca and von Mises, are checked against σ_allow = σy/N and shown as SAFE / MARGINAL / EXCEEDS ALLOWABLE / YIELDING / BURST. Also shown: safe working pressure, first-yield and burst pressures, and the required thickness.
- **Thick cylinder (Lamé):** stress distribution across the wall, checks at the bore (where σr = −p is significant), outer-surface strain gauges, error of the thin-wall formula, first-yield and safe pressures, and the required diameter ratio. Beyond p = σ_allow/2 the lab shows that no wall thickness is enough (compound cylinder / autofrettage needed).
