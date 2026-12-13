(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const END_CONDS = {
    pinnedPinned: { name: "Both Ends Pinned (K = 1.0)", short: "Pinned–Pinned", K: 1.0 },
    fixedFree: { name: "One Fixed, One Free (K = 2.0)", short: "Fixed–Free", K: 2.0 },
    fixedFixed: { name: "Both Ends Fixed (K = 0.5)", short: "Fixed–Fixed", K: 0.5 },
    fixedPinned: { name: "One Fixed, One Pinned (K = 0.7)", short: "Fixed–Pinned", K: 0.7 }
  };

  Lab.registerExperiment({
    id: "buckling-euler",
    order: 8,
    shortTitle: "Column Buckling (Euler)",
    title: "Buckling of Slender Columns & Euler's Critical Load",
    category: "Structural Stability",
    summary:
      "Load slender struts under 4 classic end conditions (Pinned-Pinned, Fixed-Free, Fixed-Fixed, Fixed-Pinned). Watch lateral buckling instability as axial load P approaches Euler's Critical Load Pcr.",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To determine Euler's critical buckling load (<em>Pcr</em>) for slender struts with different end-fixity conditions and plot Load vs Lateral Deflection.</p>
      <h4>Euler's Buckling Formula</h4>
      <div class="formula-box">Pcr = (π² × E × I_min) / Le² &nbsp;&nbsp;|&nbsp;&nbsp; Le = K × L</div>
      <ul>
        <li><strong>Both ends Pinned:</strong> K = 1.0 (Le = L)</li>
        <li><strong>One Fixed, One Free (flagpole):</strong> K = 2.0 (Le = 2L) → 4× weaker!</li>
        <li><strong>Both ends Fixed:</strong> K = 0.5 (Le = L/2) → 4× stronger!</li>
        <li><strong>One Fixed, One Pinned:</strong> K ≈ 0.70 (exact 0.699, Le ≈ 0.70 L) → ~2.04× stronger!</li>
      </ul>
      <div class="formula-box">Slenderness Ratio: λ = Le / k_min &nbsp;&nbsp;where&nbsp;&nbsp; k_min = √(I_min / A)</div>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 800: 2007</strong> (reviewed 2022; revision in progress) — General Construction in Steel (compression members, effective length factors <em>K</em>, and buckling curves).</li>
      </ul>
    `,
    mount(container) {
      const defaultState = () => ({
        endCond: "pinnedPinned",
        L: 600, // mm
        b: 20, // mm
        t: 4, // mm (thin axis buckles!)
        E: 205000, // MPa Steel
        loadRatio: 0, // 0 to 1.08 (fraction of Pcr)
        running: false,
        records: Lab.loadRecords("buckling-euler")
      });

      let state = defaultState();
      let rafId = null;
      let lastTs = 0;

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>Column Buckling Rig &amp; Load–Deflection Curve</h3>
              <span class="exp-badge" id="buckBadge">Stable</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="buckCanvas" width="760" height="460"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-primary" id="btnRunBuck">▶ Increase Axial Load to Buckling</button>
                <button class="btn btn-sm btn-secondary" id="btnZeroBuck">↺ Unload Strut</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordBuck">＋ Record Buckling Trial</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>End Conditions &amp; Axial Load Control</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Boundary Conditions &amp; Strut Geometry (Steel, E=205 GPa)</div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selEndCond">End Support Condition</label>
                  <select id="selEndCond">
                    <option value="pinnedPinned">Both Ends Pinned (Le = 1.0 L)</option>
                    <option value="fixedFree">One Fixed, One Free (Le = 2.0 L)</option>
                    <option value="fixedFixed">Both Ends Fixed (Le = 0.5 L)</option>
                    <option value="fixedPinned">One Fixed, One Pinned (Le = 0.7 L)</option>
                  </select>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Column Length (L)</span><span class="slider-val" id="valBuckL">600 mm</span></div>
                  <input type="range" id="rngBuckL" min="350" max="850" step="50" value="600" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Strut Thickness (t_min)</span><span class="slider-val" id="valBuckT">4.0 mm</span></div>
                  <input type="range" id="rngBuckT" min="2" max="8" step="0.5" value="4" />
                </div>
              </div>

              <div class="control-group" style="border-left:4px solid #e11d48;">
                <div class="control-group-title">Screw Jack Axial Load</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Applied Load Ratio (P / Pcr)</span><span class="slider-val" id="valBuckRatio">0%</span></div>
                  <input type="range" id="rngBuckRatio" min="0" max="105" step="1" value="0" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Applied Axial Load (P)</span><span class="readout-value" id="outBuckP">0.0 N</span></div>
                <div class="readout-card alert"><span class="readout-label">Euler Critical Load (Pcr)</span><span class="readout-value calc-answer" id="outBuckPcr">0.0 N</span></div>
                <div class="readout-card"><span class="readout-label">Effective Length (Le)</span><span class="readout-value" id="outBuckLe">600 mm</span></div>
                <div class="readout-card"><span class="readout-label">Lateral Deflection (δ)</span><span class="readout-value" id="outBuckDelta">0.00 mm</span></div>
                <div class="readout-card ok"><span class="readout-label">Min Inertia (I_min)</span><span class="readout-value calc-answer" id="outBuckI">106.7 mm⁴</span></div>
                <div class="readout-card warn"><span class="readout-label">Slenderness (λ = Le/k)</span><span class="readout-value calc-answer" id="outBuckLam">520</span></div>
              </div>

              <div class="concept-box">
                <strong>Why does it buckle along the thin axis?</strong> A column always buckles about the axis with the <em>minimum</em> Second Moment of Area (<em>I<sub>min</sub> = b·t³ / 12</em>), regardless of which direction you expect!
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportBuck">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearBuck">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="buckTableWrap"></div>
          </div>
          <div id="buckGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#buckCanvas");
      const ctx = U.setupCanvas(canvas, 760, 460);
      const tableWrap = container.querySelector("#buckTableWrap");
      const guideWrap = container.querySelector("#buckGuideWrap");
      const btnRun = container.querySelector("#btnRunBuck");

      function computeBuck() {
        const ec = END_CONDS[state.endCond];
        const Imin = (state.b * Math.pow(state.t, 3)) / 12;
        const A = state.b * state.t;
        const kMin = Math.sqrt(Imin / A);
        const Le = ec.K * state.L;
        const lambda = Le / kMin;
        // Theoretical Euler load uses the nominal E; the "real" strut has this student's E and imperfection
        const Pcr = (Math.PI * Math.PI * state.E * Imin) / (Le * Le); // N (theoretical)
        const Ereal = Lab.vary("buck.E", state.E, 0.03);
        const PcrReal = (Math.PI * Math.PI * Ereal * Imin) / (Le * Le);
        const P = Lab.roundTo(state.loadRatio * PcrReal, 0.1); // load cell reading

        // Lateral deflection from initial crookedness e0 (varies per strut): δ = e0·(P/Pcr)/(1 − P/Pcr)
        const e0 = Lab.vary("buck.e0|" + state.endCond, 0.6, 0.3);
        let delta = 0;
        if (state.loadRatio > 0) {
          if (state.loadRatio < 0.96) {
            delta = e0 * (state.loadRatio / (1 - state.loadRatio));
            // Dial gauge: least count 0.01 mm, ±1.5% reading scatter
            delta = Lab.roundTo(Lab.scatter(`buck.d|${state.endCond}|${state.L}|${state.t}|${state.loadRatio.toFixed(2)}`, delta, 0.015), 0.01);
          } else {
            // Continuous post-buckling branch matching e0*(0.96/0.04) = 24·e0
            delta = e0 * 24 + (state.loadRatio - 0.96) * 260;
          }
        }
        return { ec, Imin, A, kMin, Le, lambda, Pcr, PcrReal, P, delta };
      }

      function modeShape(u, cond) {
        // u in [0, 1] from bottom (y=bot) to top (y=top)
        if (cond === "pinnedPinned") return Math.sin(Math.PI * u);
        if (cond === "fixedFree") return 1 - Math.cos((Math.PI / 2) * u);
        if (cond === "fixedFixed") return 0.5 * (1 - Math.cos(2 * Math.PI * u));
        // Exact Euler fixed-bottom (u=0), pinned-top (u=1) eigenmode (α = 4.49340946):
        // v(0)=0, v'(0)=0, v(1)=0, v''(1)=0, inflection at u = 0.301 from bottom (0.699 from top)
        const a = 4.49340946;
        return Math.sin(a * u) / a - Math.cos(a * u) + 1 - u;
      }

      function draw() {
        const W = 760, H = 460;
        U.clearCanvas(ctx, W, H);
        const cur = computeBuck();

        // Left: Column Testing Frame (x: 25..330)
        const cx = 175;
        const botY = 385, topY = 85;
        const colH = botY - topY;
        const visAmp = Math.min(58, cur.delta * 1.5);

        ctx.save();
        // Frame uprights
        ctx.fillStyle = "#64748b";
        ctx.fillRect(62, 52, 10, 355);
        ctx.fillRect(278, 52, 10, 355);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(48, 385, 254, 24);
        ctx.fillRect(54, 42, 242, 18);

        // Straight reference axis
        ctx.strokeStyle = "#cbd5e1";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, botY);
        ctx.lineTo(cx, topY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Normalize mode shape peak to 1
        let maxShape = 0.001;
        for (let i = 0; i <= 40; i++) {
          maxShape = Math.max(maxShape, Math.abs(modeShape(i / 40, state.endCond)));
        }

        // Buckled column curve
        const buckled = state.loadRatio >= 0.98;
        ctx.strokeStyle = buckled ? "#e11d48" : "#0284c7";
        ctx.lineWidth = Math.max(5, state.t * 1.6);
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = i / 60;
          const yy = botY - u * colH;
          const xx = cx + (modeShape(u, state.endCond) / maxShape) * visAmp;
          if (i === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();

        // End support glyphs
        // Bottom
        if (state.endCond === "pinnedPinned") {
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.arc(cx, botY, 6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(cx - 26, botY - 6, 52, 12);
        }

        // Top
        const topTipX = cx + (modeShape(1, state.endCond) / maxShape) * visAmp;
        if (state.endCond === "pinnedPinned" || state.endCond === "fixedPinned") {
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.arc(topTipX, topY, 6, 0, Math.PI * 2);
          ctx.fill();
        } else if (state.endCond === "fixedFixed") {
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(cx - 26, topY - 6, 52, 12);
        }

        // Axial load arrow
        U.drawArrow(ctx, topTipX, 22, topTipX, topY - 12, "#e11d48", 3, 9);
        U.drawBadge(ctx, `P = ${cur.P.toFixed(0)} N`, topTipX, 18, "#e11d48", "#fff");

        if (buckled) {
          U.drawBadge(ctx, "BUCKLED! P ≥ Pcr", cx, 235, "#e11d48", "#fff");
        }
        U.drawDimensionLine(ctx, 96, topY, 96, botY, `L=${state.L}mm`);
        ctx.restore();

        // Right: Live Load vs Lateral Deflection Chart (x: 335..742)
        const pts = [];
        const ghost = [];
        for (let r = 0; r <= 1.05; r += 0.02) {
          const pVal = r * cur.PcrReal;
          const e0c = Lab.vary("buck.e0|" + state.endCond, 0.6, 0.3);
          const dVal = r < 0.96 ? e0c * (r / (1 - r)) : e0c * 24 + (r - 0.96) * 260;
          const clampedD = Math.min(36, dVal);
          ghost.push([clampedD, pVal]);
          if (r <= state.loadRatio + 0.005) pts.push([clampedD, pVal]);
        }

        const yStep = cur.Pcr < 50 ? 5 : cur.Pcr < 200 ? 20 : 50;

        U.drawXYChart(
          ctx,
          { x: 335, y: 24, w: 408, h: 412 },
          {
            title: `Buckling Curve — ${cur.ec.short}`,
            xLabel: "Lateral Deflection δ (mm)",
            yLabel: "Axial Load P (N)",
            xMin: 0,
            xMax: 36,
            yMin: 0,
            yMax: Math.ceil((cur.Pcr * 1.18) / yStep) * yStep,
            xDigits: 0,
            yDigits: 0,
            color: "#0284c7",
            ghostPoints: ghost,
            points: pts,
            marker: [Math.min(36, cur.delta), cur.P],
            afterPlot(c, mapX, mapY) {
              const py = mapY(cur.Pcr);
              c.strokeStyle = "#e11d48";
              c.setLineDash([6, 4]);
              c.lineWidth = 1.6;
              c.beginPath();
              c.moveTo(mapX(0), py);
              c.lineTo(mapX(36), py);
              c.stroke();
              c.setLineDash([]);
              c.fillStyle = "#e11d48";
              c.font = "700 10.5px 'Segoe UI', sans-serif";
              c.textAlign = "right";
              c.fillText(Lab.student.studentMode ? "Euler Pcr (theory)" : `Euler Pcr = ${cur.Pcr.toFixed(1)} N`, mapX(35), py - 6);
            }
          }
        );
      }

      function updateUI() {
        Lab.saveRecords("buckling-euler", state.records);
        const cur = computeBuck();
        container.querySelector("#valBuckL").textContent = `${state.L} mm`;
        container.querySelector("#valBuckT").textContent = `${state.t.toFixed(1)} mm`;
        container.querySelector("#valBuckRatio").textContent = `${Math.round(state.loadRatio * 100)}%`;
        container.querySelector("#rngBuckRatio").value = Math.round(state.loadRatio * 100);

        container.querySelector("#buckBadge").textContent =
          state.loadRatio >= 0.98 ? "CRITICAL BUCKLING!" : state.loadRatio > 0.7 ? "Approaching Pcr" : "Elastic Stability";

        container.querySelector("#outBuckP").textContent = `${cur.P.toFixed(1)} N`;
        container.querySelector("#outBuckPcr").textContent = `${cur.Pcr.toFixed(1)} N`;
        container.querySelector("#outBuckLe").textContent = `${cur.Le.toFixed(0)} mm`;
        container.querySelector("#outBuckDelta").textContent = `${cur.delta.toFixed(2)} mm`;
        container.querySelector("#outBuckI").textContent = `${cur.Imin.toFixed(1)} mm⁴`;
        container.querySelector("#outBuckLam").textContent = cur.lambda < 80 ? `${Math.round(cur.lambda)} (<80!)` : `${Math.round(cur.lambda)}`;

        btnRun.textContent = state.running ? "⏸ Pause Load" : "▶ Increase Axial Load to Buckling";
        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "End Condition", "K", "L (mm)", "Le (mm)", "t (mm)", "Load P (N)", "δ (mm)", "δ/P (mm/N)", "I_min (mm⁴)", "λ", "Euler Pcr (N)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.endShort,
          r.K.toFixed(1),
          r.L,
          r.Le.toFixed(0),
          r.t.toFixed(1),
          r.P !== undefined ? r.P.toFixed(1) : "—",
          r.delta !== undefined ? r.delta.toFixed(2) : "—",
          r.P > 0 ? (r.delta / r.P).toFixed(5) : "—",
          r.Imin.toFixed(1),
          Math.round(r.lambda),
          r.Pcr.toFixed(1)
        ]);
        U.renderObservationTable(tableWrap, cols, rows);
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cur = computeBuck();
        const ref = latest || {
          endShort: cur.ec.short,
          K: cur.ec.K,
          L: state.L,
          Le: cur.Le,
          b: state.b,
          t: state.t,
          Imin: cur.Imin,
          lambda: cur.lambda,
          Pcr: cur.Pcr
        };

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ["Length L & thickness t", "End support condition (K)", "Observed buckling load Pcr (N)"],
          calculated: ["Effective length Le = K·L", "Minimum inertia I_min", "Slenderness ratio λ", "Euler Pcr"],
          steps: [
            "Keep column length L and thickness t constant, then test all 4 end conditions and record Pcr.",
            "Verify the ratios: Fixed–Fixed has 4× the capacity of Pinned–Pinned, and 16× that of Fixed–Free!",
            "Check that slenderness ratio λ > 80 so Euler's elastic buckling theory remains valid."
          ],
          calcSteps: [
            {
              title: "Step 1: Minimum Second Moment of Area",
              formula: "I_min = (b × t³) / 12",
              subst: `I_min = (${ref.b} × ${ref.t.toFixed(1)}³) / 12 = ${ref.Imin.toFixed(1)} mm⁴`
            },
            {
              title: "Step 2: Effective Length (Le)",
              formula: "Le = K × L",
              subst: `Le = ${ref.K.toFixed(1)} × ${ref.L} = ${ref.Le.toFixed(0)} mm  (${ref.endShort})`
            },
            {
              title: "Step 3: Euler's Critical Buckling Load",
              formula: "Pcr = (π² × E × I_min) / Le²",
              subst: `Pcr = (π² × 205000 × ${ref.Imin.toFixed(1)}) / ${ref.Le.toFixed(0)}² = ${ref.Pcr.toFixed(1)} N`
            },
            {
              title: "Step 4: Experimental Pcr by Southwell Plot",
              formula: "Plot δ/P (y) against δ (x) for readings below buckling: straight line, slope = 1/Pcr ⇒ Pcr,exp = 1/slope ;  % error = (Pcr,exp − Pcr,th)/Pcr,th × 100",
              subst: (() => {
                const same = state.records.filter((r) =>
                  r.P > 0 && r.delta > 0 && r.loadRatio < 0.95 &&
                  r.endShort === ref.endShort && r.L === ref.L && r.t === ref.t);
                if (same.length < 3) {
                  return `Record at least 3 readings (P, δ) below buckling for this strut (have ${same.length}). Tip: stop the load at ~40%, 60%, 75%, 85% and 90% and record each.`;
                }
                const xs = same.map((r) => r.delta);
                const ys = same.map((r) => r.delta / r.P);
                const n = xs.length;
                const mx = xs.reduce((a, b) => a + b, 0) / n;
                const my = ys.reduce((a, b) => a + b, 0) / n;
                let sxy = 0, sxx = 0;
                for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
                const slope = sxx > 0 ? sxy / sxx : NaN;
                const PcrExp = 1 / slope;
                return `${n} readings: least-squares slope = ${slope.toExponential(4)} N⁻¹ ⇒ Pcr,exp = ${PcrExp.toFixed(1)} N | % error vs Euler = ${(((PcrExp - ref.Pcr) / ref.Pcr) * 100).toFixed(1)} %`;
              })()
            }
          ],
          summaryNote: ref.lambda < 80
            ? `Caution: λ = ${Math.round(ref.lambda)} < 80 (intermediate/short column; σ_cr exceeds yield—Rankine–Gordon formula is required in practice).`
            : `Euler Validity Confirmed: λ = ${Math.round(ref.lambda)} ≥ 80 (slender elastic column).`,
          viva: {
            question: "By how much does Euler's critical load change if a Pinned–Pinned column is converted to Fixed–Fixed (same L, E, I)?",
            options: [
              "It increases by 4× (since Le halves from L to L/2)",
              "It increases by 2×",
              "It decreases by half"
            ],
            correctIndex: 0,
            explanation: "Because Pcr ∝ 1 / Le² and Fixed–Fixed cuts Le in half (K = 0.5), Pcr increases by 1 / (0.5)² = 4 times.",
            hint: "Check the exponent of Le in Pcr = π²EI / Le²."
          }
        });
      }

      function stepAnim(ts) {
        if (!state.running) return;
        if (!lastTs) lastTs = ts;
        const dt = (ts - lastTs) / 1000;
        lastTs = ts;
        state.loadRatio = Math.min(1.04, state.loadRatio + dt * 0.25);
        if (state.loadRatio >= 1.04) state.running = false;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      }

      btnRun.addEventListener("click", () => {
        if (state.loadRatio >= 1.04) state.loadRatio = 0;
        state.running = !state.running;
        lastTs = 0;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      });

      container.querySelector("#btnZeroBuck").addEventListener("click", () => {
        state.running = false;
        state.loadRatio = 0;
        updateUI();
      });

      container.querySelector("#selEndCond").addEventListener("change", (e) => {
        state.endCond = e.target.value;
        updateUI();
      });
      container.querySelector("#rngBuckL").addEventListener("input", (e) => { state.L = Number(e.target.value); updateUI(); });
      container.querySelector("#rngBuckT").addEventListener("input", (e) => { state.t = Number(e.target.value); updateUI(); });
      container.querySelector("#rngBuckRatio").addEventListener("input", (e) => {
        state.running = false;
        state.loadRatio = Number(e.target.value) / 100;
        updateUI();
      });

      container.querySelector("#btnRecordBuck").addEventListener("click", () => {
        const cur = computeBuck();
        state.records.push({
          endShort: cur.ec.short,
          K: cur.ec.K,
          L: state.L,
          Le: cur.Le,
          b: state.b,
          t: state.t,
          Imin: cur.Imin,
          lambda: cur.lambda,
          Pcr: cur.Pcr,
          P: cur.P,
          delta: cur.delta,
          loadRatio: state.loadRatio
        });
        updateUI();
      });

      container.querySelector("#btnExportBuck").addEventListener("click", () => {
        U.exportCSV(
          "som_exp8_buckling.csv",
          ["Trial", "EndCondition", "K", "L_mm", "Le_mm", "t_mm", "Load_P_N", "Deflection_mm", "Imin_mm4", "Slenderness", "Pcr_N"],
          state.records.map((r, i) => [i + 1, r.endShort, r.K, r.L, r.Le, r.t, r.P !== undefined ? r.P.toFixed(1) : "", r.delta !== undefined ? r.delta.toFixed(2) : "", r.Imin.toFixed(1), Math.round(r.lambda), r.Pcr.toFixed(1)])
        );
      });

      container.querySelector("#btnClearBuck").addEventListener("click", () => {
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
          container.querySelector("#selEndCond").value = state.endCond;
          container.querySelector("#rngBuckL").value = state.L;
          container.querySelector("#rngBuckT").value = state.t;
          updateUI();
        }
      };
    }
  });
})();
