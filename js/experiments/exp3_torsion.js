(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const SHAFT_MATS = {
    mildSteel: { name: "Mild Steel", G: 80000, tauY: 165, tauU: 290, color: "#0284c7" },
    brass: { name: "Brass", G: 39000, tauY: 120, tauU: 220, color: "#d97706" },
    aluminum: { name: "Aluminum", G: 26000, tauY: 110, tauU: 175, color: "#059669" }
  };

  Lab.registerExperiment({
    id: "torsion-test",
    order: 3,
    shortTitle: "Torsion Test (Rigidity G)",
    title: "Torsion Test on Solid & Hollow Circular Shafts",
    category: "Material Testing",
    summary:
      "Twist solid or hollow shafts in a Torsion Testing Machine. Watch longitudinal surface lines twist into helices, inspect radial shear stress distribution, and determine Modulus of Rigidity (G).",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To perform a torsion test on a circular shaft (solid or hollow), plot Torque (<em>T</em>) vs Angle of Twist (<em>θ</em>), and determine the Modulus of Rigidity (<em>G</em>) and Torsional Shear Strength.</p>
      <h4>Torsion Equation</h4>
      <div class="formula-box">T / J = τ / r = (G × θ) / L</div>
      <div class="formula-box">Solid Shaft: J = (π / 32) × D⁴ &nbsp;&nbsp;|&nbsp;&nbsp; Hollow Shaft: J = (π / 32) × (D⁴ − d⁴)</div>
      <div class="formula-box">Modulus of Rigidity: G = (T × L) / (J × θ) &nbsp;&nbsp;(θ in radians)</div>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 1717: 2018 / ISO 7800</strong> — Metallic Materials — Wire — Simple Torsion Test (counts twists to fracture for wire; related, but not a method for G of shafts).</li>
        <li><strong>ASTM E143</strong> — Standard Test Method for Shear Modulus at Room Temperature.</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Select shaft type (Solid or Hollow), material, outer diameter <em>D</em>, and gauge length <em>L</em>.</li>
        <li>Increase the twist angle using the handwheel slider (or click Auto-Twist).</li>
        <li>Record Torque <em>T</em> and Angle of Twist <em>θ</em> (in degrees &amp; radians) at multiple steps in the elastic zone to calculate <em>G</em>.</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        material: "mildSteel",
        hollow: false,
        D: 16,
        d: 10,
        L: 200,
        thetaDeg: 0,
        running: false,
        records: Lab.loadRecords("torsion-test")
      });

      let state = defaultState();
      let rafId = null;
      let lastTs = 0;

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>Torsion Testing Machine, Cross-Section Stress &amp; T–θ Graph</h3>
              <span class="exp-badge" id="torsionRegime">Zero Twist</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="torsionCanvas" width="760" height="460"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-primary" id="btnAutoTwist">▶ Auto-Twist Shaft</button>
                <button class="btn btn-sm btn-secondary" id="btnZeroTwist">↺ Release Torque</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordTorsion">＋ Record Reading</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Shaft Geometry &amp; Torque Wheel</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Shaft Specification</div>
                <div class="seg-tabs" style="margin-bottom:10px;">
                  <button class="seg-tab active" id="tabSolid">Solid Shaft</button>
                  <button class="seg-tab" id="tabHollow">Hollow Shaft</button>
                </div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selTorsionMat">Material</label>
                  <select id="selTorsionMat">
                    <option value="mildSteel">Mild Steel (G = 80 GPa)</option>
                    <option value="brass">Brass (G = 39 GPa)</option>
                    <option value="aluminum">Aluminum (G = 26 GPa)</option>
                  </select>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Outer Diameter (D)</span><span class="slider-val" id="valTD">16 mm</span></div>
                  <input type="range" id="rngTD" min="12" max="24" step="1" value="16" />
                </div>
                <div class="slider-row" id="rowInnerD" hidden>
                  <div class="slider-label"><span>Inner Diameter (d)</span><span class="slider-val" id="valTd">10 mm</span></div>
                  <input type="range" id="rngTd" min="6" max="18" step="1" value="10" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Gauge Length (L)</span><span class="slider-val" id="valTL">200 mm</span></div>
                  <input type="range" id="rngTL" min="120" max="300" step="20" value="200" />
                </div>
              </div>

              <div class="control-group" style="border-left:4px solid #4f46e5;">
                <div class="control-group-title">Troptometer Angle Wheel</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Angle of Twist (θ)</span><span class="slider-val" id="valTheta">0.0°</span></div>
                  <input type="range" id="rngTheta" min="0" max="45" step="0.5" value="0" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Torque (T)</span><span class="readout-value" id="outTorque">0.0 N·m</span></div>
                <div class="readout-card highlight"><span class="readout-label">Max Shear Stress (τmax)</span><span class="readout-value" id="outTau">0.0 MPa</span></div>
                <div class="readout-card"><span class="readout-label">Polar MOI (J)</span><span class="readout-value calc-answer" id="outJ">6434 mm⁴</span></div>
                <div class="readout-card ok"><span class="readout-label">Apparent G (Elastic)</span><span class="readout-value calc-answer" id="outG">80.0 GPa</span></div>
              </div>

              <div class="concept-box">
                <strong>Why Hollow Shafts?</strong> Shear stress <em>τ = T·r / J</em> is <em>zero</em> at the center and maximum at the outer surface! Removing the lightly stressed core saves weight while preserving high torsional stiffness.
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportTorsion">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearTorsion">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="torsionTableWrap"></div>
          </div>
          <div id="torsionGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#torsionCanvas");
      const ctx = U.setupCanvas(canvas, 760, 460);
      const tableWrap = container.querySelector("#torsionTableWrap");
      const guideWrap = container.querySelector("#torsionGuideWrap");
      const btnAuto = container.querySelector("#btnAutoTwist");

      function tauAtRadius(r, m, thetaRad, L) {
        const tauEl = (m.G * thetaRad * r) / L;
        if (tauEl <= m.tauY) return tauEl;
        const excess = tauEl - m.tauY;
        return m.tauY + (m.tauU - m.tauY) * (1 - Math.exp(-excess / 180));
      }

      function computeForTheta(thetaDeg) {
        const m = Lab.studentize("tor." + state.material, SHAFT_MATS[state.material], { G: 0.03, tauY: 0.05, tauU: 0.04 });
        // Torque dial: fixed calibration error (±1.5%) for this machine, read to 0.1 N·m
        const calib = Lab.scatter("tor.calib|" + state.material, 1, 0.015);
        const dIn = state.hollow ? Math.min(state.d, state.D - 3) : 0;
        const J = (Math.PI / 32) * (Math.pow(state.D, 4) - Math.pow(dIn, 4)); // mm^4
        const R = state.D / 2;
        const Ri = dIn / 2;
        const thetaRad = U.degToRad(thetaDeg);
        const thetaYDeg = U.radToDeg((m.tauY * state.L) / (m.G * R));
        const tauElastic = (m.G * thetaRad * R) / state.L; // MPa
        const isPlastic = tauElastic > m.tauY;
        const tau = tauAtRadius(R, m, thetaRad, state.L);
        let regime = thetaDeg === 0 ? "Zero Twist" : isPlastic ? "Plastic Yielding (Nonlinear T–θ)" : "Elastic Torsion";

        let T_Nmm = 0;
        if (!isPlastic) {
          T_Nmm = (tau * J) / R;
        } else {
          // Exact numerical integration of T = ∫ 2π r² τ(r) dr across [Ri, R]
          const N = 40;
          const dr = (R - Ri) / N;
          for (let i = 0; i < N; i++) {
            const rMid = Ri + (i + 0.5) * dr;
            T_Nmm += 2 * Math.PI * rMid * rMid * tauAtRadius(rMid, m, thetaRad, state.L) * dr;
          }
        }
        const T_Nm = Lab.roundTo((T_Nmm * calib) / 1000, 0.1);
        T_Nmm = T_Nm * 1000;
        const tauShown = isPlastic ? tau : (T_Nmm * R) / J; // τ from the measured torque
        const G_exp_GPa = thetaRad > 0.001 && !isPlastic ? ((T_Nmm * state.L) / (J * thetaRad)) / 1000 : m.G / 1000;
        return { m, dIn, J, R, Ri, thetaRad, thetaYDeg, tauElastic, tau: tauShown, T_Nm, T_Nmm, G_exp_GPa, regime, isPlastic };
      }

      function draw() {
        const W = 760, H = 460;
        U.clearCanvas(ctx, W, H);
        const cur = computeForTheta(state.thetaDeg);

        // Top Apparatus: Torsion Rig (y: 18..205)
        ctx.save();
        // Bed rail
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(24, 155, 712, 18);

        // Left fixed chuck
        ctx.fillStyle = "#334155";
        ctx.fillRect(38, 65, 48, 90);
        ctx.fillStyle = "#475569";
        ctx.fillRect(86, 78, 22, 64);
        U.drawBadge(ctx, "FIXED CHUCK", 62, 48, "#334155", "#fff");

        // Right rotating chuck + Torque Wheel
        ctx.fillStyle = "#334155";
        ctx.fillRect(465, 65, 48, 90);
        ctx.fillStyle = "#475569";
        ctx.fillRect(443, 78, 22, 64);
        U.drawBadge(ctx, "TWIST HEAD", 489, 48, "#4f46e5", "#fff");

        // Shaft body
        const sx1 = 108, sx2 = 443;
        const sy = 110;
        const sh = (state.D / 16) * 28;
        const grad = ctx.createLinearGradient(0, sy - sh / 2, 0, sy + sh / 2);
        grad.addColorStop(0, "#cbd5e1");
        grad.addColorStop(0.35, "#f8fafc");
        grad.addColorStop(1, "#64748b");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 1.6;
        ctx.fillRect(sx1, sy - sh / 2, sx2 - sx1, sh);
        ctx.strokeRect(sx1, sy - sh / 2, sx2 - sx1, sh);

        if (state.hollow) {
          const ih = (cur.dIn / 16) * 28;
          ctx.strokeStyle = "rgba(15, 23, 42, 0.45)";
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(sx1, sy - ih / 2);
          ctx.lineTo(sx2, sy - ih / 2);
          ctx.moveTo(sx1, sy + ih / 2);
          ctx.lineTo(sx2, sy + ih / 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Helical deformation lines along shaft!
        const twistVis = state.thetaDeg * 0.08;
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 2;
        [-0.65, -0.2, 0.25, 0.7].forEach((offset) => {
          ctx.beginPath();
          for (let i = 0; i <= 40; i++) {
            const t = i / 40;
            const px = sx1 + t * (sx2 - sx1);
            const phase = offset + t * twistVis;
            const py = sy + Math.sin(phase) * (sh * 0.46);
            if (Math.cos(phase) >= -0.1) {
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            } else {
              ctx.moveTo(px, py);
            }
          }
          ctx.stroke();
        });

        U.drawDimensionLine(ctx, sx1, 185, sx2, 185, `Gauge Length L = ${state.L} mm`);

        // Cross-section Shear Stress Distribution Diagram (x: 545..735, y: 20..200)
        const cx = 635, cy = 105, rOut = 48, rIn = state.hollow ? (cur.dIn / state.D) * rOut : 0;
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(535, 18, 205, 185, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 11px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Radial Shear Stress τ(r)", cx, 35);

        // Annulus / circle
        ctx.fillStyle = "#e2e8f0";
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy + 8, rOut, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (state.hollow) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(cx, cy + 8, rIn, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Stress profile along vertical upper radius from rIn to rOut
        if (cur.tau > 0.5) {
          ctx.fillStyle = cur.isPlastic ? "rgba(225, 29, 72, 0.22)" : "rgba(2, 132, 199, 0.22)";
          ctx.strokeStyle = cur.isPlastic ? "#e11d48" : "#0284c7";
          ctx.lineWidth = 2;
          const baseScale = 42 / Math.max(cur.tau, 1);
          const steps = 20;
          ctx.beginPath();
          ctx.moveTo(cx, cy + 8 - rIn);
          for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            const rPhys = cur.Ri + frac * (cur.R - cur.Ri);
            const rPx = rIn + frac * (rOut - rIn);
            const tauHere = tauAtRadius(rPhys, cur.m, cur.thetaRad, state.L);
            ctx.lineTo(cx + tauHere * baseScale, cy + 8 - rPx);
          }
          ctx.lineTo(cx, cy + 8 - rOut);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          U.drawArrow(ctx, cx, cy + 8 - rOut + 4, cx + 40, cy + 8 - rOut + 4, "#e11d48", 2, 7);
          ctx.fillStyle = "#0f172a";
          ctx.font = "700 10px 'Cascadia Code', monospace";
          ctx.textAlign = "left";
          ctx.fillText(`τmax=${cur.tau.toFixed(0)}`, cx + 44, cy + 12 - rOut);
        }
        ctx.restore();

        // Bottom Left: Troptometer Dial (x: 20..240, y: 215..445)
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(24, 212, 230, 228, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 11.5px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Troptometer Twist Scale", 139, 232);
        U.drawDialGauge(ctx, 139, 322, 68, state.thetaDeg, 50, "deg", "TWIST θ", 1, true);
        ctx.fillStyle = "#475569";
        ctx.font = "600 10.5px 'Cascadia Code', monospace";
        ctx.fillText(`θ = ${cur.thetaRad.toFixed(4)} rad`, 139, 418);
        ctx.restore();

        // Bottom Right: Live Torque vs Angle of Twist Plot
        const pts = [];
        const ghost = [];
        let maxT = 10;
        for (let deg = 0; deg <= 45; deg += 1) {
          const ev = computeForTheta(deg);
          maxT = Math.max(maxT, ev.T_Nm);
          ghost.push([deg, ev.T_Nm]);
          if (deg <= state.thetaDeg + 0.01) pts.push([deg, ev.T_Nm]);
        }

        U.drawXYChart(
          ctx,
          { x: 274, y: 212, w: 466, h: 228 },
          {
            title: `Torque (T) vs Angle of Twist (θ) — ${cur.m.name}`,
            xLabel: "Angle of Twist θ (degrees)",
            yLabel: "Torque T (N·m)",
            xMin: 0,
            xMax: 45,
            yMin: 0,
            yMax: Math.ceil((maxT * 1.12) / 20) * 20,
            xDigits: 0,
            yDigits: 0,
            color: cur.m.color,
            ghostPoints: ghost,
            points: pts,
            marker: [state.thetaDeg, cur.T_Nm]
          }
        );
      }

      function updateUI() {
        Lab.saveRecords("torsion-test", state.records);
        if (state.d >= state.D - 2) state.d = state.D - 3;
        const cur = computeForTheta(state.thetaDeg);

        container.querySelector("#tabSolid").classList.toggle("active", !state.hollow);
        container.querySelector("#tabHollow").classList.toggle("active", state.hollow);
        container.querySelector("#rowInnerD").hidden = !state.hollow;
        const rngTd = container.querySelector("#rngTd");
        rngTd.max = String(state.D - 3);
        rngTd.value = String(cur.dIn);

        container.querySelector("#valTD").textContent = `${state.D} mm`;
        container.querySelector("#valTd").textContent = `${cur.dIn} mm`;
        container.querySelector("#valTL").textContent = `${state.L} mm`;
        container.querySelector("#valTheta").textContent = `${state.thetaDeg.toFixed(1)}°`;
        container.querySelector("#rngTheta").value = state.thetaDeg;

        container.querySelector("#torsionRegime").textContent = cur.regime;
        container.querySelector("#outTorque").textContent = `${U.fmt(cur.T_Nm, 1)} N·m`;
        container.querySelector("#outTau").textContent = `${U.fmt(cur.tau, 1)} MPa`;
        container.querySelector("#outJ").textContent = `${Math.round(cur.J)} mm⁴`;
        container.querySelector("#outG").textContent = cur.isPlastic ? `${U.fmt(cur.G_exp_GPa, 1)} GPa (ref)` : `${U.fmt(cur.G_exp_GPa, 1)} GPa`;

        btnAuto.textContent = state.running ? "⏸ Pause Twist" : "▶ Auto-Twist Shaft";
        container.querySelector("#btnRecordTorsion").disabled = state.thetaDeg <= 0;
        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Material", "Section", "L (mm)", "J (mm⁴)", "θ (deg)", "θ (rad)", "T (N·m)", "τmax (MPa)", "G (GPa)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.matName,
          r.section,
          r.L,
          Math.round(r.J),
          r.thetaDeg.toFixed(1),
          r.thetaRad.toFixed(4),
          r.T_Nm.toFixed(1),
          r.tau.toFixed(1),
          r.G_exp_GPa.toFixed(1)
        ]);
        U.renderObservationTable(tableWrap, cols, rows);
      }

      function fitElasticG(recs, ref) {
        const elasticPts = (recs || []).filter(
          (r) => !r.isPlastic && r.thetaRad > 0 && r.matName === ref.matName && r.D === ref.D && r.dIn === ref.dIn && r.L === ref.L
        );
        if (elasticPts.length < 2) return null;
        const n = elasticPts.length;
        let sx = 0, sy = 0, sxx = 0, sxy = 0;
        elasticPts.forEach((p) => {
          sx += p.thetaRad;
          sy += p.T_Nm;
          sxx += p.thetaRad * p.thetaRad;
          sxy += p.thetaRad * p.T_Nm;
        });
        const denom = n * sxx - sx * sx;
        if (Math.abs(denom) < 1e-12) return null;
        const slope_Nm_rad = (n * sxy - sx * sy) / denom;
        const G_fit_GPa = ((slope_Nm_rad * 1000 * ref.L) / ref.J) / 1000;
        return { n, slope_Nm_rad, G_fit_GPa };
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const previewTheta = state.thetaDeg > 0 ? state.thetaDeg : Math.min(2.0, Number((computeForTheta(0).thetaYDeg * 0.6).toFixed(1)));
        const cur = computeForTheta(previewTheta);
        const ref = latest || {
          matName: cur.m.name,
          D: state.D,
          dIn: cur.dIn,
          hollow: state.hollow,
          L: state.L,
          J: cur.J,
          thetaDeg: previewTheta,
          thetaRad: cur.thetaRad,
          T_Nm: cur.T_Nm,
          T_Nmm: cur.T_Nmm,
          tau: cur.tau,
          G_exp_GPa: cur.G_exp_GPa,
          isPlastic: cur.isPlastic,
          thetaYDeg: cur.thetaYDeg
        };
        const gFit = fitElasticG(state.records, ref);

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ["Outer/Inner Diameter (D, d)", "Gauge Length L", "Applied Torque T (N·m)", "Angle of Twist θ (deg)"],
          calculated: ["Polar Moment of Inertia J", "Angle θ in radians", "Max Shear Stress τmax", "Modulus of Rigidity G (least-squares fit)"],
          steps: [
            "Choose Solid or Hollow shaft, set D (and d if hollow), and clamp over gauge length L.",
            `Record multiple (T, θ) points inside the elastic limit (θ ≤ θy = ${ref.thetaYDeg.toFixed(1)}°) to verify linear T–θ behavior.`,
            "Convert θ from degrees to radians (θ_rad = θ° × π/180).",
            "Fit the least-squares slope dT/dθ of your elastic points and compute G = (slope × L) / J."
          ],
          calcSteps: [
            {
              title: "Step 1: Polar Moment of Inertia (J)",
              formula: ref.hollow ? "J = (π / 32) × (D⁴ − d⁴)" : "J = (π / 32) × D⁴",
              subst: ref.hollow
                ? `J = (π/32) × (${ref.D}⁴ − ${ref.dIn}⁴) = ${Math.round(ref.J)} mm⁴`
                : `J = (π/32) × ${ref.D}⁴ = ${Math.round(ref.J)} mm⁴`
            },
            {
              title: "Step 2: Maximum Torsional Shear Stress",
              formula: ref.isPlastic ? "Plastic regime (θ > θy): elastic τ = T·R/J no longer applies" : "τmax = (T × R) / J",
              subst: ref.isPlastic
                ? `Beyond yield (θ = ${ref.thetaDeg.toFixed(1)}° > θy = ${ref.thetaYDeg.toFixed(1)}°): outer fiber τmax = ${ref.tau.toFixed(1)} MPa via plastic integration`
                : `τmax = (${ref.T_Nmm.toFixed(0)} N·mm × ${(ref.D / 2).toFixed(1)}) / ${Math.round(ref.J)} = ${ref.tau.toFixed(1)} MPa`
            },
            {
              title: gFit
                ? `Step 3: Modulus of Rigidity (G) — Least-Squares Fit (${gFit.n} elastic points)`
                : "Step 3: Modulus of Rigidity (G)",
              formula: gFit
                ? "slope = (nΣθ·T − ΣθΣT)/(nΣθ² − (Σθ)²) ,  G = (slope × L) / J"
                : "G = (T × L) / (J × θ_rad)  [Record ≥2 elastic readings for least-squares fit]",
              subst: gFit
                ? `Slope (${gFit.n} pts) = ${gFit.slope_Nm_rad.toFixed(1)} N·m/rad ⇒ G = (${(gFit.slope_Nm_rad * 1000).toFixed(0)} × ${ref.L}) / ${Math.round(ref.J)} = ${gFit.G_fit_GPa.toFixed(1)} GPa`
                : ref.isPlastic
                ? `Test is in plastic regime — reduce θ below ${ref.thetaYDeg.toFixed(1)}° to measure elastic G = ${ref.G_exp_GPa.toFixed(1)} GPa`
                : `G = (${ref.T_Nmm.toFixed(0)} × ${ref.L}) / (${Math.round(ref.J)} × ${ref.thetaRad.toFixed(4)}) = ${ref.G_exp_GPa.toFixed(1)} GPa`
            }
          ],
          viva: {
            question: "For the same cross-sectional area and material, how does a hollow shaft compare to a solid shaft in torsion?",
            options: [
              "Hollow shaft transmits MORE torque because material is farther from the center",
              "Solid shaft transmits more torque",
              "Both transmit identical torque"
            ],
            correctIndex: 0,
            explanation: "Because J scales with r⁴, placing material at a larger outer radius dramatically boosts torsional rigidity and torque capacity per unit mass.",
            hint: "Recall that shear stress τ = Tr/J is zero at r = 0 and maximum at the outer skin."
          }
        });
      }

      function stepAnim(ts) {
        if (!state.running) return;
        if (!lastTs) lastTs = ts;
        const dt = (ts - lastTs) / 1000;
        lastTs = ts;
        state.thetaDeg = Math.min(45, state.thetaDeg + dt * 7.5);
        if (state.thetaDeg >= 45) state.running = false;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      }

      btnAuto.addEventListener("click", () => {
        if (state.thetaDeg >= 45) state.thetaDeg = 0;
        state.running = !state.running;
        lastTs = 0;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      });

      container.querySelector("#btnZeroTwist").addEventListener("click", () => {
        state.running = false;
        state.thetaDeg = 0;
        updateUI();
      });

      container.querySelector("#tabSolid").addEventListener("click", () => {
        state.hollow = false;
        updateUI();
      });
      container.querySelector("#tabHollow").addEventListener("click", () => {
        state.hollow = true;
        updateUI();
      });
      container.querySelector("#selTorsionMat").addEventListener("change", (e) => {
        state.material = e.target.value;
        updateUI();
      });
      container.querySelector("#rngTD").addEventListener("input", (e) => {
        state.D = Number(e.target.value);
        updateUI();
      });
      container.querySelector("#rngTd").addEventListener("input", (e) => {
        state.d = Number(e.target.value);
        updateUI();
      });
      container.querySelector("#rngTL").addEventListener("input", (e) => {
        state.L = Number(e.target.value);
        updateUI();
      });
      container.querySelector("#rngTheta").addEventListener("input", (e) => {
        state.running = false;
        state.thetaDeg = Number(e.target.value);
        updateUI();
      });

      container.querySelector("#btnRecordTorsion").addEventListener("click", () => {
        if (state.thetaDeg <= 0) return;
        const cur = computeForTheta(state.thetaDeg);
        state.records.push({
          matName: cur.m.name,
          section: state.hollow ? `Hollow (${state.D}/${cur.dIn})` : `Solid (${state.D})`,
          D: state.D,
          dIn: cur.dIn,
          hollow: state.hollow,
          L: state.L,
          J: cur.J,
          thetaDeg: state.thetaDeg,
          thetaRad: cur.thetaRad,
          T_Nm: cur.T_Nm,
          T_Nmm: cur.T_Nmm,
          tau: cur.tau,
          G_exp_GPa: cur.G_exp_GPa,
          isPlastic: cur.isPlastic,
          thetaYDeg: cur.thetaYDeg
        });
        updateUI();
      });

      container.querySelector("#btnExportTorsion").addEventListener("click", () => {
        U.exportCSV(
          "som_exp3_torsion_test.csv",
          ["Trial", "Material", "Section", "L_mm", "J_mm4", "Theta_deg", "Theta_rad", "Torque_Nm", "TauMax_MPa", "G_GPa"],
          state.records.map((r, i) => [i + 1, r.matName, r.section, r.L, Math.round(r.J), r.thetaDeg.toFixed(1), r.thetaRad.toFixed(4), r.T_Nm.toFixed(1), r.tau.toFixed(1), r.G_exp_GPa.toFixed(1)])
        );
      });

      container.querySelector("#btnClearTorsion").addEventListener("click", () => {
        state.records = [];
        updateUI();
      });

      updateUI();

      return {
        cleanup() {
          state.running = false;
          if (rafId) cancelAnimationFrame(rafId);
        },
        reset() {
          state.running = false;
          if (rafId) cancelAnimationFrame(rafId);
          state = defaultState();
          container.querySelector("#selTorsionMat").value = state.material;
          container.querySelector("#rngTD").value = state.D;
          container.querySelector("#rngTd").value = state.d;
          container.querySelector("#rngTL").value = state.L;
          updateUI();
        }
      };
    }
  });
})();
