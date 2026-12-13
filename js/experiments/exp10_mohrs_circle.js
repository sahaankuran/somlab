(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  // Vessel materials (typical minimum values). Allowable stress in this lab: σ_allow = σy / N.
  const VESSEL_MATS = {
    steelE250: { name: "Structural Steel IS 2062 E250", sy: 250, su: 410, E: 200000, nu: 0.3 },
    vesselSteel: { name: "Boiler / Pressure-Vessel Plate Steel (typical)", sy: 290, su: 490, E: 205000, nu: 0.3 },
    al6061: { name: "Aluminium 6061-T6", sy: 275, su: 310, E: 69000, nu: 0.33 }
  };

  const STATUS = {
    safe: { label: "SAFE", color: "#059669", bg: "#ecfdf5" },
    marginal: { label: "MARGINAL", color: "#b45309", bg: "#fffbeb" },
    unsafe: { label: "EXCEEDS ALLOWABLE", color: "#dc2626", bg: "#fef2f2" },
    yield: { label: "YIELDING", color: "#7f1d1d", bg: "#fee2e2" },
    burst: { label: "BURST", color: "#450a0a", bg: "#fecaca" }
  };
  const RANK = { safe: 0, marginal: 1, unsafe: 2, yield: 3, burst: 4 };

  function classify(stressAbs, allow, sy, su) {
    if (su && stressAbs >= su) return "burst";
    if (stressAbs >= sy) return "yield";
    const u = stressAbs / allow;
    if (u > 1 + 1e-9) return "unsafe"; // exactly at the allowable still passes
    if (u > 0.9) return "marginal";
    return "safe";
  }

  function vonMises(s1, s2, s3) {
    return Math.sqrt(0.5 * ((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2));
  }

  Lab.registerExperiment({
    id: "mohrs-circle-cylinder",
    order: 10,
    shortTitle: "Pressure Vessels & Mohr's Circle",
    title: "Thin & Thick Pressure Vessels (Allowable Stress Checks) and Mohr's Circle of Stress",
    category: "Multiaxial Stress & Strain",
    summary:
      "Pressurize a thin or thick-walled cylinder, read the strain gauges, and check hoop, longitudinal and radial stresses against the allowable stress (σy / N) to see when the vessel becomes unsafe. Or rotate a 2D stress element and watch its point move round Mohr's Circle at 2θ.",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To measure hoop and longitudinal strains in pressure vessels, compute the hoop, longitudinal and radial stresses (thin-wall membrane theory and Lamé's thick-cylinder theory), check them against the allowable stress, and visualize 2D stress transformation with Mohr's Circle.</p>

      <h4>Thin Cylinder Formulas (D / t ≥ 20)</h4>
      <div class="formula-box">Hoop (Circumferential) Stress: σh = (p × D) / (2 × t)</div>
      <div class="formula-box">Longitudinal (Axial) Stress: σl = (p × D) / (4 × t) &nbsp;&nbsp;(Closed ends; σl = 0 for Open ends)</div>
      <div class="formula-box">Radial Stress: σr = −p at the inner surface, 0 at the outer surface (small: |σr| / σh = 2t / D)</div>
      <div class="formula-box">Biaxial Hooke's Law: εh = (σh − ν·σl) / E &nbsp;&nbsp;|&nbsp;&nbsp; εl = (σl − ν·σh) / E</div>

      <h4>Allowable Stress &amp; Safety Checks</h4>
      <div class="formula-box">Allowable stress (this lab): σ_allow = σy / N &nbsp;&nbsp;(N = factor of safety)</div>
      <div class="formula-box">Welded shell: membrane stresses are divided by the joint efficiency η &nbsp;→&nbsp; σh,joint = pD / (2tη)</div>
      <div class="formula-box">Tresca (max shear): σ1 − σ3 ≤ σ_allow &nbsp;&nbsp;|&nbsp;&nbsp; von Mises: √{½[(σ1−σ2)² + (σ2−σ3)² + (σ3−σ1)²]} ≤ σ_allow</div>
      <div class="formula-box">Thin shell: max safe pressure (hoop) p = 2tη·σ_allow / D &nbsp;|&nbsp; required thickness t = pD / (2η·σ_allow) &nbsp;|&nbsp; burst ≈ 2t·σu / D (Barlow)</div>
      <p>Each stress is reported as <strong>SAFE</strong> (≤ 90 % of allowable), <strong>MARGINAL</strong> (90–100 %), <strong>EXCEEDS ALLOWABLE</strong> (above σ_allow but below σy — no longer acceptable, although not yet yielding), <strong>YIELDING</strong> (≥ σy, permanent deformation) or <strong>BURST</strong> (thin hoop stress ≥ σu). Real design codes (e.g. IS 2825, ASME Section VIII) take the allowable stress from material tables and add corrosion allowance; σy / N is used here to show the principle. Typical weld joint efficiencies are 1.0 (fully radiographed), 0.85 (spot radiographed) and 0.70 (not radiographed).</p>

      <h4>Thick Cylinder — Lamé's Equations (internal pressure p, radii ri, ro, k = ro/ri)</h4>
      <div class="formula-box">σθ(r) = [p·ri² / (ro² − ri²)] · (1 + ro²/r²) &nbsp;&nbsp;|&nbsp;&nbsp; σr(r) = [p·ri² / (ro² − ri²)] · (1 − ro²/r²)</div>
      <div class="formula-box">At the bore (r = ri): σθ = p(k² + 1)/(k² − 1) &nbsp;|&nbsp; σr = −p &nbsp;|&nbsp; σz = p/(k² − 1) (closed ends; 0 for open ends)</div>
      <div class="formula-box">At the outer surface (r = ro): σθ = 2p/(k² − 1) &nbsp;|&nbsp; σr = 0</div>
      <div class="formula-box">First yield at the bore (Tresca): p_y = (σy / 2)(1 − 1/k²) &nbsp;→&nbsp; even an infinitely thick wall cannot exceed p = σy / 2</div>
      <p>In a thick cylinder the hoop stress is highest at the bore and the radial stress there equals −p, so it can no longer be ignored: the Tresca stress σθ − σr is often the governing check. When the required pressure approaches σ_allow / 2, adding thickness hardly helps — compound (shrink-fit) cylinders or autofrettage are used instead.</p>

      <h4>Mohr's Circle Transformation Equations</h4>
      <div class="formula-box">σ_avg = (σx + σy)/2 &nbsp;&nbsp;|&nbsp;&nbsp; Radius R = √[((σx − σy)/2)² + τxy²]</div>
      <div class="formula-box">Principal Stresses: σ₁, σ₂ = σ_avg ± R &nbsp;&nbsp;|&nbsp;&nbsp; τmax = R &nbsp;&nbsp;|&nbsp;&nbsp; tan(2θp) = 2τxy / (σx − σy)</div>

      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 2825: 1969</strong> — Code for Unfired Pressure Vessels (membrane hoop &amp; longitudinal shell stresses).</li>
        <li><strong>ASME BPVC Section VIII</strong> — Rules for Construction of Pressure Vessels (allowable stresses, weld joint efficiency).</li>
        <li><strong>ASTM E251</strong> — Performance Characteristics of Metallic Bonded Resistance Strain Gauges.</li>
      </ul>
    `,
    mount(container) {
      const defaultState = () => ({
        mode: "mohr", // mohr | cylinder (thin) | thick
        // Mohr 2D Stress state
        sx: 80,
        sy: -20,
        txy: 40,
        thetaDeg: 0,
        // Vessel common
        material: "steelE250",
        fos: 3,
        eta: 1.0,
        closedEnds: true,
        // Thin Cylinder state
        pressureMPa: 2.4,
        cylD: 200,
        cylT: 4.0,
        // Thick Cylinder state
        thkP: 30,
        thkDi: 100,
        thkDo: 200,
        records: Lab.loadRecords("mohrs-circle-cylinder")
      });

      let state = defaultState();

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3 id="mohrPanelTitle">2D Stress Element &amp; Live Mohr's Circle</h3>
              <span class="exp-badge" id="mohrBadge">2θ Transformation</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="mohrCanvas" width="760" height="460"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="seg-tabs">
                <button class="seg-tab active" id="tabMohr2D">2D Stress Element &amp; Mohr's Circle</button>
                <button class="seg-tab" id="tabThinCyl">Thin Cylindrical Pressure Vessel</button>
                <button class="seg-tab" id="tabThickCyl">Thick Cylinder (Lamé)</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordMohr">＋ Record Stress State</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Stress / Pressure Controls &amp; Readouts</h3>
            </div>
            <div class="panel-body control-stack">
              <div id="ctrlMohr2D" class="control-group" style="border-left:4px solid #4f46e5;">
                <div class="control-group-title">2D Stress State (MPa) &amp; Plane Rotation</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Normal Stress (σx)</span><span class="slider-val" id="valSx">80 MPa</span></div>
                  <input type="range" id="rngSx" min="-120" max="120" step="5" value="80" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Normal Stress (σy)</span><span class="slider-val" id="valSy">-20 MPa</span></div>
                  <input type="range" id="rngSy" min="-120" max="120" step="5" value="-20" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Shear Stress (τxy)</span><span class="slider-val" id="valTxy">40 MPa</span></div>
                  <input type="range" id="rngTxy" min="-100" max="100" step="5" value="40" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Rotate Element Plane (θ)</span><span class="slider-val" id="valMTheta">0.0°</span></div>
                  <input type="range" id="rngMTheta" min="-90" max="90" step="0.01" value="0" />
                </div>
                <div class="btn-row" style="margin-top:6px;">
                  <button class="btn btn-sm btn-indigo" id="btnSnapPrincipal">◎ Snap to Principal Plane (θp)</button>
                  <button class="btn btn-sm btn-secondary" id="btnSnapMaxShear">◇ Snap to Max Shear</button>
                </div>
              </div>

              <div id="ctrlVessel" class="control-group" style="border-left:4px solid #b45309;" hidden>
                <div class="control-group-title">Vessel Material &amp; Allowable Stress</div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selVesselMat">Material</label>
                  <select id="selVesselMat">
                    <option value="steelE250">Structural Steel IS 2062 E250 (σy 250, σu 410 MPa)</option>
                    <option value="vesselSteel">Pressure-Vessel Plate Steel (σy 290, σu 490 MPa, typical)</option>
                    <option value="al6061">Aluminium 6061-T6 (σy 275, σu 310 MPa)</option>
                  </select>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Factor of Safety (N)</span><span class="slider-val" id="valVesselN">3.00</span></div>
                  <input type="range" id="rngVesselN" min="1.5" max="5" step="0.25" value="3" />
                </div>
                <div style="margin-top:6px;" id="rowJointEff">
                  <label class="field-label" for="selJointEff">Weld Joint Efficiency (η)</label>
                  <select id="selJointEff">
                    <option value="1">1.00 — seamless / fully radiographed butt weld</option>
                    <option value="0.85">0.85 — spot radiographed butt weld</option>
                    <option value="0.7">0.70 — butt weld, not radiographed</option>
                  </select>
                </div>
              </div>

              <div id="ctrlThinCyl" class="control-group" style="border-left:4px solid #0284c7;" hidden>
                <div class="control-group-title">Thin Cylinder Rig</div>
                <div id="thinRigMat" style="font-size:0.76rem;color:#475569;margin:-4px 0 8px;"></div>
                <div class="seg-tabs" style="margin-bottom:10px;">
                  <button class="seg-tab active" id="tabCylClosed">Closed Ends (σl = σh/2)</button>
                  <button class="seg-tab" id="tabCylOpen">Open Ends (σl = 0)</button>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Internal Oil Pressure (p)</span><span class="slider-val" id="valCylP">2.4 MPa</span></div>
                  <input type="range" id="rngCylP" min="0" max="20" step="0.2" value="2.4" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Inner Diameter (D)</span><span class="slider-val" id="valCylD">200 mm</span></div>
                  <input type="range" id="rngCylD" min="120" max="300" step="10" value="200" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Wall Thickness (t)</span><span class="slider-val" id="valCylT">4.0 mm</span></div>
                  <input type="range" id="rngCylT" min="2" max="8" step="0.5" value="4" />
                </div>
              </div>

              <div id="ctrlThickCyl" class="control-group" style="border-left:4px solid #7c3aed;" hidden>
                <div class="control-group-title">Thick Cylinder Rig (Lamé)</div>
                <div id="thickRigMat" style="font-size:0.76rem;color:#475569;margin:-4px 0 8px;"></div>
                <div class="seg-tabs" style="margin-bottom:10px;">
                  <button class="seg-tab active" id="tabThkClosed">Closed Ends (σz = p/(k²−1))</button>
                  <button class="seg-tab" id="tabThkOpen">Open Ends (σz = 0)</button>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Internal Pressure (p)</span><span class="slider-val" id="valThkP">30 MPa</span></div>
                  <input type="range" id="rngThkP" min="0" max="200" step="1" value="30" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Inner Diameter (Di)</span><span class="slider-val" id="valThkDi">100 mm</span></div>
                  <input type="range" id="rngThkDi" min="40" max="200" step="5" value="100" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Outer Diameter (Do)</span><span class="slider-val" id="valThkDo">200 mm</span></div>
                  <input type="range" id="rngThkDo" min="50" max="400" step="5" value="200" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label" id="lblM1">Principal σ₁</span><span class="readout-value calc-answer" id="outM1">0.0 MPa</span></div>
                <div class="readout-card highlight"><span class="readout-label" id="lblM2">Principal σ₂</span><span class="readout-value calc-answer" id="outM2">0.0 MPa</span></div>
                <div class="readout-card warn"><span class="readout-label" id="lblM3">Max Shear (τmax)</span><span class="readout-value calc-answer" id="outM3">0.0 MPa</span></div>
                <div class="readout-card ok"><span class="readout-label" id="lblM4">Principal Angle (θp)</span><span class="readout-value" id="outM4">0.0°</span></div>
                <div class="readout-card"><span class="readout-label" id="lblM5">Transformed σx'</span><span class="readout-value" id="outM5">0.0 MPa</span></div>
                <div class="readout-card"><span class="readout-label" id="lblM6">Transformed τx'y'</span><span class="readout-value" id="outM6">0.0 MPa</span></div>
              </div>

              <div id="vesselSafety" hidden></div>

              <div class="concept-box" id="mohrConcept">
                <strong>2θ Rule:</strong> Rotating the physical stress block by angle <em>θ</em> rotates the diameter on Mohr's Circle by <em>2θ</em>! At the Principal Plane (<em>θ<sub>p</sub></em>), shear stress vanishes (<em>τ<sub>x'y'</sub> = 0</em>).
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportMohr">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearMohr">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="mohrTableWrap"></div>
          </div>
          <div id="mohrGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#mohrCanvas");
      const ctx = U.setupCanvas(canvas, 760, 460);
      const tableWrap = container.querySelector("#mohrTableWrap");
      const guideWrap = container.querySelector("#mohrGuideWrap");

      function getMat() {
        return Lab.studentize("vessel." + state.material, VESSEL_MATS[state.material], { sy: 0.04, su: 0.04, E: 0.03 });
      }

      // Safety checks shared by both vessel modes
      function buildChecks(list, allow, sy, su) {
        const checks = list.map((c) => {
          const util = Math.abs(c.value) / allow;
          const status = classify(Math.abs(c.value), allow, sy, c.burstable ? su : null);
          return { ...c, util, status };
        });
        const worst = checks.reduce((w, c) => (RANK[c.status] > RANK[w] ? c.status : w), "safe");
        const maxUtil = Math.max(...checks.map((c) => c.util));
        return { checks, worst, maxUtil };
      }

      function computeThin() {
        const m = getMat();
        const p = state.pressureMPa, D = state.cylD, t = state.cylT, eta = state.eta;
        const sh = (p * D) / (2 * t); // membrane hoop
        const sl = state.closedEnds ? sh / 2 : 0;
        const allow = m.sy / state.fos;
        // Strain gauges on the outer surface (plain plate away from the seam)
        let epsH = ((sh - m.nu * sl) / m.E) * 1e6;
        let epsL = ((sl - m.nu * sh) / m.E) * 1e6;
        const gkey = `${state.material}|${p}|${D}|${t}|${state.closedEnds}`;
        epsH = Lab.scatter("cyl.h|" + gkey, epsH, 0.015);
        epsL = Lab.scatter("cyl.l|" + gkey, epsL, 0.03);
        // Joint-reduced stresses at the seam, radial stress at the inner surface
        const shJ = sh / eta, slJ = sl / eta, sr = -p;
        const tresca = Math.max(shJ, slJ, sr) - Math.min(shJ, slJ, sr);
        const vm = vonMises(shJ, slJ, sr);
        const safety = buildChecks([
          { key: "hoop", name: "Circumferential (hoop) σh / η", value: shJ, burstable: true },
          { key: "long", name: "Longitudinal σl / η", value: slJ },
          { key: "rad", name: "Radial σr (inner surface)", value: sr },
          { key: "tresca", name: "Tresca  σ1 − σ3", value: tresca },
          { key: "vm", name: "von Mises equivalent", value: vm }
        ], allow, m.sy, m.su);
        const pSafeHoop = (2 * t * eta * allow) / D;
        const pFirstYield = (2 * t * eta * m.sy) / D;
        const pBurst = (2 * t * m.su) / D; // Barlow, plain plate
        const tReq = p > 0 ? (p * D) / (2 * eta * allow) : 0;
        return { m, p, D, t, eta, sh, sl, sr, shJ, slJ, tresca, vm, allow, epsH, epsL, safety, pSafeHoop, pFirstYield, pBurst, tReq };
      }

      function lame(p, ri, ro, r) {
        const A = (p * ri * ri) / (ro * ro - ri * ri);
        return { st: A * (1 + (ro * ro) / (r * r)), sr: A * (1 - (ro * ro) / (r * r)), A };
      }

      function computeThick() {
        const m = getMat();
        const p = state.thkP, ri = state.thkDi / 2, ro = state.thkDo / 2;
        const k = ro / ri, k2 = k * k;
        const bore = lame(p, ri, ro, ri);
        const outer = lame(p, ri, ro, ro);
        const sz = state.closedEnds ? bore.A : 0;
        const allow = m.sy / state.fos;
        const stI = bore.st, srI = -p, stO = outer.st;
        const tresca = Math.max(stI, sz, srI) - Math.min(stI, sz, srI);
        const vm = vonMises(stI, sz, srI);
        const safety = buildChecks([
          { key: "hoop", name: "Hoop σθ at bore", value: stI },
          { key: "long", name: "Longitudinal σz", value: sz },
          { key: "rad", name: "Radial σr at bore (= −p)", value: srI },
          { key: "tresca", name: "Tresca  σθ − σr at bore", value: tresca },
          { key: "vm", name: "von Mises at bore", value: vm }
        ], allow, m.sy, null);
        // Strain gauges on the OUTER surface (σr = 0 there)
        let epsTO = ((stO - m.nu * sz) / m.E) * 1e6;
        let epsZO = ((sz - m.nu * stO) / m.E) * 1e6;
        const gkey = `${state.material}|${p}|${state.thkDi}|${state.thkDo}|${state.closedEnds}`;
        epsTO = Lab.scatter("thk.t|" + gkey, epsTO, 0.015);
        epsZO = Lab.scatter("thk.z|" + gkey, epsZO, 0.03);
        // Equivalent stresses scale linearly with p → first-yield pressures
        const trescaPerP = p > 0 ? tresca / p : (2 * k2) / (k2 - 1);
        const vmPerP = p > 0 ? vm / p : vonMises((k2 + 1) / (k2 - 1), state.closedEnds ? 1 / (k2 - 1) : 0, -1);
        const pYieldT = m.sy / trescaPerP; // = (σy/2)(1 − 1/k²)
        const pYieldVM = m.sy / vmPerP;
        const pSafe = allow / trescaPerP;
        // Thin-wall estimate for comparison (inner diameter, wall t = ro − ri)
        const tWall = ro - ri;
        const thinEst = (p * 2 * ri) / (2 * tWall);
        // Required k for the current p (Tresca at bore): k² = σa / (σa − 2p)
        const kReq = allow > 2 * p ? Math.sqrt(allow / (allow - 2 * p)) : null;
        return { m, p, ri, ro, k, k2, stI, srI, sz, stO, tresca, vm, allow, safety, epsTO, epsZO, pYieldT, pYieldVM, pSafe, thinEst, tWall, kReq };
      }

      function computeState() {
        let sx, sy, txy, thetaDeg;
        let epsH = 0, epsL = 0, vessel = null;

        if (state.mode === "cylinder") {
          vessel = computeThin();
          sx = vessel.sh; // Hoop (membrane)
          sy = vessel.sl; // Longitudinal
          txy = 0;
          thetaDeg = 0;
          epsH = vessel.epsH;
          epsL = vessel.epsL;
        } else if (state.mode === "thick") {
          vessel = computeThick();
          sx = vessel.stI; // hoop at bore
          sy = vessel.sz; // axial
          txy = 0;
          thetaDeg = 0;
          epsH = vessel.epsTO;
          epsL = vessel.epsZO;
        } else {
          sx = state.sx;
          sy = state.sy;
          txy = state.txy;
          thetaDeg = state.thetaDeg;
        }

        const avg = (sx + sy) / 2;
        const dx = (sx - sy) / 2;
        const R = Math.hypot(dx, txy);
        const s1 = avg + R;
        const s2 = avg - R;
        const tauMax = R;
        const thetaP = 0.5 * U.radToDeg(Math.atan2(txy, dx));

        const th2 = U.degToRad(2 * thetaDeg);
        const sxp = avg + dx * Math.cos(th2) + txy * Math.sin(th2);
        const syp = avg - dx * Math.cos(th2) - txy * Math.sin(th2);
        const txyp = -dx * Math.sin(th2) + txy * Math.cos(th2);

        return { sx, sy, txy, thetaDeg, avg, R, s1, s2, tauMax, thetaP, sxp, syp, txyp, epsH, epsL, vessel };
      }

      function verdictBadge(worst, x, y) {
        const st = STATUS[worst];
        const text = worst === "safe" ? "ALL STRESSES WITHIN ALLOWABLE"
          : worst === "marginal" ? "MARGINAL — CLOSE TO ALLOWABLE"
          : worst === "unsafe" ? "UNSAFE — EXCEEDS ALLOWABLE STRESS"
          : worst === "yield" ? "YIELDING — PERMANENT DEFORMATION"
          : "BURST — HOOP STRESS ≥ σu";
        U.drawBadge(ctx, text, x, y, st.color, "#fff");
      }

      function drawThinRig(cur) {
        const v = cur.vessel;
        const cx = 172, cy = 195;
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Thin Pressure Vessel & Strain Rosette", cx, 45);

        const worst = v.safety.worst;
        const cylW = 190, cylH = 105;
        const grad = ctx.createLinearGradient(0, cy - cylH / 2, 0, cy + cylH / 2);
        const tint = worst === "safe" ? ["#cbd5e1", "#f8fafc", "#64748b"]
          : worst === "marginal" ? ["#fcd34d", "#fffbeb", "#b45309"]
          : ["#fca5a5", "#fef2f2", "#b91c1c"];
        grad.addColorStop(0, tint[0]);
        grad.addColorStop(0.35, tint[1]);
        grad.addColorStop(1, tint[2]);
        ctx.fillStyle = grad;
        ctx.strokeStyle = STATUS[worst].color;
        ctx.lineWidth = worst === "safe" ? 2 : 3;
        ctx.fillRect(cx - cylW / 2, cy - cylH / 2, cylW, cylH);
        ctx.strokeRect(cx - cylW / 2, cy - cylH / 2, cylW, cylH);

        if (state.closedEnds) {
          ctx.fillStyle = "#334155";
          ctx.fillRect(cx - cylW / 2 - 10, cy - cylH / 2 - 4, 10, cylH + 8);
          ctx.fillRect(cx + cylW / 2, cy - cylH / 2 - 4, 10, cylH + 8);
        }

        // Longitudinal weld seam (dashed) when η < 1
        if (state.eta < 1) {
          ctx.strokeStyle = "#78350f";
          ctx.setLineDash([5, 3]);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx - cylW / 2, cy + cylH / 2 - 14);
          ctx.lineTo(cx + cylW / 2, cy + cylH / 2 - 14);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#78350f";
          ctx.font = "600 9.5px 'Segoe UI', sans-serif";
          ctx.fillText(`longitudinal weld seam (η = ${state.eta.toFixed(2)})`, cx, cy + cylH / 2 - 18);
        }

        // Longitudinal split (hoop stress governs) when yielding / burst
        if (RANK[worst] >= RANK.yield) {
          ctx.strokeStyle = "#7f1d1d";
          ctx.lineWidth = worst === "burst" ? 3 : 1.8;
          ctx.beginPath();
          ctx.moveTo(cx - 60, cy - 30);
          for (let i = 1; i <= 8; i++) ctx.lineTo(cx - 60 + i * 15, cy - 30 + (i % 2 ? 4 : -4));
          ctx.stroke();
        }

        // Strain gauge patch in center
        ctx.fillStyle = "#fef3c7";
        ctx.strokeStyle = "#d97706";
        ctx.lineWidth = 2;
        ctx.fillRect(cx - 26, cy - 22, 52, 44);
        ctx.strokeRect(cx - 26, cy - 22, 52, 44);
        U.drawArrow(ctx, cx, cy, cx, cy - 38, "#0284c7", 2.5, 7); // Hoop
        U.drawArrow(ctx, cx, cy, cx + 38, cy, "#059669", 2.5, 7); // Axial

        U.drawBadge(ctx, `p = ${state.pressureMPa.toFixed(1)} MPa`, cx, 105, "#e11d48", "#fff");
        const dtRatio = state.cylD / state.cylT;
        U.drawBadge(
          ctx,
          dtRatio >= 20 ? `D/t = ${dtRatio.toFixed(1)} (Thin ≥ 20)` : `D/t = ${dtRatio.toFixed(1)} (Thick Wall < 20!)`,
          cx,
          272,
          dtRatio >= 20 ? "#0f172a" : "#d97706",
          "#fff"
        );
        verdictBadge(worst, cx, 302);

        ctx.fillStyle = "#0284c7";
        ctx.font = "700 11px 'Cascadia Code', monospace";
        ctx.fillText(`Hoop εh = ${cur.epsH.toFixed(0)} µε`, cx, 345);
        ctx.fillStyle = "#059669";
        ctx.fillText(`Axial εl = ${cur.epsL.toFixed(0)} µε`, cx, 368);
        ctx.fillStyle = "#475569";
        ctx.font = "600 10px 'Segoe UI', sans-serif";
        ctx.fillText(v.m.name, cx, 395);
        ctx.fillText(`N = ${state.fos.toFixed(2)}  |  η = ${state.eta.toFixed(2)}`, cx, 412);
      }

      function drawThickRig(cur) {
        const v = cur.vessel;
        const cx = 172, cy = 200;
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Thick Cylinder — Cross-Section", cx, 45);

        const roPx = 112;
        const riPx = Math.max(14, roPx / v.k);
        // Wall shaded by hoop stress: darkest at the bore (σθ is maximum there)
        const g = ctx.createRadialGradient(cx, cy, riPx, cx, cy, roPx);
        const worst = v.safety.worst;
        const hot = worst === "safe" ? "#7c3aed" : worst === "marginal" ? "#d97706" : "#dc2626";
        g.addColorStop(0, hot);
        g.addColorStop(1, "#ede9fe");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, roPx, 0, Math.PI * 2);
        ctx.arc(cx, cy, riPx, 0, Math.PI * 2, true);
        ctx.fill("evenodd");
        ctx.strokeStyle = STATUS[worst].color;
        ctx.lineWidth = worst === "safe" ? 2 : 3;
        ctx.beginPath();
        ctx.arc(cx, cy, roPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, riPx, 0, Math.PI * 2);
        ctx.stroke();

        // Pressure arrows on the bore
        ctx.fillStyle = "#fee2e2";
        ctx.beginPath();
        ctx.arc(cx, cy, riPx - 1, 0, Math.PI * 2);
        ctx.fill();
        if (state.thkP > 0) {
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const r1 = Math.max(4, riPx * 0.35), r2 = riPx - 2;
            U.drawArrow(ctx, cx + r1 * Math.cos(a), cy + r1 * Math.sin(a), cx + r2 * Math.cos(a), cy + r2 * Math.sin(a), "#e11d48", 1.8, 5);
          }
        }

        // Radius dimension labels
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + roPx, cy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#0f172a";
        ctx.font = "600 9.5px 'Cascadia Code', monospace";
        ctx.fillText(`ri=${v.ri.toFixed(1)}`, cx + riPx / 2 + 6, cy - 5);
        ctx.fillText(`ro=${v.ro.toFixed(1)}`, cx + (riPx + roPx) / 2 + 8, cy + 13);

        // Strain gauge on outer surface (top)
        ctx.fillStyle = "#fef3c7";
        ctx.strokeStyle = "#d97706";
        ctx.lineWidth = 1.5;
        ctx.fillRect(cx - 14, cy - roPx - 9, 28, 9);
        ctx.strokeRect(cx - 14, cy - roPx - 9, 28, 9);

        U.drawBadge(ctx, `p = ${state.thkP.toFixed(0)} MPa   k = Do/Di = ${v.k.toFixed(2)}`, cx, 70, "#e11d48", "#fff");
        verdictBadge(worst, cx, 335);

        ctx.fillStyle = "#7c3aed";
        ctx.font = "700 11px 'Cascadia Code', monospace";
        ctx.fillText(`Outer hoop εθ = ${cur.epsH.toFixed(0)} µε`, cx, 365);
        ctx.fillStyle = "#059669";
        ctx.fillText(`Outer axial εz = ${cur.epsL.toFixed(0)} µε`, cx, 386);
        ctx.fillStyle = "#475569";
        ctx.font = "600 10px 'Segoe UI', sans-serif";
        ctx.fillText(`${v.m.name}  |  N = ${state.fos.toFixed(2)}`, cx, 412);
      }

      // Right panel for thick mode: σθ, σr, σz across the wall with allowable limits
      function drawThickPlot(cur) {
        const v = cur.vessel;
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(340, 20, 402, 420, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#0f172a";
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Stress Distribution Across the Wall (Lamé)", 356, 44);

        const x0 = 400, x1 = 720, y0 = 70, y1 = 380;
        const yMax = Math.max(v.stI, v.allow, v.tresca, 10) * 1.12;
        const yMin = -Math.max(v.p, 10) * 1.25;
        const mapX = (r) => x0 + ((r - v.ri) / (v.ro - v.ri)) * (x1 - x0);
        const mapY = (s) => y1 - ((s - yMin) / (yMax - yMin)) * (y1 - y0);

        // Axes
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0, y1);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(x0, mapY(0));
        ctx.lineTo(x1, mapY(0));
        ctx.stroke();

        ctx.fillStyle = "#64748b";
        ctx.font = "600 9.5px 'Segoe UI', sans-serif";
        ctx.textAlign = "right";
        [yMin, 0, yMax / 2, yMax].forEach((s) => ctx.fillText(s.toFixed(0), x0 - 4, mapY(s) + 3));
        ctx.textAlign = "center";
        ctx.fillText(`r = ri (${v.ri.toFixed(0)} mm, bore)`, x0 + 40, y1 + 15);
        ctx.fillText(`r = ro (${v.ro.toFixed(0)} mm)`, x1 - 30, y1 + 15);
        ctx.fillText("Radius r →", (x0 + x1) / 2, y1 + 15);
        ctx.save();
        ctx.translate(358, (y0 + y1) / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText("Stress (MPa)", 0, 0);
        ctx.restore();

        // Allowable and yield lines
        const hLine = (s, color, label, dash) => {
          if (s > yMax || s < yMin) return;
          ctx.strokeStyle = color;
          ctx.setLineDash(dash);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x0, mapY(s));
          ctx.lineTo(x1, mapY(s));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = color;
          ctx.textAlign = "right";
          ctx.font = "700 9.5px 'Segoe UI', sans-serif";
          ctx.fillText(label, x1 - 2, mapY(s) - 4);
        };
        hLine(v.allow, "#d97706", `+σ_allow = σy/N = ${v.allow.toFixed(0)}`, [6, 4]);
        hLine(-v.allow, "#d97706", `−σ_allow`, [6, 4]);
        if (v.m.sy <= yMax) hLine(v.m.sy, "#7f1d1d", `σy = ${v.m.sy.toFixed(0)}`, [2, 3]);

        // Curves
        const curve = (fn, color, width, dash) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.setLineDash(dash || []);
          ctx.beginPath();
          for (let i = 0; i <= 60; i++) {
            const r = v.ri + ((v.ro - v.ri) * i) / 60;
            const s = fn(r);
            if (i === 0) ctx.moveTo(mapX(r), mapY(s));
            else ctx.lineTo(mapX(r), mapY(s));
          }
          ctx.stroke();
          ctx.setLineDash([]);
        };
        curve((r) => lame(v.p, v.ri, v.ro, r).st, "#7c3aed", 2.6);
        curve((r) => lame(v.p, v.ri, v.ro, r).sr, "#e11d48", 2.6);
        curve(() => v.sz, "#059669", 2, [5, 4]);

        // Tresca equivalent at bore
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(mapX(v.ri), mapY(v.tresca), 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = "700 9.5px 'Cascadia Code', monospace";
        ctx.textAlign = "left";
        ctx.fillText(`σθ−σr = ${v.tresca.toFixed(0)}`, mapX(v.ri) + 8, mapY(v.tresca) + 3);

        // Legend
        const lg = [["σθ (hoop)", "#7c3aed"], ["σr (radial)", "#e11d48"], [state.closedEnds ? "σz (axial)" : "σz = 0 (open)", "#059669"]];
        lg.forEach(([t, c], i) => {
          ctx.fillStyle = c;
          ctx.fillRect(380 + i * 115, 416, 14, 4);
          ctx.fillStyle = "#334155";
          ctx.font = "600 10px 'Segoe UI', sans-serif";
          ctx.textAlign = "left";
          ctx.fillText(t, 398 + i * 115, 421);
        });
        ctx.restore();
      }

      function draw() {
        const W = 760, H = 460;
        U.clearCanvas(ctx, W, H);
        const cur = computeState();

        // Left side (x: 20..325)
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(20, 20, 305, 420, 10);
        ctx.fill();
        ctx.stroke();

        if (state.mode === "mohr") {
          const cx = 172, cy = 225;
          ctx.fillStyle = "#0f172a";
          ctx.font = "700 12px 'Segoe UI', sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`Physical Stress Element (θ = ${cur.thetaDeg}°)`, cx, 45);

          ctx.strokeStyle = "#cbd5e1";
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(cx - 110, cy);
          ctx.lineTo(cx + 110, cy);
          ctx.moveTo(cx, cy - 110);
          ctx.lineTo(cx, cy + 110);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-U.degToRad(cur.thetaDeg)); // CCW positive theta
          const sz = 46;
          ctx.fillStyle = "#e0f2fe";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 2;
          ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
          ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);

          if (Math.abs(cur.sxp) > 1) {
            const len = Math.min(48, 16 + Math.abs(cur.sxp) * 0.25);
            if (cur.sxp > 0) {
              U.drawArrow(ctx, sz, 0, sz + len, 0, "#0284c7", 2.8, 8);
              U.drawArrow(ctx, -sz, 0, -sz - len, 0, "#0284c7", 2.8, 8);
            } else {
              U.drawArrow(ctx, sz + len, 0, sz, 0, "#e11d48", 2.8, 8);
              U.drawArrow(ctx, -sz - len, 0, -sz, 0, "#e11d48", 2.8, 8);
            }
          }
          if (Math.abs(cur.syp) > 1) {
            const len = Math.min(48, 16 + Math.abs(cur.syp) * 0.25);
            if (cur.syp > 0) {
              U.drawArrow(ctx, 0, -sz, 0, -sz - len, "#059669", 2.8, 8);
              U.drawArrow(ctx, 0, sz, 0, sz + len, "#059669", 2.8, 8);
            } else {
              U.drawArrow(ctx, 0, -sz - len, 0, -sz, "#e11d48", 2.8, 8);
              U.drawArrow(ctx, 0, sz + len, 0, sz, "#e11d48", 2.8, 8);
            }
          }
          if (Math.abs(cur.txyp) > 1) {
            const sgn = cur.txyp > 0 ? 1 : -1;
            U.drawArrow(ctx, sz + 7, sgn * 24, sz + 7, -sgn * 24, "#d97706", 2.2, 7);
            U.drawArrow(ctx, -sz - 7, -sgn * 24, -sz - 7, sgn * 24, "#d97706", 2.2, 7);
            U.drawArrow(ctx, -sgn * 24, -sz - 7, sgn * 24, -sz - 7, "#d97706", 2.2, 7);
            U.drawArrow(ctx, sgn * 24, sz + 7, -sgn * 24, sz + 7, "#d97706", 2.2, 7);
          }

          ctx.fillStyle = "#0f172a";
          ctx.font = "700 10.5px 'Cascadia Code', monospace";
          ctx.fillText(`σx'=${cur.sxp.toFixed(0)}`, 0, -4);
          ctx.fillText(`σy'=${cur.syp.toFixed(0)}`, 0, 12);
          ctx.restore();

          ctx.fillStyle = "#475569";
          ctx.font = "600 11px 'Cascadia Code', monospace";
          ctx.fillText(`τx'y' = ${cur.txyp.toFixed(1)} MPa`, cx, 395);
          ctx.fillText(`θp = ${cur.thetaP.toFixed(1)}°`, cx, 415);
        } else if (state.mode === "cylinder") {
          drawThinRig(cur);
        } else {
          drawThickRig(cur);
        }
        ctx.restore();

        if (state.mode === "thick") {
          drawThickPlot(cur);
          return;
        }

        // Right side (x: 340..742): Live Mohr's Circle Plot
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(340, 20, 402, 420, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#0f172a";
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Mohr's Circle of Stress (σ vs τ)", 356, 44);

        const mCx = 542, mCy = 235;
        const allowExtent = cur.vessel ? cur.vessel.allow : 0;
        const maxExtent = Math.max(Math.abs(cur.s1), Math.abs(cur.s2), cur.R, 60, allowExtent) * 1.22;
        const pxPerMPa = 155 / maxExtent;
        const toMx = (s) => mCx + s * pxPerMPa;
        const toMy = (t) => mCy + t * pxPerMPa;

        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(360, mCy);
        ctx.lineTo(722, mCy);
        ctx.moveTo(mCx, 72);
        ctx.lineTo(mCx, 408);
        ctx.stroke();

        ctx.fillStyle = "#64748b";
        ctx.font = "600 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "right";
        ctx.fillText("+σ (MPa)", 720, mCy - 6);
        ctx.textAlign = "left";
        ctx.fillText("−τ (CW) ↑", mCx + 6, 82);
        ctx.fillText("+τ (CCW) ↓", mCx + 6, 404);

        // Allowable stress line (thin vessel)
        if (cur.vessel) {
          const ax = toMx(cur.vessel.allow);
          ctx.strokeStyle = "#d97706";
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(ax, 72);
          ctx.lineTo(ax, 400);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#b45309";
          ctx.font = "700 9.5px 'Segoe UI', sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`σ_allow = ${cur.vessel.allow.toFixed(0)}`, ax, 66);
        }

        const circX = toMx(cur.avg);
        const circR = Math.max(2, cur.R * pxPerMPa);
        ctx.fillStyle = "rgba(79, 70, 229, 0.08)";
        ctx.strokeStyle = "#4f46e5";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(circX, mCy, circR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const xPt = [toMx(cur.sx), toMy(cur.txy)];
        const yPt = [toMx(cur.sy), toMy(-cur.txy)];
        ctx.strokeStyle = "#94a3b8";
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(xPt[0], xPt[1]);
        ctx.lineTo(yPt[0], yPt[1]);
        ctx.stroke();
        ctx.setLineDash([]);

        const xpPt = [toMx(cur.sxp), toMy(cur.txyp)];
        const ypPt = [toMx(cur.syp), toMy(-cur.txyp)];
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(xpPt[0], xpPt[1]);
        ctx.lineTo(ypPt[0], ypPt[1]);
        ctx.stroke();

        const nearZeroShear = Math.abs(cur.txyp) < 3;
        const zeroRad = cur.R < 1;
        [
          { pt: xpPt, lbl: `X'(${cur.sxp.toFixed(0)}, ${cur.txyp.toFixed(0)})`, col: "#e11d48", dy: nearZeroShear ? 16 : -10 },
          { pt: ypPt, lbl: `Y'`, col: "#059669", dy: nearZeroShear ? 16 : -10 },
          { pt: [toMx(cur.s1), mCy], lbl: zeroRad ? `σ1=σ2=${cur.s1.toFixed(0)}` : `σ1=${cur.s1.toFixed(0)}`, col: "#0284c7", dy: -11 },
          ...(zeroRad ? [] : [{ pt: [toMx(cur.s2), mCy], lbl: `σ2=${cur.s2.toFixed(0)}`, col: "#0284c7", dy: -11 }])
        ].forEach((p) => {
          ctx.fillStyle = p.col;
          ctx.beginPath();
          ctx.arc(p.pt[0], p.pt[1], 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = "700 10px 'Cascadia Code', monospace";
          ctx.textAlign = "center";
          ctx.fillText(p.lbl, p.pt[0], p.pt[1] + p.dy);
        });

        ctx.fillStyle = "#0f172a";
        ctx.font = "600 10.5px 'Cascadia Code', monospace";
        ctx.textAlign = "left";
        ctx.fillText(`Center C = (${cur.avg.toFixed(1)}, 0) MPa   |   Radius R = τmax = ${cur.R.toFixed(1)} MPa`, 356, 426);
        ctx.restore();
      }

      function safetyHTML(v, isThick) {
        const rows = v.safety.checks.map((c) => {
          const st = STATUS[c.status];
          const pct = Math.min(c.util, 1.6) / 1.6 * 100;
          return `<tr>
            <td style="padding:4px 6px;">${c.name}</td>
            <td style="padding:4px 6px;text-align:right;" class="calc-answer">${c.value.toFixed(1)}</td>
            <td style="padding:4px 6px;min-width:90px;">
              <div style="position:relative;height:9px;background:#e2e8f0;border-radius:5px;overflow:hidden;">
                <div style="position:absolute;left:0;top:0;bottom:0;width:${pct.toFixed(1)}%;background:${st.color};"></div>
                <div style="position:absolute;left:62.5%;top:-2px;bottom:-2px;width:2px;background:#0f172a;" title="allowable"></div>
              </div>
              <div class="calc-answer" style="font-size:0.7rem;color:#475569;">${(c.util * 100).toFixed(0)} % of allowable</div>
            </td>
            <td style="padding:4px 6px;"><span style="background:${st.bg};color:${st.color};font-weight:700;font-size:0.7rem;padding:2px 6px;border-radius:6px;white-space:nowrap;">${st.label}</span></td>
          </tr>`;
        }).join("");
        const extra = isThick
          ? `First yield at bore — Tresca: <b class="calc-answer">${v.pYieldT.toFixed(1)} MPa</b>, von Mises: <b class="calc-answer">${v.pYieldVM.toFixed(1)} MPa</b> &nbsp;|&nbsp; Safe working pressure (Tresca/N): <b class="calc-answer">${v.pSafe.toFixed(1)} MPa</b><br/>
             ${v.kReq ? `Required k = Do/Di for p = ${v.p} MPa (Tresca): <b class="calc-answer">${v.kReq.toFixed(2)}</b> (now ${v.k.toFixed(2)})` : `<span style="color:#b91c1c;font-weight:700;">p ≥ σ_allow/2: no wall thickness can satisfy Tresca — use a compound (shrink-fit) cylinder or autofrettage.</span>`}`
          : `Max safe pressure (hoop): <b class="calc-answer">${v.pSafeHoop.toFixed(2)} MPa</b> &nbsp;|&nbsp; First yield ≈ <b class="calc-answer">${v.pFirstYield.toFixed(2)} MPa</b> &nbsp;|&nbsp; Burst ≈ <b class="calc-answer">${v.pBurst.toFixed(2)} MPa</b><br/>
             Required thickness for p = ${v.p.toFixed(1)} MPa: <b class="calc-answer">${v.tReq.toFixed(2)} mm</b> (now ${v.t.toFixed(1)} mm, excluding corrosion allowance)`;
        return `<div class="control-group" style="border-left:4px solid ${STATUS[v.safety.worst].color};">
          <div class="control-group-title">Allowable Stress Check</div>
          <div style="font-size:0.8rem;color:#334155;margin:-4px 0 6px;">σ<sub>allow</sub> = σ<sub>y</sub> / N = <span class="calc-answer">${v.m.sy.toFixed(0)} / ${state.fos.toFixed(2)} = ${v.allow.toFixed(1)} MPa</span></div>
          <table style="width:100%;border-collapse:collapse;font-size:0.78rem;">
            <thead><tr style="color:#64748b;text-align:left;"><th style="padding:2px 6px;">Stress</th><th style="padding:2px 6px;text-align:right;">MPa</th><th style="padding:2px 6px;">Utilisation (bar mark = allowable)</th><th style="padding:2px 6px;">Status</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div style="font-size:0.76rem;color:#334155;margin-top:6px;line-height:1.45;">${extra}</div>
        </div>`;
      }

      function updateUI() {
        Lab.saveRecords("mohrs-circle-cylinder", state.records);
        const cur = computeState();
        const isThin = state.mode === "cylinder";
        const isThick = state.mode === "thick";
        const isVessel = isThin || isThick;

        container.querySelector("#tabMohr2D").classList.toggle("active", state.mode === "mohr");
        container.querySelector("#tabThinCyl").classList.toggle("active", isThin);
        container.querySelector("#tabThickCyl").classList.toggle("active", isThick);
        container.querySelector("#ctrlMohr2D").hidden = isVessel;
        container.querySelector("#ctrlThinCyl").hidden = !isThin;
        container.querySelector("#ctrlThickCyl").hidden = !isThick;
        container.querySelector("#ctrlVessel").hidden = !isVessel;
        container.querySelector("#rowJointEff").hidden = !isThin;

        container.querySelector("#mohrPanelTitle").textContent = isThin
          ? "Thin Cylindrical Pressure Vessel & Mohr's Circle"
          : isThick
          ? "Thick Cylinder (Lamé) & Stress Distribution"
          : "2D Stress Element & Live Mohr's Circle";
        container.querySelector("#mohrBadge").textContent = isThin ? "Biaxial Pressure Stress" : isThick ? "Triaxial: σθ, σr, σz" : "2θ Transformation";

        container.querySelector("#valSx").textContent = `${state.sx} MPa`;
        container.querySelector("#valSy").textContent = `${state.sy} MPa`;
        container.querySelector("#valTxy").textContent = `${state.txy} MPa`;
        container.querySelector("#valMTheta").textContent = `${state.thetaDeg.toFixed(1)}°`;
        container.querySelector("#rngMTheta").value = state.thetaDeg;

        container.querySelector("#tabCylClosed").classList.toggle("active", state.closedEnds);
        container.querySelector("#tabCylOpen").classList.toggle("active", !state.closedEnds);
        container.querySelector("#tabThkClosed").classList.toggle("active", state.closedEnds);
        container.querySelector("#tabThkOpen").classList.toggle("active", !state.closedEnds);
        container.querySelector("#valCylP").textContent = `${state.pressureMPa.toFixed(1)} MPa`;
        container.querySelector("#valCylD").textContent = `${state.cylD} mm`;
        container.querySelector("#valCylT").textContent = `${state.cylT.toFixed(1)} mm`;
        container.querySelector("#valThkP").textContent = `${state.thkP.toFixed(0)} MPa`;
        container.querySelector("#valThkDi").textContent = `${state.thkDi} mm`;
        container.querySelector("#valThkDo").textContent = `${state.thkDo} mm`;
        container.querySelector("#rngThkDo").value = state.thkDo;
        container.querySelector("#valVesselN").textContent = state.fos.toFixed(2);

        if (isVessel) {
          const mt = cur.vessel.m;
          const matLine = `${mt.name.split(" (")[0]}: E = ${(mt.E / 1000).toFixed(0)} GPa, ν = ${mt.nu.toFixed(2)}`;
          container.querySelector("#thinRigMat").textContent = matLine;
          container.querySelector("#thickRigMat").textContent = matLine;
        }

        if (isThin) {
          container.querySelector("#lblM1").textContent = "Hoop Stress (σh)";
          container.querySelector("#outM1").textContent = `${cur.sx.toFixed(1)} MPa`;
          container.querySelector("#lblM2").textContent = "Longitudinal Stress (σl)";
          container.querySelector("#outM2").textContent = `${cur.sy.toFixed(1)} MPa`;
          container.querySelector("#lblM3").textContent = "Max In-Plane Shear";
          container.querySelector("#outM3").textContent = `${cur.tauMax.toFixed(1)} MPa`;
          container.querySelector("#lblM4").textContent = "D / t Ratio";
          container.querySelector("#outM4").textContent = `${(state.cylD / state.cylT).toFixed(1)}`;
          container.querySelector("#lblM5").textContent = "Hoop Strain (εh)";
          container.querySelector("#outM5").textContent = `${cur.epsH.toFixed(0)} µε`;
          container.querySelector("#lblM6").textContent = "Axial Strain (εl)";
          container.querySelector("#outM6").textContent = `${cur.epsL.toFixed(0)} µε`;
        } else if (isThick) {
          const v = cur.vessel;
          container.querySelector("#lblM1").textContent = "Hoop σθ at Bore";
          container.querySelector("#outM1").textContent = `${v.stI.toFixed(1)} MPa`;
          container.querySelector("#lblM2").textContent = "Radial σr at Bore";
          container.querySelector("#outM2").textContent = `${v.srI.toFixed(1)} MPa`;
          container.querySelector("#lblM3").textContent = "Axial σz";
          container.querySelector("#outM3").textContent = `${v.sz.toFixed(1)} MPa`;
          container.querySelector("#lblM4").textContent = "k = Do / Di";
          container.querySelector("#outM4").textContent = v.k.toFixed(2);
          container.querySelector("#lblM5").textContent = "Outer Hoop Strain (εθ)";
          container.querySelector("#outM5").textContent = `${cur.epsH.toFixed(0)} µε`;
          container.querySelector("#lblM6").textContent = "Outer Axial Strain (εz)";
          container.querySelector("#outM6").textContent = `${cur.epsL.toFixed(0)} µε`;
        } else {
          container.querySelector("#lblM1").textContent = "Principal σ₁";
          container.querySelector("#outM1").textContent = `${cur.s1.toFixed(1)} MPa`;
          container.querySelector("#lblM2").textContent = "Principal σ₂";
          container.querySelector("#outM2").textContent = `${cur.s2.toFixed(1)} MPa`;
          container.querySelector("#lblM3").textContent = "Max Shear (τmax)";
          container.querySelector("#outM3").textContent = `${cur.tauMax.toFixed(1)} MPa`;
          container.querySelector("#lblM4").textContent = "Principal Angle (θp)";
          container.querySelector("#outM4").textContent = `${cur.thetaP.toFixed(1)}°`;
          container.querySelector("#lblM5").textContent = "Transformed σx'";
          container.querySelector("#outM5").textContent = `${cur.sxp.toFixed(1)} MPa`;
          container.querySelector("#lblM6").textContent = "Transformed τx'y'";
          container.querySelector("#outM6").textContent = `${cur.txyp.toFixed(1)} MPa`;
        }

        const safetyEl = container.querySelector("#vesselSafety");
        safetyEl.hidden = !isVessel;
        safetyEl.innerHTML = isVessel ? safetyHTML(cur.vessel, isThick) : "";

        const conceptEl = container.querySelector("#mohrConcept");
        if (isThin) {
          const dt = state.cylD / state.cylT;
          conceptEl.innerHTML = dt < 20
            ? `<strong>Thick-Wall Warning (D/t = ${dt.toFixed(1)} &lt; 20):</strong> Thin-cylinder membrane formulas assume uniform wall stress (valid for <em>D/t ≥ 20</em>). Switch to the <em>Thick Cylinder (Lamé)</em> tab.`
            : `<strong>Why vessels split lengthwise:</strong> hoop stress (<em>σ<sub>h</sub> = pD/2t</em>) is <strong>2×</strong> the longitudinal stress, so the hoop check (and the longitudinal weld seam, through η) governs. The radial stress (−p) is only <em>2t/D</em> of σh here — negligible in a thin shell. Raise p to see the vessel pass from SAFE to EXCEEDS ALLOWABLE (σ &gt; σy/N, unacceptable but still elastic) to YIELDING and finally BURST.`;
        } else if (isThick) {
          conceptEl.innerHTML = `<strong>Thick wall:</strong> σθ is highest at the bore and falls towards the outside, and the radial stress at the bore equals <em>−p</em> — no longer negligible. Because σθ is tensile and σr compressive, the <em>Tresca</em> stress σθ − σr can fail the check even when every individual stress is below allowable. Increasing Do helps less and less: the bore can never take more than <em>p = σ<sub>allow</sub>/2</em> (Tresca), however thick the wall.`;
        } else {
          conceptEl.innerHTML = `<strong>2θ Rule:</strong> Rotating the physical stress block by angle <em>θ</em> rotates the diameter on Mohr's Circle by <em>2θ</em>! At the Principal Plane (<em>θ<sub>p</sub></em>), shear stress vanishes (<em>τ<sub>x'y'</sub> = 0</em>).`;
        }

        draw();
        renderTable();
        renderGuide();
      }

      function inputsText(r) {
        if (r.mode === "cylinder") return `p=${r.pressureMPa.toFixed(1)}, D=${r.cylD}, t=${r.cylT.toFixed(1)}, N=${(r.fos ?? 3).toFixed(2)}, η=${(r.eta ?? 1).toFixed(2)}`;
        if (r.mode === "thick") return `p=${r.thkP}, Di=${r.thkDi}, Do=${r.thkDo}, N=${r.fos.toFixed(2)}`;
        return `σx=${r.sx.toFixed(0)}, σy=${r.sy.toFixed(0)}, τxy=${r.txy.toFixed(0)}`;
      }

      function renderTable() {
        const cols = ["Trial", "Mode", "Inputs", "σh / σθ,bore (MPa)", "σl / σz (MPa)", "σr (MPa)", "σ₁ (MPa)", "σ₂ (MPa)", "τmax (MPa)", "σ_allow (MPa)", "Max utilisation", "Verdict", "Gauge / θp"];
        const rows = state.records.map((r, i) => {
          const v = r.vessel;
          const vesselRow = r.mode === "cylinder" || r.mode === "thick";
          return [
            `#${i + 1}`,
            r.modeName,
            inputsText(r),
            vesselRow ? r.sx.toFixed(1) : "—",
            vesselRow ? r.sy.toFixed(1) : "—",
            vesselRow && v ? (r.mode === "thick" ? v.srI : v.sr).toFixed(1) : "—",
            r.s1.toFixed(1),
            r.s2.toFixed(1),
            r.tauMax.toFixed(1),
            vesselRow && v ? v.allow.toFixed(1) : "—",
            vesselRow && v ? `${(v.safety.maxUtil * 100).toFixed(0)} %` : "—",
            vesselRow && v ? STATUS[v.safety.worst].label : "—",
            r.extra
          ];
        });
        U.renderObservationTable(tableWrap, cols, rows);
      }

      function renderGuide() {
        const last = state.records[state.records.length - 1];
        // Records saved by the older version of this experiment carry no vessel data: fall back to the live state
        const latest = last && (last.mode === "mohr" || last.vessel) ? last : null;
        const cur = computeState();
        const ref = latest || {
          mode: state.mode,
          closedEnds: state.closedEnds,
          pressureMPa: state.pressureMPa,
          cylD: state.cylD,
          cylT: state.cylT,
          thkP: state.thkP,
          thkDi: state.thkDi,
          thkDo: state.thkDo,
          fos: state.fos,
          eta: state.eta,
          ...cur
        };
        const isThin = ref.mode === "cylinder";
        const isThick = ref.mode === "thick";
        const v = ref.vessel;
        const hideVerdict = Boolean(Lab.student.studentMode) && !Lab.keyState?.active;
        // In student mode, later steps refer to earlier results by symbol so they don't reveal them
        const S = (num, sym) => (hideVerdict ? sym : num);
        const verdictOf = (key) => {
          if (!v) return "";
          const c = v.safety.checks.find((x) => x.key === key);
          return hideVerdict ? " → SAFE or UNSAFE?" : ` → ${STATUS[c.status].label}`;
        };

        let measured, calculated, steps, calcSteps, viva;

        if (isThin && v) {
          const E = v.m.E, nu = v.m.nu;
          measured = ["Internal pressure p (MPa)", "Diameter D & thickness t", "Hoop & axial strains (εh, εl)", "Material σy, σu; factor of safety N; joint efficiency η"];
          calculated = ["Hoop stress σh = pD/2t", "Longitudinal stress σl", "Radial stress σr", "Allowable stress σy/N and safety checks", "Safe pressure, required thickness, burst pressure"];
          steps = [
            "Ensure D/t ≥ 20 so thin-walled membrane theory applies.",
            "Increase p and compare Closed-End vs Open-End longitudinal strain εl.",
            "Choose the material, N and η, then raise p until the hoop check exceeds the allowable stress; note the pressure, then continue to first yield and burst.",
            "Compare how much each stress uses of the allowable: hoop ≫ longitudinal ≫ radial in a thin shell."
          ];
          calcSteps = [
            {
              title: "Step 1: Hoop, Longitudinal & Radial Stresses",
              formula: ref.closedEnds ? "σh = (p·D)/(2t) ,  σl = (p·D)/(4t) [Closed Ends] ,  σr = −p (inner surface)" : "σh = (p·D)/(2t) ,  σl = 0 [Open Ends] ,  σr = −p (inner surface)",
              subst: `σh = (${ref.pressureMPa.toFixed(1)}×${ref.cylD})/(2×${ref.cylT.toFixed(1)}) = ${ref.sx.toFixed(1)} MPa | σl = ${ref.closedEnds ? `(${ref.pressureMPa.toFixed(1)}×${ref.cylD})/(4×${ref.cylT.toFixed(1)}) = ${ref.sy.toFixed(1)}` : "0"} MPa | σr = −p = ${v.sr.toFixed(1)} MPa`
            },
            {
              title: "Step 2: Theoretical Strains vs Strain Gauge Readings",
              formula: `εh,th = (σh − ν·σl)/E ,  εl,th = (σl − ν·σh)/E  (E = ${(E / 1000).toFixed(0)} GPa, ν = ${nu.toFixed(2)});  % error = (ε_gauge − ε_th)/ε_th × 100`,
              subst: `εh,th = (${ref.sx.toFixed(1)} − ${nu.toFixed(2)}×${ref.sy.toFixed(1)})/${E.toFixed(0)} = ${(((ref.sx - nu * ref.sy) / E) * 1e6).toFixed(0)} µε (gauge read ${ref.epsH.toFixed(0)} µε) | εl,th = (${ref.sy.toFixed(1)} − ${nu.toFixed(2)}×${ref.sx.toFixed(1)})/${E.toFixed(0)} = ${(((ref.sy - nu * ref.sx) / E) * 1e6).toFixed(0)} µε (gauge read ${ref.epsL.toFixed(0)} µε)`
            },
            {
              title: "Step 3: Max In-Plane vs Absolute 3D Shear Stress",
              formula: "τmax,in-plane = (σh − σl)/2 ,  τmax,abs = σh / 2 (outer surface, σr = 0)",
              subst: `τmax,in-plane = (${ref.sx.toFixed(1)} − ${ref.sy.toFixed(1)})/2 = ${ref.tauMax.toFixed(1)} MPa | τmax,abs = ${ref.sx.toFixed(1)}/2 = ${(ref.sx / 2).toFixed(1)} MPa`
            },
            {
              title: "Step 4: Allowable Stress & Individual Stress Checks",
              formula: "σ_allow = σy / N ;  check σh/η, σl/η and |σr| against σ_allow",
              subst: `σ_allow = ${v.m.sy.toFixed(0)} / ${ref.fos.toFixed(2)} = ${v.allow.toFixed(1)} MPa | Hoop: ${S(ref.sx.toFixed(1), "σh")} / ${ref.eta.toFixed(2)} = ${v.shJ.toFixed(1)} MPa${verdictOf("hoop")} | Longitudinal: ${S(ref.sy.toFixed(1), "σl")} / ${ref.eta.toFixed(2)} = ${v.slJ.toFixed(1)} MPa${verdictOf("long")} | Radial: |σr| = ${Math.abs(v.sr).toFixed(1)} MPa${verdictOf("rad")}`
            },
            {
              title: "Step 5: Combined (Tresca & von Mises) Checks",
              formula: "σ1 = σh/η , σ2 = σl/η , σ3 = σr = −p ;  Tresca: σ1 − σ3 ≤ σ_allow ;  von Mises: √{½[(σ1−σ2)² + (σ2−σ3)² + (σ3−σ1)²]} ≤ σ_allow",
              subst: `Tresca = ${S(v.shJ.toFixed(1), "σh/η")} − (${v.sr.toFixed(1)}) = ${v.tresca.toFixed(1)} MPa${verdictOf("tresca")} | von Mises = ${v.vm.toFixed(1)} MPa${verdictOf("vm")}`
            },
            {
              title: "Step 6: Safe Working Pressure, Required Thickness & Burst Pressure",
              formula: "p_safe = 2tη·σ_allow / D ;  t_req = pD / (2η·σ_allow) ;  p_burst ≈ 2t·σu / D (Barlow)",
              subst: `p_safe = (2×${ref.cylT.toFixed(1)}×${ref.eta.toFixed(2)}×${S(v.allow.toFixed(1), "σ_allow")})/${ref.cylD} = ${v.pSafeHoop.toFixed(2)} MPa | t_req = (${ref.pressureMPa.toFixed(1)}×${ref.cylD})/(2×${ref.eta.toFixed(2)}×${S(v.allow.toFixed(1), "σ_allow")}) = ${v.tReq.toFixed(2)} mm | p_burst = (2×${ref.cylT.toFixed(1)}×${v.m.su.toFixed(0)})/${ref.cylD} = ${v.pBurst.toFixed(2)} MPa`
            }
          ];
          viva = {
            question: "A thin welded vessel's hoop stress is above σy/N but below σy. Which statement is correct?",
            options: [
              "It is still elastic, but it violates the design margin and must not be put in service at that pressure",
              "It will burst immediately",
              "It is safe because the material has not yielded"
            ],
            correctIndex: 0,
            explanation: "The allowable stress keeps a margin (factor of safety N) against yielding for uncertainties in loads, material, welds and corrosion. Exceeding it removes that margin even though no permanent deformation has occurred yet.",
            hint: "Think about why we divide σy by N at all."
          };
        } else if (isThick && v) {
          const E = v.m.E, nu = v.m.nu;
          const pFromGauge = ref.closedEnds
            ? (E * (ref.epsH * 1e-6) * (v.k2 - 1)) / (2 - nu)
            : (E * (ref.epsH * 1e-6) * (v.k2 - 1)) / 2;
          measured = ["Internal pressure p (MPa)", "Inner & outer diameters Di, Do", "Outer-surface hoop & axial strains (εθ, εz)", "Material σy; factor of safety N"];
          calculated = ["k = Do/Di and Lamé stresses at bore and outer surface", "Pressure back-calculated from the outer hoop gauge", "Error of the thin-wall formula", "Allowable stress checks incl. radial and Tresca", "First-yield and safe working pressure; required k"];
          steps = [
            "Set Di and Do and raise p. Watch σθ fall from the bore to the outside, and σr go from −p to 0.",
            "Compare the outer-surface gauge reading with Lamé's prediction and back-calculate p.",
            "Find the pressure at which the Tresca check (σθ − σr at the bore) first exceeds the allowable stress — it fails before the hoop check alone.",
            "Keep increasing Do at a fixed p and note how little the bore stress improves once k > 2–3."
          ];
          calcSteps = [
            {
              title: "Step 1: Diameter Ratio & Lamé Stresses at the Bore",
              formula: ref.closedEnds
                ? "k = Do/Di ;  σθ,bore = p(k² + 1)/(k² − 1) ;  σr,bore = −p ;  σz = p/(k² − 1) [closed]"
                : "k = Do/Di ;  σθ,bore = p(k² + 1)/(k² − 1) ;  σr,bore = −p ;  σz = 0 [open]",
              subst: `k = ${ref.thkDo}/${ref.thkDi} = ${v.k.toFixed(3)} | σθ,bore = ${ref.thkP}×(${v.k2.toFixed(3)} + 1)/(${v.k2.toFixed(3)} − 1) = ${v.stI.toFixed(1)} MPa | σr,bore = −p = ${v.srI.toFixed(1)} MPa | σz = ${ref.closedEnds ? `${ref.thkP}/(${v.k2.toFixed(3)} − 1) = ${v.sz.toFixed(1)}` : "0"} MPa`
            },
            {
              title: "Step 2: Outer Surface — Theory vs Strain Gauge",
              formula: ref.closedEnds
                ? `σθ,outer = 2p/(k² − 1) , σr = 0 ;  εθ = (σθ − ν·σz)/E ⇒ p = E·εθ·(k² − 1)/(2 − ν)   (E = ${(E / 1000).toFixed(0)} GPa, ν = ${nu.toFixed(2)})`
                : `σθ,outer = 2p/(k² − 1) , σr = 0 , σz = 0 ;  εθ = σθ/E ⇒ p = E·εθ·(k² − 1)/2   (E = ${(E / 1000).toFixed(0)} GPa)`,
              subst: `σθ,outer = 2×${ref.thkP}/(${v.k2.toFixed(3)} − 1) = ${v.stO.toFixed(1)} MPa | Gauge εθ = ${ref.epsH.toFixed(0)} µε ⇒ p = ${pFromGauge.toFixed(1)} MPa`
            },
            {
              title: "Step 3: Error of the Thin-Wall Formula",
              formula: "σh,thin = p·Di/(2t) with t = (Do − Di)/2 ;  % error = (σh,thin − σθ,bore)/σθ,bore × 100",
              subst: `σh,thin = ${ref.thkP}×${ref.thkDi}/(2×${v.tWall.toFixed(1)}) = ${v.thinEst.toFixed(1)} MPa | % error = ${(((v.thinEst - v.stI) / v.stI) * 100).toFixed(1)} %`
            },
            {
              title: "Step 4: Allowable Stress & Checks at the Bore",
              formula: "σ_allow = σy / N ;  check σθ, σz, |σr| ;  Tresca σθ − σr ;  von Mises (σθ, σz, σr)",
              subst: `σ_allow = ${v.m.sy.toFixed(0)} / ${ref.fos.toFixed(2)} = ${v.allow.toFixed(1)} MPa | Hoop ${S(`${v.stI.toFixed(1)} MPa`, "σθ,bore (Step 1) vs σ_allow")}${verdictOf("hoop")} | Radial |σr| = ${Math.abs(v.srI).toFixed(1)} MPa${verdictOf("rad")} | Tresca = ${S(v.stI.toFixed(1), "σθ,bore")} − (${S(v.srI.toFixed(1), "σr,bore")}) = ${v.tresca.toFixed(1)} MPa${verdictOf("tresca")} | von Mises = ${v.vm.toFixed(1)} MPa${verdictOf("vm")}`
            },
            {
              title: "Step 5: First-Yield Pressure, Safe Pressure & Required Diameter Ratio",
              formula: "p_y (Tresca) = (σy/2)(1 − 1/k²) ;  p_safe = p_y/N ;  required k² = σ_allow / (σ_allow − 2p) (only if p < σ_allow/2)",
              subst: `p_y = (${v.m.sy.toFixed(0)}/2)(1 − 1/${v.k2.toFixed(3)}) = ${v.pYieldT.toFixed(1)} MPa | p_safe = ${S(v.pYieldT.toFixed(1), "p_y")}/${ref.fos.toFixed(2)} = ${v.pSafe.toFixed(1)} MPa | ${v.kReq ? `k_req = √[${S(v.allow.toFixed(1), "σ_allow")}/(${S(v.allow.toFixed(1), "σ_allow")} − 2×${ref.thkP})] = ${v.kReq.toFixed(2)}` : (hideVerdict ? "k_req = √[σ_allow/(σ_allow − 2p)] = ____ (is it possible?)" : `p ≥ σ_allow/2 = ${(v.allow / 2).toFixed(1)} MPa → no thickness suffices (use compound cylinder / autofrettage)`)}`
            }
          ];
          viva = {
            question: "Where is the hoop stress maximum in a thick cylinder under internal pressure, and why can the radial stress not be ignored there?",
            options: [
              "At the inner surface, where the radial stress equals −p and adds to the maximum shear (σθ − σr)",
              "At the outer surface, where the radial stress is largest",
              "At mid-thickness, where both stresses are equal"
            ],
            correctIndex: 0,
            explanation: "Lamé's equations give σθ maximum at r = ri. There σr = −p, so the Tresca stress σθ − σr = 2pk²/(k² − 1) is larger than σθ alone.",
            hint: "Look at the stress distribution plot across the wall."
          };
        } else {
          measured = ["Initial stress state (σx, σy, τxy)", "Plane rotation angle θ"];
          calculated = ["Center σ_avg & Radius R", "Principal stresses σ₁, σ₂", "Principal angle θp", "Transformed (σx', τx'y')"];
          steps = [
            "Set σx, σy, τxy and drag Plane Rotation θ while watching point X' revolve by 2θ on Mohr's Circle (+τ plotted downward so CCW θ matches CCW 2θ).",
            "Click 'Snap to Principal Plane (θp)' to verify that shear stress vanishes (τx'y' = 0.0 MPa).",
            "Click 'Snap to Max Shear' (45° from θp) to observe equal normal stresses σx' = σy' = σ_avg."
          ];
          calcSteps = [
            {
              title: "Step 1: Center & Radius of Mohr's Circle",
              formula: "C = (σx + σy)/2 ,  R = √[((σx − σy)/2)² + τxy²]",
              subst: `C = (${ref.sx}+${ref.sy})/2 = ${ref.avg.toFixed(1)} MPa | R = √[((${ref.sx}−${ref.sy})/2)² + ${ref.txy}²] = ${ref.R.toFixed(1)} MPa`
            },
            {
              title: "Step 2: Principal Stresses & Orientation",
              formula: "σ₁,₂ = C ± R ,  θp = ½ atan2(τxy, (σx−σy)/2)",
              subst: `σ₁ = ${ref.s1.toFixed(1)} MPa ,  σ₂ = ${ref.s2.toFixed(1)} MPa ,  θp = ${ref.thetaP.toFixed(1)}°`
            },
            {
              title: `Step 3: Transformed Stress on Plane θ = ${ref.thetaDeg.toFixed(1)}°`,
              formula: "σx' = C + [(σx−σy)/2]cos2θ + τxy·sin2θ ,  τx'y' = −[(σx−σy)/2]sin2θ + τxy·cos2θ",
              subst: `σx' = ${ref.sxp.toFixed(1)} MPa ,  σy' = ${ref.syp.toFixed(1)} MPa ,  τx'y' = ${ref.txyp.toFixed(1)} MPa`
            }
          ];
          viva = {
            question: "Why do pressurized thin cylindrical pipes/boilers tend to split longitudinally rather than circumferentially?",
            options: [
              "Hoop stress σh = pD/2t is TWICE the longitudinal stress σl = pD/4t",
              "Longitudinal stress is zero in closed cylinders",
              "Wall thickness is smaller along the circumference"
            ],
            correctIndex: 0,
            explanation: "Hoop stress acts perpendicular to a longitudinal cut and equals pD/(2t), which is 2× the axial stress pD/(4t).",
            hint: "Compare the formulas for σh and σl in a closed cylinder."
          };
        }

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured,
          calculated,
          steps,
          calcSteps,
          viva
        });
      }

      container.querySelector("#tabMohr2D").addEventListener("click", () => { state.mode = "mohr"; updateUI(); });
      container.querySelector("#tabThinCyl").addEventListener("click", () => { state.mode = "cylinder"; updateUI(); });
      container.querySelector("#tabThickCyl").addEventListener("click", () => { state.mode = "thick"; updateUI(); });

      container.querySelector("#rngSx").addEventListener("input", (e) => { state.sx = Number(e.target.value); updateUI(); });
      container.querySelector("#rngSy").addEventListener("input", (e) => { state.sy = Number(e.target.value); updateUI(); });
      container.querySelector("#rngTxy").addEventListener("input", (e) => { state.txy = Number(e.target.value); updateUI(); });
      container.querySelector("#rngMTheta").addEventListener("input", (e) => { state.thetaDeg = Number(e.target.value); updateUI(); });

      container.querySelector("#btnSnapPrincipal").addEventListener("click", () => {
        const cur = computeState();
        state.thetaDeg = Number(cur.thetaP.toFixed(2));
        updateUI();
      });
      container.querySelector("#btnSnapMaxShear").addEventListener("click", () => {
        const cur = computeState();
        let t = Number((cur.thetaP + 45).toFixed(2));
        if (t > 90) t -= 90;
        if (t < -90) t += 90;
        state.thetaDeg = t;
        updateUI();
      });

      container.querySelector("#selVesselMat").addEventListener("change", (e) => { state.material = e.target.value; updateUI(); });
      container.querySelector("#rngVesselN").addEventListener("input", (e) => { state.fos = Number(e.target.value); updateUI(); });
      container.querySelector("#selJointEff").addEventListener("change", (e) => { state.eta = Number(e.target.value); updateUI(); });

      container.querySelector("#tabCylClosed").addEventListener("click", () => { state.closedEnds = true; updateUI(); });
      container.querySelector("#tabCylOpen").addEventListener("click", () => { state.closedEnds = false; updateUI(); });
      container.querySelector("#tabThkClosed").addEventListener("click", () => { state.closedEnds = true; updateUI(); });
      container.querySelector("#tabThkOpen").addEventListener("click", () => { state.closedEnds = false; updateUI(); });
      container.querySelector("#rngCylP").addEventListener("input", (e) => { state.pressureMPa = Number(e.target.value); updateUI(); });
      container.querySelector("#rngCylD").addEventListener("input", (e) => { state.cylD = Number(e.target.value); updateUI(); });
      container.querySelector("#rngCylT").addEventListener("input", (e) => { state.cylT = Number(e.target.value); updateUI(); });

      container.querySelector("#rngThkP").addEventListener("input", (e) => { state.thkP = Number(e.target.value); updateUI(); });
      container.querySelector("#rngThkDi").addEventListener("input", (e) => {
        state.thkDi = Number(e.target.value);
        if (state.thkDo < state.thkDi + 10) state.thkDo = state.thkDi + 10;
        updateUI();
      });
      container.querySelector("#rngThkDo").addEventListener("input", (e) => {
        state.thkDo = Math.max(Number(e.target.value), state.thkDi + 10);
        updateUI();
      });

      container.querySelector("#btnRecordMohr").addEventListener("click", () => {
        const cur = computeState();
        const isThin = state.mode === "cylinder";
        const isThick = state.mode === "thick";
        state.records.push({
          mode: state.mode,
          closedEnds: state.closedEnds,
          pressureMPa: state.pressureMPa,
          cylD: state.cylD,
          cylT: state.cylT,
          thkP: state.thkP,
          thkDi: state.thkDi,
          thkDo: state.thkDo,
          fos: state.fos,
          eta: state.eta,
          material: state.material,
          modeName: isThin
            ? (state.closedEnds ? "Thin Cyl (Closed)" : "Thin Cyl (Open)")
            : isThick
            ? (state.closedEnds ? "Thick Cyl (Closed)" : "Thick Cyl (Open)")
            : "2D Mohr",
          ...cur,
          extra: isThin
            ? `εh=${cur.epsH.toFixed(0)}µε, εl=${cur.epsL.toFixed(0)}µε`
            : isThick
            ? `outer εθ=${cur.epsH.toFixed(0)}µε, εz=${cur.epsL.toFixed(0)}µε`
            : `θp=${cur.thetaP.toFixed(1)}°`
        });
        updateUI();
      });

      container.querySelector("#btnExportMohr").addEventListener("click", () => {
        U.exportCSV(
          "som_exp10_pressure_vessel_mohr.csv",
          ["Trial", "Mode", "Inputs", "Hoop_MPa", "Long_MPa", "Radial_MPa", "S1_MPa", "S2_MPa", "TauMax_MPa", "Allow_MPa", "MaxUtil_pct", "Verdict", "Info"],
          state.records.map((r, i) => {
            const v = r.vessel;
            const vesselRow = (r.mode === "cylinder" || r.mode === "thick") && v;
            return [
              i + 1,
              r.modeName,
              inputsText(r),
              vesselRow ? r.sx.toFixed(1) : "",
              vesselRow ? r.sy.toFixed(1) : "",
              vesselRow ? (r.mode === "thick" ? v.srI : v.sr).toFixed(1) : "",
              r.s1.toFixed(1),
              r.s2.toFixed(1),
              r.tauMax.toFixed(1),
              vesselRow ? v.allow.toFixed(1) : "",
              vesselRow ? (v.safety.maxUtil * 100).toFixed(0) : "",
              vesselRow ? STATUS[v.safety.worst].label : "",
              r.extra
            ];
          })
        );
      });

      container.querySelector("#btnClearMohr").addEventListener("click", () => {
        state.records = [];
        updateUI();
      });

      updateUI();

      return {
        reset() {
          const keep = state.records;
          state = defaultState();
          state.records = keep;
          container.querySelector("#rngSx").value = state.sx;
          container.querySelector("#rngSy").value = state.sy;
          container.querySelector("#rngTxy").value = state.txy;
          container.querySelector("#rngCylP").value = state.pressureMPa;
          container.querySelector("#rngCylD").value = state.cylD;
          container.querySelector("#rngCylT").value = state.cylT;
          container.querySelector("#rngThkP").value = state.thkP;
          container.querySelector("#rngThkDi").value = state.thkDi;
          container.querySelector("#rngThkDo").value = state.thkDo;
          container.querySelector("#selVesselMat").value = state.material;
          container.querySelector("#rngVesselN").value = state.fos;
          container.querySelector("#selJointEff").value = String(state.eta);
          updateUI();
        }
      };
    }
  });
})();
