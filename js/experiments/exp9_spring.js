(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const SPRING_MATS = {
    springSteel: { name: "Spring Steel", G: 80000, color: "#0284c7" },
    phosphorBronze: { name: "Phosphor Bronze", G: 42000, color: "#d97706" },
    brass: { name: "Brass", G: 38000, color: "#ca8a04" }
  };

  Lab.registerExperiment({
    id: "helical-spring",
    order: 9,
    shortTitle: "Helical Spring & Rigidity",
    title: "Close-Coiled Helical Spring Stiffness & Modulus of Rigidity",
    category: "Elasticity & Springs",
    summary:
      "Add slotted weights to a suspended close-coiled helical spring rig (Single, Series, or Parallel). Read extension on the vertical millimeter scale, compute stiffness k, Wahl shear stress, and Rigidity G.",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To determine the stiffness (<em>k</em>), Modulus of Rigidity (<em>G</em>) of the spring wire, and maximum shear stress of a close-coiled helical spring, and compare Single, Series, and Parallel combinations.</p>
      <h4>Formulas</h4>
      <div class="formula-box">Deflection: δ = (8 × W × D³ × n) / (G × d⁴) &nbsp;&nbsp;⇒&nbsp;&nbsp; Stiffness: k = W / δ = (G × d⁴) / (8 × D³ × n)</div>
      <div class="formula-box">Wahl Stress Factor: Kw = (4C − 1)/(4C − 4) + 0.615/C &nbsp;&nbsp;(C = D/d)</div>
      <div class="formula-box">Max Shear Stress: τmax = Kw × (8 × W × D) / (π × d³)</div>
      <div class="formula-box">Series: 1/k_eq = 1/k + 1/k = 2/k (k_eq = k/2) &nbsp;&nbsp;|&nbsp;&nbsp; Parallel: k_eq = k + k = 2k</div>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 7906 (Part 1): 1997</strong> — Helical Compression Springs: Design and Calculation for Springs made from Circular Section Wire and Bar. Note: this series covers <em>compression</em> springs; this experiment loads a close-coiled spring in <em>tension</em>, but the same stiffness formula k = Gd⁴/(8D³n) and Wahl factor apply to the coil body.</li>
        <li><strong>IS 7906 (Part 2): 1975</strong> — Helical Compression Springs: Specification for Cold Coiled Springs made from Circular Section Wire and Bar.</li>
      </ul>
    `,
    mount(container) {
      const defaultState = () => ({
        mode: "single", // single | series | parallel
        material: "springSteel",
        d: 3.0, // wire diameter mm
        D: 28, // mean coil dia mm
        n: 12, // active coils
        massKg: 2.0, // hanging load mass kg (W = m*g)
        animY: 0,
        velY: 0,
        records: Lab.loadRecords("helical-spring")
      });

      let state = defaultState();
      let rafId = null;

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>Helical Spring Rig, Slotted Weights &amp; Load–Deflection Plot</h3>
              <span class="exp-badge" id="springModeBadge">Single Spring</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="springCanvas" width="760" height="455"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="seg-tabs">
                <button class="seg-tab active" id="tabSpSingle">Single Spring (k)</button>
                <button class="seg-tab" id="tabSpSeries">Series (k/2)</button>
                <button class="seg-tab" id="tabSpParallel">Parallel (2k)</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordSpring">＋ Record Reading</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Spring Dimensions &amp; Weight Hanger</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Coil Parameters</div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selSpMat">Wire Material</label>
                  <select id="selSpMat">
                    <option value="springSteel">Spring Steel (G = 80 GPa)</option>
                    <option value="phosphorBronze">Phosphor Bronze (G = 42 GPa)</option>
                    <option value="brass">Brass (G = 38 GPa)</option>
                  </select>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Wire Diameter (d)</span><span class="slider-val" id="valSpd">3.0 mm</span></div>
                  <input type="range" id="rngSpd" min="2.0" max="5.0" step="0.5" value="3.0" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Mean Coil Diameter (D)</span><span class="slider-val" id="valSpD">28 mm</span></div>
                  <input type="range" id="rngSpD" min="18" max="42" step="2" value="28" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Active Coils (n)</span><span class="slider-val" id="valSpn">12</span></div>
                  <input type="range" id="rngSpn" min="6" max="20" step="1" value="12" />
                </div>
              </div>

              <div class="control-group" style="border-left:4px solid #059669;">
                <div class="control-group-title">Slotted Weight Hanger</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Hanging Mass (m)</span><span class="slider-val" id="valSpMass">2.0 kg (19.62 N)</span></div>
                  <input type="range" id="rngSpMass" min="0" max="10" step="0.5" value="2.0" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Extension (δ)</span><span class="readout-value" id="outSpDelta">0.00 mm</span></div>
                <div class="readout-card highlight"><span class="readout-label">Eff. Stiffness (k_eq)</span><span class="readout-value calc-answer" id="outSpK">0.00 N/mm</span></div>
                <div class="readout-card warn"><span class="readout-label">Max Shear Stress (τmax)</span><span class="readout-value calc-answer" id="outSpTau">0.0 MPa</span></div>
                <div class="readout-card ok"><span class="readout-label">Rigidity (G)</span><span class="readout-value calc-answer" id="outSpG">80.0 GPa</span></div>
              </div>

              <div class="concept-box">
                <strong>Torsion Inside a Spring!</strong> Even though you pull a helical spring axially, the wire itself is primarily subjected to <em>twisting (torsion)</em>! That is why spring stiffness depends on Shear Modulus <em>G</em>, not <em>E</em>.
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportSpring">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearSpring">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="springTableWrap"></div>
          </div>
          <div id="springGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#springCanvas");
      const ctx = U.setupCanvas(canvas, 760, 455);
      const tableWrap = container.querySelector("#springTableWrap");
      const guideWrap = container.querySelector("#springGuideWrap");

      function computeSpring() {
        const m = Lab.studentize("spring." + state.material, SPRING_MATS[state.material], { G: 0.03 });
        const kSingle = (m.G * Math.pow(state.d, 4)) / (8 * Math.pow(state.D, 3) * state.n); // N/mm
        const kEq = state.mode === "single" ? kSingle : state.mode === "series" ? kSingle / 2 : kSingle * 2;
        const W_N = state.massKg * Lab.G;
        // Pointer on the mm scale: read to 0.1 mm, ±1% repeatable scatter
        const deltaTrue = W_N / kEq; // mm
        const delta = Lab.roundTo(Lab.scatter(`spring.d|${state.material}|${state.mode}|${state.d}|${state.D}|${state.n}|${state.massKg}`, deltaTrue, 0.01), 0.1);
        const kMeas = delta > 0 ? W_N / delta : NaN; // experimental equivalent stiffness
        const C = state.D / state.d;
        const Kw = (4 * C - 1) / (4 * C - 4) + 0.615 / C;
        const W_per_spring = state.mode === "parallel" ? W_N / 2 : W_N;
        const tauMax = Kw * ((8 * W_per_spring * state.D) / (Math.PI * Math.pow(state.d, 3)));
        return { m, kSingle, kEq, kMeas, W_N, delta, C, Kw, tauMax };
      }

      function drawCoil(cx, yTop, yBot, radiusPx, coils, wirePx, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = wirePx;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(cx, yTop);
        const startY = yTop + 14;
        const endY = yBot - 14;
        const pitch = (endY - startY) / coils;
        ctx.lineTo(cx, startY);
        for (let i = 0; i < coils; i++) {
          const y1 = startY + i * pitch;
          const ym = y1 + pitch * 0.5;
          const y2 = y1 + pitch;
          ctx.lineTo(cx + radiusPx, ym);
          ctx.lineTo(cx - radiusPx, y2);
        }
        ctx.lineTo(cx, yBot);
        ctx.stroke();
        ctx.restore();
      }

      function draw() {
        const W = 760, H = 455;
        U.clearCanvas(ctx, W, H);
        const cur = computeSpring();

        // Left: Spring Stand + Vertical Ruler (x: 20..330)
        ctx.save();
        // Stand base & upright
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(42, 412, 230, 20);
        ctx.fillStyle = "#475569";
        ctx.fillRect(62, 42, 14, 370);
        ctx.fillRect(62, 42, 190, 14);

        const topHookY = 56;
        const baseRestLen = state.mode === "series" ? 165 : 130;
        const zeroTickY = topHookY + baseRestLen + 4;

        // Vertical millimeter scale on stand (aligned so 0 mm matches unloaded pointer!)
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#94a3b8";
        ctx.fillRect(245, 76, 40, 320);
        ctx.strokeRect(245, 76, 40, 320);
        for (let mm = 0; mm <= 120; mm += 10) {
          const yy = zeroTickY + mm * 1.3;
          if (yy <= 388) {
            ctx.strokeStyle = "#334155";
            ctx.beginPath();
            ctx.moveTo(245, yy);
            ctx.lineTo(257, yy);
            ctx.stroke();
            ctx.fillStyle = "#334155";
            ctx.font = "600 9px 'Cascadia Code', monospace";
            ctx.textAlign = "left";
            ctx.fillText(String(mm), 259, yy + 3);
          }
        }

        const curDelta = Math.max(0, state.animY);
        const maxRulerPx = 386 - zeroTickY;
        const stretchPx = Math.min(maxRulerPx, curDelta * 1.3);
        const botHookY = topHookY + baseRestLen + stretchPx;

        const coilR = (state.D / 28) * 18;
        const wireW = Math.max(2.2, state.d * 1.0);

        if (state.mode === "single") {
          drawCoil(162, topHookY, botHookY, coilR, state.n, wireW, cur.m.color);
        } else if (state.mode === "series") {
          const midY = (topHookY + botHookY) / 2;
          drawCoil(162, topHookY, midY, coilR, state.n, wireW, cur.m.color);
          drawCoil(162, midY, botHookY, coilR, state.n, wireW, "#4f46e5");
        } else {
          // Parallel rigid crossbar
          ctx.fillStyle = "#334155";
          ctx.fillRect(118, botHookY - 5, 88, 8);
          drawCoil(134, topHookY, botHookY - 5, coilR * 0.82, state.n, wireW, cur.m.color);
          drawCoil(190, topHookY, botHookY - 5, coilR * 0.82, state.n, wireW, "#4f46e5");
        }

        // Pointer needle to mm scale
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(162, botHookY + 4);
        ctx.lineTo(245, botHookY + 4);
        ctx.stroke();
        if (curDelta * 1.3 > maxRulerPx) {
          U.drawBadge(ctx, `δ=${cur.delta.toFixed(0)}mm (Max Travel)`, 162, 424, "#d97706", "#fff");
        }

        // Weight hanger & slotted discs
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(162, botHookY);
        ctx.lineTo(162, botHookY + 46);
        ctx.stroke();
        ctx.fillStyle = "#334155";
        ctx.fillRect(142, botHookY + 44, 40, 6);

        const numDiscs = Math.round(state.massKg * 2);
        for (let i = 0; i < Math.min(12, numDiscs); i++) {
          ctx.fillStyle = i % 2 === 0 ? "#0f172a" : "#475569";
          ctx.fillRect(144, botHookY + 38 - i * 3.2, 36, 2.8);
        }
        U.drawBadge(ctx, `${state.massKg.toFixed(1)} kg (${cur.W_N.toFixed(1)} N)`, 162, botHookY + 66, "#0f172a", "#fff");
        ctx.restore();

        // Right: Live Load vs Extension Graph
        const pts = [];
        const maxMass = 10;
        const maxW = maxMass * Lab.G;
        const maxD = maxW / cur.kEq;
        for (let m = 0; m <= maxMass; m += 0.5) {
          const wN = m * Lab.G;
          pts.push([wN / cur.kEq, wN]);
        }

        U.drawXYChart(
          ctx,
          { x: 325, y: 24, w: 416, h: 408 },
          {
            title: `Load (W) vs Extension (δ) — Slope = k_eq`,
            xLabel: "Spring Extension δ (mm)",
            yLabel: "Applied Load W (N)",
            xMin: 0,
            xMax: Math.max(10, Math.ceil((maxD * 1.1) / 10) * 10),
            yMin: 0,
            yMax: 110,
            xDigits: 0,
            yDigits: 0,
            color: cur.m.color,
            points: pts,
            marker: [cur.delta, cur.W_N],
            afterPlot(c, mapX, mapY) {
              c.fillStyle = "#065f46";
              c.font = "700 11px 'Cascadia Code', monospace";
              c.textAlign = "left";
              c.fillText(Lab.student.studentMode ? "Slope = k_eq (find from your readings)" : `Slope k_eq = ${cur.kEq.toFixed(2)} N/mm`, mapX(maxD * 0.1), mapY(95));
            }
          }
        );
      }

      function animateSpring() {
        const cur = computeSpring();
        const diff = cur.delta - state.animY;
        state.velY = (state.velY + diff * 0.18) * 0.78;
        state.animY += state.velY;
        draw();
        if (Math.abs(diff) > 0.05 || Math.abs(state.velY) > 0.05) {
          rafId = requestAnimationFrame(animateSpring);
        } else {
          state.animY = cur.delta;
          state.velY = 0;
          draw();
          rafId = null;
        }
      }

      function triggerBounce() {
        if (!rafId) rafId = requestAnimationFrame(animateSpring);
      }

      function updateUI() {
        Lab.saveRecords("helical-spring", state.records);
        const cur = computeSpring();
        container.querySelector("#tabSpSingle").classList.toggle("active", state.mode === "single");
        container.querySelector("#tabSpSeries").classList.toggle("active", state.mode === "series");
        container.querySelector("#tabSpParallel").classList.toggle("active", state.mode === "parallel");
        container.querySelector("#springModeBadge").textContent =
          state.mode === "single" ? "Single Spring" : state.mode === "series" ? "2 Springs in Series" : "2 Springs in Parallel";

        container.querySelector("#valSpd").textContent = `${state.d.toFixed(1)} mm`;
        container.querySelector("#valSpD").textContent = `${state.D} mm`;
        container.querySelector("#valSpn").textContent = `${state.n}`;
        container.querySelector("#valSpMass").textContent = `${state.massKg.toFixed(1)} kg (${cur.W_N.toFixed(1)} N)`;

        container.querySelector("#outSpDelta").textContent = `${cur.delta.toFixed(1)} mm`;
        container.querySelector("#outSpK").textContent = Number.isFinite(cur.kMeas) ? `${cur.kMeas.toFixed(2)} N/mm` : "—";
        container.querySelector("#outSpTau").textContent = `${cur.tauMax.toFixed(1)} MPa`;
        container.querySelector("#outSpG").textContent = `${(cur.m.G / 1000).toFixed(0)} GPa`;
        container.querySelector("#btnRecordSpring").disabled = state.massKg <= 0;

        triggerBounce();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Mode", "Material", "d (mm)", "D (mm)", "n", "Load W (N)", "δ (mm)", "k_eq (N/mm)", "τmax (MPa)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.modeName,
          r.matName,
          r.d.toFixed(1),
          r.D,
          r.n,
          r.W_N.toFixed(2),
          r.delta.toFixed(1),
          (r.kMeas !== undefined && Number.isFinite(r.kMeas) ? r.kMeas : r.kEq).toFixed(2),
          r.tauMax.toFixed(1)
        ]);
        U.renderObservationTable(tableWrap, cols, rows);
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cur = computeSpring();
        const ref = latest || {
          mode: state.mode,
          modeName: state.mode === "single" ? "Single" : state.mode === "series" ? "Series" : "Parallel",
          d: state.d,
          D: state.D,
          n: state.n,
          W_N: cur.W_N,
          delta: cur.delta,
          kSingle: cur.kSingle,
          kEq: cur.kEq,
          kMeas: cur.kMeas,
          C: cur.C,
          Kw: cur.Kw,
          tauMax: cur.tauMax,
          G: cur.m.G
        };
        const hasLoad = ref.W_N > 0 && ref.delta > 0;
        const wPerSpring = ref.mode === "parallel" ? ref.W_N / 2 : ref.W_N;
        const deltaSingle = ref.mode === "series" ? ref.delta / 2 : ref.delta;

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ["Wire dia d, Coil dia D, Coils n", "Applied Load W = m·g (N)", "Spring Extension δ (mm)"],
          calculated: ["Spring Stiffness k = W/δ", "Wahl Factor Kw & Shear Stress τmax", "Modulus of Rigidity G"],
          steps: [
            "Measure wire diameter d, coil diameter D, and count active coils n.",
            "Add slotted weights step-by-step (e.g. 1 kg, 2 kg, 4 kg) and read extension δ on the vertical scale.",
            "Switch to Series and Parallel modes to verify k_series = k/2 and k_parallel = 2k."
          ],
          calcSteps: [
            {
              title: "Step 1: Experimental Stiffness (k_eq & single-spring k)",
              formula: ref.mode === "single"
                ? "k = W / δ"
                : ref.mode === "series"
                ? "k_eq = W / δ  (2 Series springs: k = 2·k_eq)"
                : "k_eq = W / δ  (2 Parallel springs: k = k_eq / 2)",
              subst: hasLoad
                ? `k_eq = ${ref.W_N.toFixed(2)} N / ${ref.delta.toFixed(1)} mm = ${(ref.W_N / ref.delta).toFixed(2)} N/mm | k_single = ${ref.mode === "single" ? "k_eq" : ref.mode === "series" ? "2 × k_eq" : "k_eq / 2"} = ${(ref.mode === "series" ? (2 * ref.W_N) / ref.delta : ref.mode === "parallel" ? ref.W_N / ref.delta / 2 : ref.W_N / ref.delta).toFixed(2)} N/mm`
                : "Apply hanging mass m > 0 kg to measure deflection δ and stiffness k = W / δ."
            },
            {
              title: "Step 2: Modulus of Rigidity (per Single Spring Coil)",
              formula: "G = (8 × W_spring × D³ × n) / (d⁴ × δ_spring)",
              subst: hasLoad
                ? `G = (8 × ${wPerSpring.toFixed(2)} × ${ref.D}³ × ${ref.n}) / (${ref.d.toFixed(1)}⁴ × ${deltaSingle.toFixed(2)}) = ${((8 * wPerSpring * Math.pow(ref.D, 3) * ref.n) / (Math.pow(ref.d, 4) * deltaSingle) / 1000).toFixed(1)} GPa`
                : `Single-spring theoretical k = G·d⁴ / (8·D³·n) = ${ref.kSingle.toFixed(2)} N/mm`
            },
            {
              title: "Step 3: Max Shear Stress with Wahl Factor",
              formula: ref.mode === "parallel"
                ? "Kw = (4C−1)/(4C−4) + 0.615/C ,  τmax = Kw·(8·(W/2)·D)/(π d³)"
                : "Kw = (4C−1)/(4C−4) + 0.615/C ,  τmax = Kw·(8·W·D)/(π d³)",
              subst: `C = ${ref.C.toFixed(2)} ,  Kw = ${ref.Kw.toFixed(2)} ,  W_spring = ${wPerSpring.toFixed(1)} N ⇒ τmax = ${ref.tauMax.toFixed(1)} MPa`
            }
          ],
          viva: {
            question: "If you cut a helical spring of stiffness k in half (so active coils n becomes n/2), what is the stiffness of each half?",
            options: [
              "2k (twice as stiff!)",
              "k / 2 (half as stiff)",
              "Unchanged (still k)"
            ],
            correctIndex: 0,
            explanation: "Since k = G d⁴ / (8 D³ n), halving the number of coils n doubles the stiffness k!",
            hint: "Check where n appears in the stiffness formula."
          }
        });
      }

      container.querySelector("#tabSpSingle").addEventListener("click", () => { state.mode = "single"; updateUI(); });
      container.querySelector("#tabSpSeries").addEventListener("click", () => { state.mode = "series"; updateUI(); });
      container.querySelector("#tabSpParallel").addEventListener("click", () => { state.mode = "parallel"; updateUI(); });
      container.querySelector("#selSpMat").addEventListener("change", (e) => { state.material = e.target.value; updateUI(); });
      container.querySelector("#rngSpd").addEventListener("input", (e) => { state.d = Number(e.target.value); updateUI(); });
      container.querySelector("#rngSpD").addEventListener("input", (e) => { state.D = Number(e.target.value); updateUI(); });
      container.querySelector("#rngSpn").addEventListener("input", (e) => { state.n = Number(e.target.value); updateUI(); });
      container.querySelector("#rngSpMass").addEventListener("input", (e) => { state.massKg = Number(e.target.value); updateUI(); });

      container.querySelector("#btnRecordSpring").addEventListener("click", () => {
        if (state.massKg <= 0) return;
        const cur = computeSpring();
        state.records.push({
          mode: state.mode,
          modeName: state.mode === "single" ? "Single" : state.mode === "series" ? "Series" : "Parallel",
          matName: cur.m.name,
          d: state.d,
          D: state.D,
          n: state.n,
          W_N: cur.W_N,
          delta: cur.delta,
          kSingle: cur.kSingle,
          kEq: cur.kEq,
          kMeas: cur.kMeas,
          C: cur.C,
          Kw: cur.Kw,
          tauMax: cur.tauMax,
          G: cur.m.G
        });
        updateUI();
      });

      container.querySelector("#btnExportSpring").addEventListener("click", () => {
        U.exportCSV(
          "som_exp9_helical_spring.csv",
          ["Trial", "Mode", "Material", "d_mm", "D_mm", "Coils_n", "Load_N", "Deflection_mm", "Stiffness_N_mm", "TauMax_MPa"],
          state.records.map((r, i) => [i + 1, r.modeName, r.matName, r.d, r.D, r.n, r.W_N.toFixed(2), r.delta.toFixed(1), (r.kMeas !== undefined && Number.isFinite(r.kMeas) ? r.kMeas : r.kEq).toFixed(2), r.tauMax.toFixed(1)])
        );
      });

      container.querySelector("#btnClearSpring").addEventListener("click", () => {
        state.records = [];
        updateUI();
      });

      updateUI();

      return {
        cleanup() {
          if (rafId) cancelAnimationFrame(rafId);
        },
        reset() {
          if (rafId) cancelAnimationFrame(rafId);
          rafId = null;
          state = defaultState();
          container.querySelector("#selSpMat").value = state.material;
          container.querySelector("#rngSpd").value = state.d;
          container.querySelector("#rngSpD").value = state.D;
          container.querySelector("#rngSpn").value = state.n;
          container.querySelector("#rngSpMass").value = state.massKg;
          updateUI();
        }
      };
    }
  });
})();
