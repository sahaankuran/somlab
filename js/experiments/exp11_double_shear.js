(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const SHEAR_MATS = {
    mildSteel: { name: "Mild Steel (Bright Bar)", tauU: 310, color: "#0284c7", fill: "#94a3b8" },
    brass: { name: "Brass Pin (C360)", tauU: 225, color: "#d97706", fill: "#eab308" },
    aluminum: { name: "Aluminum 6061-T6 Pin", tauU: 205, color: "#059669", fill: "#cbd5e1" }
  };

  function getMat(matKey) {
    return Lab.studentize("shear." + matKey, SHEAR_MATS[matKey], { tauU: 0.05 });
  }

  function evalShearCurve(tauU, frac) {
    // Realistic load-displacement shear curve up to sudden shear fracture at frac = 1
    if (frac <= 0) return { dispRatio: 0, loadRatio: 0, stage: "Unloaded" };
    if (frac < 0.28) {
      const t = frac / 0.28;
      return { dispRatio: frac, loadRatio: 0.65 * t, stage: "Elastic Shear Loading" };
    }
    if (frac < 0.995) {
      const t = (frac - 0.28) / (0.995 - 0.28);
      return { dispRatio: frac, loadRatio: 0.65 + 0.35 * (1 - Math.pow(1 - t, 1.8)), stage: "Plastic Shear Yielding" };
    }
    return { dispRatio: 1, loadRatio: 1, stage: "Double Shear Fracture!" };
  }

  Lab.registerExperiment({
    id: "double-shear",
    order: 11,
    shortTitle: "Double Shear Test (UTM)",
    title: "Double Shear Test on Mild Steel & Metal Pins (UTM)",
    category: "Material Testing",
    summary:
      "Test cylindrical metal pins in a Double Shear (or Single Shear) fixture on the UTM. Measure pin diameter d and failure load P to determine ultimate shear strength τ = P / (2 × π d²/4).",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To determine the ultimate shear strength (<em>τ<sub>u</sub></em>) of mild steel, brass, and aluminum pins using a double-shear shackle fixture mounted on a Universal Testing Machine (UTM).</p>
      <h4>Theory &amp; Governing Equations</h4>
      <div class="formula-box">Cross-Sectional Area of Pin: A₀ = (π / 4) × d²</div>
      <div class="formula-box">Double Shear (2 shear planes): τ = P / (2 × A₀) = P / [2 × (π d² / 4)]</div>
      <div class="formula-box">Single Shear (1 shear plane): τ = P / A₀ = P / (π d² / 4)</div>
      <p>In a double-shear clevis fixture, the central tongue shears the pin simultaneously across <strong>two parallel cross-sections</strong>, so the pin resists roughly <strong>twice</strong> the failure load of single shear for the same pin diameter.</p>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 5242: 1979</strong> (Reaffirmed) — Method of Test for Determining Shear Strength of Metals (single/double shear test fixture on UTM).</li>
        <li><strong>IS 1828 (Part 1): 2022</strong> — Calibration and Verification of Static Uniaxial Testing Machines.</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Measure the test pin diameter <em>d</em> at two perpendicular directions using a micrometer/vernier caliper.</li>
        <li>Insert the pin through the hardened steel bushes of the double-shear clevis and central tongue fixture.</li>
        <li>Click <strong>▶ Apply Shear Load</strong> to drive the UTM plunger downward until the pin shears across both planes.</li>
        <li>Note the peak failure load <em>P</em>, then click <strong>＋ Record Shear Trial</strong> and compute <em>τ</em>.</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        material: "mildSteel",
        mode: "double", // double | single
        d: 10.0,
        progress: 0,
        running: false,
        records: Lab.loadRecords("double-shear")
      });

      let state = defaultState();
      let rafId = null;
      let lastTs = 0;

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>UTM Double-Shear Fixture &amp; Load–Displacement Curve</h3>
              <span class="exp-badge" id="shearStageBadge">Unloaded</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="shearCanvas" width="760" height="460"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-primary" id="btnRunShear">▶ Apply Shear Load</button>
                <button class="btn btn-sm btn-secondary" id="btnResetShearPin">↺ Insert New Pin</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordShear">＋ Record Shear Trial</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Shear Fixture &amp; Pin Controls</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Fixture &amp; Pin Specification</div>
                <div class="seg-tabs" style="margin-bottom:10px;">
                  <button class="seg-tab active" id="tabDoubleShear">Double Shear (2 Planes)</button>
                  <button class="seg-tab" id="tabSingleShear">Single Shear (1 Plane)</button>
                </div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selShearMat">Pin Material</label>
                  <select id="selShearMat">
                    <option value="mildSteel">Mild Steel (Bright Bar)</option>
                    <option value="brass">Brass Pin (C360)</option>
                    <option value="aluminum">Aluminum 6061-T6 Pin</option>
                  </select>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Nominal Pin Diameter (d)</span><span class="slider-val" id="valShearD">10.0 mm</span></div>
                  <input type="range" id="rngShearD" min="6" max="14" step="1" value="10" />
                </div>
              </div>

              <div class="control-group" style="border-left:4px solid #e11d48;">
                <div class="control-group-title">UTM Plunger Stroke</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Test Progress</span><span class="slider-val" id="valShearProg">0.0%</span></div>
                  <input type="range" id="rngShearProg" min="0" max="100" step="1" value="0" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Measured Pin Dia (d)</span><span class="readout-value" id="outShearD">10.00 mm</span></div>
                <div class="readout-card highlight"><span class="readout-label">Shear Load (P)</span><span class="readout-value" id="outShearP">0.0 kN</span></div>
                <div class="readout-card"><span class="readout-label">Total Shear Area</span><span class="readout-value calc-answer" id="outShearArea">157.1 mm²</span></div>
                <div class="readout-card ok"><span class="readout-label">Shear Strength (τ)</span><span class="readout-value calc-answer" id="outShearTau">0.0 MPa</span></div>
              </div>

              <div class="concept-box">
                <strong>Double vs Single Shear:</strong> In Double Shear, the central plunger pushes the middle slug down across <em>two</em> parallel shear faces (total area = <em>2 × πd²/4</em>). Switch to Single Shear to verify that failure load halves!
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportShear">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearShear">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="shearTableWrap"></div>
          </div>
          <div id="shearGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#shearCanvas");
      const ctx = U.setupCanvas(canvas, 760, 460);
      const tableWrap = container.querySelector("#shearTableWrap");
      const guideWrap = container.querySelector("#shearGuideWrap");
      const btnRun = container.querySelector("#btnRunShear");
      const rngProg = container.querySelector("#rngShearProg");

      function computeShear() {
        const m = getMat(state.material);
        const planes = state.mode === "double" ? 2 : 1;
        const cfg = `${state.material}|${state.mode}|${state.d}`;
        const dMeas = Lab.roundTo(Lab.scatter("shear.d|" + cfg, state.d, 0.005), 0.01);
        const A0 = (Math.PI / 4) * dMeas * dMeas;
        const shearArea = planes * A0;
        const ev = evalShearCurve(m.tauU, state.progress);
        const PmaxTrue = (m.tauU * shearArea) / 1000;
        const PmaxMeas = Lab.roundTo(Lab.scatter("shear.P|" + cfg, PmaxTrue, 0.012), 0.1);
        const P_kN = Lab.roundTo(PmaxMeas * ev.loadRatio, 0.1);
        const tauMeas = (PmaxMeas * 1000) / shearArea;
        const dispMm = Lab.roundTo(ev.dispRatio * (state.d * 0.28), 0.01);
        const broken = state.progress >= 0.995;
        return { m, planes, dMeas, A0, shearArea, PmaxMeas, P_kN, tauMeas, dispMm, stage: ev.stage, broken };
      }

      function draw() {
        const W = 760, H = 460;
        U.clearCanvas(ctx, W, H);
        const cur = computeShear();

        // Left: Double/Single Shear Fixture (x: 20..330)
        ctx.save();
        const cx = 175;
        const dropPx = cur.broken ? 14 : state.progress * 6;
        const pinY = 235;
        const pinR = Math.max(8, (state.d / 10) * 12);

        // Base platen
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(36, 378, 278, 24);

        if (state.mode === "double") {
          // Outer fixed clevis cheeks (left and right)
          ctx.fillStyle = "#334155";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.6;
          ctx.fillRect(68, 185, 58, 193);
          ctx.strokeRect(68, 185, 58, 193);
          ctx.fillRect(224, 185, 58, 193);
          ctx.strokeRect(224, 185, 58, 193);

          // Central moving tongue / shear plunger
          ctx.fillStyle = "#475569";
          ctx.fillRect(130, 88 + dropPx, 90, 215);
          ctx.strokeRect(130, 88 + dropPx, 90, 215);

          // Cylindrical Test Pin (split into 3 pieces on double shear fracture)
          ctx.fillStyle = cur.m.fill;
          if (!cur.broken) {
            ctx.fillRect(54, pinY - pinR + dropPx * 0.35, 242, pinR * 2);
            ctx.strokeRect(54, pinY - pinR + dropPx * 0.35, 242, pinR * 2);
          } else {
            // Left & right outer stubs stay in fixed cheeks
            ctx.fillRect(54, pinY - pinR, 74, pinR * 2);
            ctx.strokeRect(54, pinY - pinR, 74, pinR * 2);
            ctx.fillRect(222, pinY - pinR, 74, pinR * 2);
            ctx.strokeRect(222, pinY - pinR, 74, pinR * 2);
            // Center sheared slug drops with plunger
            ctx.fillRect(128, pinY - pinR + dropPx, 94, pinR * 2);
            ctx.strokeRect(128, pinY - pinR + dropPx, 94, pinR * 2);
          }

          // Highlight the 2 shear planes
          ctx.strokeStyle = "#e11d48";
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          [128, 222].forEach((sx) => {
            ctx.beginPath();
            ctx.moveTo(sx, 175);
            ctx.lineTo(sx, 315);
            ctx.stroke();
          });
          ctx.setLineDash([]);
          U.drawBadge(ctx, "2 SHEAR PLANES", cx, 342, cur.broken ? "#e11d48" : "#334155", "#fff");
        } else {
          // Single shear fixture: left fixed block, right moving blade
          ctx.fillStyle = "#334155";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.6;
          ctx.fillRect(72, 185, 102, 193);
          ctx.strokeRect(72, 185, 102, 193);

          ctx.fillStyle = "#475569";
          ctx.fillRect(176, 88 + dropPx, 96, 215);
          ctx.strokeRect(176, 88 + dropPx, 96, 215);

          ctx.fillStyle = cur.m.fill;
          if (!cur.broken) {
            ctx.fillRect(60, pinY - pinR + dropPx * 0.25, 226, pinR * 2);
            ctx.strokeRect(60, pinY - pinR + dropPx * 0.25, 226, pinR * 2);
          } else {
            ctx.fillRect(60, pinY - pinR, 115, pinR * 2);
            ctx.strokeRect(60, pinY - pinR, 115, pinR * 2);
            ctx.fillRect(175, pinY - pinR + dropPx, 111, pinR * 2);
            ctx.strokeRect(175, pinY - pinR + dropPx, 111, pinR * 2);
          }

          ctx.strokeStyle = "#e11d48";
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(175, 175);
          ctx.lineTo(175, 315);
          ctx.stroke();
          ctx.setLineDash([]);
          U.drawBadge(ctx, "1 SHEAR PLANE", cx, 342, cur.broken ? "#e11d48" : "#334155", "#fff");
        }

        // Load arrow on top plunger
        if (cur.P_kN > 0.2) {
          U.drawArrow(ctx, cx, 32, cx, 84 + dropPx, "#e11d48", 3, 9);
          U.drawBadge(ctx, `P = ${cur.P_kN.toFixed(1)} kN`, cx, 24, "#e11d48", "#fff");
        }
        if (cur.broken) {
          U.drawBadge(ctx, state.mode === "double" ? "DOUBLE SHEAR FRACTURE!" : "SINGLE SHEAR FRACTURE!", cx, 422, "#e11d48", "#fff");
        }
        ctx.restore();

        // Right: Live Shear Load vs Plunger Displacement XY Plot
        const pts = [];
        const ghost = [];
        const maxDisp = state.d * 0.28;
        for (let i = 0; i <= 80; i++) {
          const f = i / 80;
          const ev = evalShearCurve(cur.m.tauU, f);
          const dPt = ev.dispRatio * maxDisp;
          const pPt = cur.PmaxMeas * ev.loadRatio;
          ghost.push([dPt, pPt]);
          if (f <= state.progress + 1e-6) pts.push([dPt, pPt]);
        }

        U.drawXYChart(
          ctx,
          { x: 335, y: 24, w: 408, h: 412 },
          {
            title: `Shear Load (P) vs Plunger Travel — ${cur.m.name}`,
            xLabel: "Plunger Travel Δ (mm)",
            yLabel: "Shear Load P (kN)",
            xMin: 0,
            xMax: Number((maxDisp * 1.12).toFixed(1)),
            yMin: 0,
            yMax: Math.max(10, Math.ceil((cur.PmaxMeas * 1.18) / 10) * 10),
            xDigits: 1,
            yDigits: 0,
            color: cur.m.color,
            ghostPoints: ghost,
            points: pts,
            marker: [cur.dispMm, cur.P_kN]
          }
        );
      }

      function updateUI() {
        Lab.saveRecords("double-shear", state.records);
        const cur = computeShear();
        container.querySelector("#tabDoubleShear").classList.toggle("active", state.mode === "double");
        container.querySelector("#tabSingleShear").classList.toggle("active", state.mode === "single");
        container.querySelector("#valShearD").textContent = `${state.d.toFixed(1)} mm`;
        container.querySelector("#valShearProg").textContent = `${Math.round(state.progress * 100)}%`;
        rngProg.value = String(Math.round(state.progress * 100));

        container.querySelector("#shearStageBadge").textContent = cur.stage;
        container.querySelector("#outShearD").textContent = `${cur.dMeas.toFixed(2)} mm`;
        container.querySelector("#outShearP").textContent = `${cur.P_kN.toFixed(1)} kN`;
        container.querySelector("#outShearArea").textContent = `${cur.shearArea.toFixed(1)} mm²`;
        container.querySelector("#outShearTau").textContent = cur.broken ? `${cur.tauMeas.toFixed(1)} MPa` : `${((cur.P_kN * 1000) / cur.shearArea).toFixed(1)} MPa`;

        btnRun.textContent = state.running ? "⏸ Pause Load" : cur.broken ? "✓ Pin Sheared (Reset)" : "▶ Apply Shear Load";
        btnRun.disabled = cur.broken && !state.running;
        container.querySelector("#btnRecordShear").disabled = !cur.broken;
        container.querySelector("#btnRecordShear").title = cur.broken ? "" : "Shear the pin to failure (100%) before recording failure load P";

        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Material", "Mode", "Pin Dia d (mm)", "Failure Load P (kN)", "Shear Area (mm²)", "Shear Strength τ (MPa)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.matName,
          r.modeName,
          r.dMeas.toFixed(2),
          r.PmaxMeas.toFixed(1),
          r.shearArea.toFixed(1),
          r.tauMeas.toFixed(1)
        ]);
        U.renderObservationTable(tableWrap, cols, rows, "Shear the pin to failure and click '+ Record Shear Trial'.");
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cur = computeShear();
        const ref = latest || {
          matName: cur.m.name,
          planes: cur.planes,
          modeName: state.mode === "double" ? "Double Shear" : "Single Shear",
          dMeas: cur.dMeas,
          A0: cur.A0,
          shearArea: cur.shearArea,
          PmaxMeas: cur.PmaxMeas,
          tauMeas: cur.tauMeas
        };

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ["Pin diameter d (mm)", "Number of shear planes (2 for Double, 1 for Single)", "Failure load P (kN)"],
          calculated: ["Pin area A₀ = πd²/4", "Total shear area (2A₀ or A₀)", "Ultimate Shear Strength τ (MPa)"],
          steps: [
            "Measure the pin diameter d with a micrometer/vernier caliper.",
            "Mount the pin in the Double Shear (2 planes) shackle and run the UTM plunger to fracture.",
            "Record the peak failure load P, then compute τ = P / (2 × π d²/4).",
            "Repeat in Single Shear mode to verify that failure load is half that of Double Shear."
          ],
          calcSteps: [
            {
              title: "Step 1: Pin Cross-Sectional Area & Total Shear Area",
              formula: ref.planes === 2 ? "A₀ = (π/4)·d² ,  A_shear = 2 × A₀" : "A₀ = (π/4)·d² ,  A_shear = 1 × A₀",
              subst: `A₀ = (π/4)×${ref.dMeas.toFixed(2)}² = ${ref.A0.toFixed(1)} mm² | A_shear = ${ref.planes} × ${ref.A0.toFixed(1)} = ${ref.shearArea.toFixed(1)} mm²`
            },
            {
              title: "Step 2: Ultimate Shear Strength (τ)",
              formula: ref.planes === 2 ? "τ = P / (2 × π d² / 4)" : "τ = P / (π d² / 4)",
              subst: `τ = (${(ref.PmaxMeas * 1000).toFixed(0)} N) / ${ref.shearArea.toFixed(1)} mm² = ${ref.tauMeas.toFixed(1)} MPa`
            }
          ],
          summaryNote: `Result: ${ref.matName} (${ref.modeName}) | τ_u = ${ref.tauMeas.toFixed(1)} MPa`,
          viva: {
            question: "Why is a double-shear pin joint preferred over a single-shear lap joint for heavy loads?",
            options: [
              "Two shear planes share the load (2× capacity) and bending eccentricity is eliminated",
              "Double shear halves the pin diameter",
              "Single shear has zero shear stress"
            ],
            correctIndex: 0,
            explanation: "A symmetric double-shear clevis divides the load equally across two cross-sections (A_shear = 2A₀) without twisting the joint.",
            hint: "Count how many pin cross-sections must be cut for the center tongue to pull out."
          }
        });
      }

      function stepAnim(ts) {
        if (!state.running) return;
        if (!lastTs) lastTs = ts;
        const dt = (ts - lastTs) / 1000;
        lastTs = ts;
        state.progress = Math.min(1, state.progress + dt * 0.28);
        if (state.progress >= 1) state.running = false;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      }

      btnRun.addEventListener("click", () => {
        if (state.progress >= 0.995) return;
        state.running = !state.running;
        lastTs = 0;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      });

      container.querySelector("#btnResetShearPin").addEventListener("click", () => {
        state.running = false;
        if (rafId) cancelAnimationFrame(rafId);
        state.progress = 0;
        updateUI();
      });

      container.querySelector("#tabDoubleShear").addEventListener("click", () => { state.mode = "double"; state.running = false; state.progress = 0; updateUI(); });
      container.querySelector("#tabSingleShear").addEventListener("click", () => { state.mode = "single"; state.running = false; state.progress = 0; updateUI(); });
      container.querySelector("#selShearMat").addEventListener("change", (e) => { state.material = e.target.value; state.running = false; state.progress = 0; updateUI(); });
      container.querySelector("#rngShearD").addEventListener("input", (e) => { state.d = Number(e.target.value); updateUI(); });
      rngProg.addEventListener("input", (e) => { state.running = false; state.progress = Number(e.target.value) / 100; updateUI(); });

      container.querySelector("#btnRecordShear").addEventListener("click", () => {
        const cur = computeShear();
        if (!cur.broken) return;
        state.records.push({
          matName: cur.m.name,
          planes: cur.planes,
          modeName: state.mode === "double" ? "Double Shear" : "Single Shear",
          dMeas: cur.dMeas,
          A0: cur.A0,
          shearArea: cur.shearArea,
          PmaxMeas: cur.PmaxMeas,
          tauMeas: cur.tauMeas
        });
        updateUI();
      });

      container.querySelector("#btnExportShear").addEventListener("click", () => {
        U.exportCSV(
          "som_exp11_double_shear.csv",
          ["Trial", "Material", "Mode", "Pin_Dia_mm", "Failure_Load_kN", "ShearArea_mm2", "ShearStrength_MPa"],
          state.records.map((r, i) => [i + 1, r.matName, r.modeName, r.dMeas.toFixed(2), r.PmaxMeas.toFixed(1), r.shearArea.toFixed(1), r.tauMeas.toFixed(1)])
        );
      });

      container.querySelector("#btnClearShear").addEventListener("click", () => {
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
          container.querySelector("#selShearMat").value = state.material;
          container.querySelector("#rngShearD").value = state.d;
          updateUI();
        }
      };
    }
  });
})();
