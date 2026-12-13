(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const BEAM_MATS = {
    steel: { name: "Mild Steel", E: 205000, color: "#0284c7" },
    aluminum: { name: "Aluminum", E: 69000, color: "#059669" },
    brass: { name: "Brass", E: 100000, color: "#d97706" },
    timber: { name: "Teak Timber", E: 12000, color: "#92400e" }
  };

  Lab.registerExperiment({
    id: "beam-deflection",
    order: 6,
    shortTitle: "Beam Deflection & Maxwell",
    title: "Deflection of Beams & Maxwell's Reciprocal Theorem",
    category: "Structural Mechanics",
    summary:
      "Measure beam deflection with a movable 0.01 mm dial gauge under a movable point load. Compare flat vs edgewise stiffness (I = bd³/12) and verify Maxwell's Reciprocal Theorem (δAB = δBA).",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To determine the flexural modulus (<em>E</em>) of a beam from deflection measurements and verify Maxwell's Reciprocal Deflection Theorem.</p>
      <h4>Theory</h4>
      <div class="formula-box">Rectangular Second Moment of Area: I = (b × d³) / 12</div>
      <div class="formula-box">Simply Supported (central load W): δmax = (W × L³) / (48 × E × I)</div>
      <div class="formula-box">Cantilever (end load W): δmax = (W × L³) / (3 × E × I)</div>
      <div class="formula-box">Maxwell's Reciprocal Theorem: δ(at B due to W at A) = δ(at A due to W at B)</div>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 800: 2007</strong> (reviewed 2022; revision in progress) — General Construction in Steel (serviceability deflection limits &amp; elastic modulus <em>E</em>).</li>
        <li><strong>IS 456: 2000</strong> — Plain and Reinforced Concrete (deflection criteria for flexural members).</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Select Simply Supported or Cantilever beam, material, and orientation (Flat vs Edgewise).</li>
        <li>Set load <em>W</em> at position <em>a</em> and place the Dial Gauge at position <em>x</em>. Record δ<sub>AB</sub>.</li>
        <li>Click <strong>⇄ Swap Load &amp; Dial Gauge (Maxwell Test)</strong> to move W to x and the gauge to a—verify δ<sub>BA</sub> = δ<sub>AB</sub>!</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        support: "simply", // simply | cantilever
        material: "steel",
        orientation: "flat", // flat (b=25,d=6) | edge (b=6,d=25)
        L: 800, // mm
        W: 50, // N
        a: 400, // load pos mm
        x: 400, // gauge pos mm
        records: Lab.loadRecords("beam-deflection")
      });

      let state = defaultState();

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>Flexural Beam Rig &amp; 0.01 mm Dial Indicator Gauge</h3>
              <span class="exp-badge" id="beamDefBadge">Simply Supported</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="beamDefCanvas" width="760" height="450"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-indigo" id="btnSwapMaxwell">⇄ Swap Load &amp; Gauge (Maxwell Test)</button>
                <button class="btn btn-sm btn-secondary" id="btnCenterBeam">◎ Center Load &amp; Gauge</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordBeamDef">＋ Record Reading</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Beam Setup &amp; Dial Readout</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Beam Type &amp; Cross-Section (25 mm × 6 mm bar)</div>
                <div class="seg-tabs" style="margin-bottom:8px;">
                  <button class="seg-tab active" id="tabSimply">Simply Supported</button>
                  <button class="seg-tab" id="tabCantilever">Cantilever</button>
                </div>
                <div class="seg-tabs" style="margin-bottom:10px;">
                  <button class="seg-tab active" id="tabFlat">Flat (b=25, d=6 mm)</button>
                  <button class="seg-tab" id="tabEdge">Edgewise (b=6, d=25 mm)</button>
                </div>
                <div class="field-grid-2">
                  <div>
                    <label class="field-label" for="selBeamMat">Material</label>
                    <select id="selBeamMat">
                      <option value="steel">Mild Steel (205 GPa)</option>
                      <option value="aluminum">Aluminum (69 GPa)</option>
                      <option value="brass">Brass (100 GPa)</option>
                      <option value="timber">Teak Timber (12 GPa)</option>
                    </select>
                  </div>
                  <div>
                    <label class="field-label">Span L (mm)</label>
                    <input type="number" id="numBeamL" min="400" max="1000" step="50" value="800" />
                  </div>
                </div>
              </div>

              <div class="control-group" style="border-left:4px solid #0284c7;">
                <div class="control-group-title">Load &amp; Dial Gauge Positions</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Point Load (W)</span><span class="slider-val" id="valBW">50 N</span></div>
                  <input type="range" id="rngBW" min="10" max="200" step="5" value="50" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Load Position (a from left)</span><span class="slider-val" id="valBa">400 mm</span></div>
                  <input type="range" id="rngBa" min="50" max="760" step="10" value="400" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Dial Gauge Position (x)</span><span class="slider-val" id="valBx">400 mm</span></div>
                  <input type="range" id="rngBx" min="50" max="760" step="10" value="400" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Dial Deflection (δ at x)</span><span class="readout-value" id="outDefX">0.000 mm</span></div>
                <div class="readout-card warn"><span class="readout-label">Max Beam Deflection</span><span class="readout-value" id="outDefMax">0.000 mm</span></div>
                <div class="readout-card"><span class="readout-label">Moment of Inertia (I)</span><span class="readout-value calc-answer" id="outBeamI">450.0 mm⁴</span></div>
                <div class="readout-card ok"><span class="readout-label">Flexural Rigidity (EI)</span><span class="readout-value calc-answer" id="outBeamEI">92.3 N·m²</span></div>
              </div>

              <div class="concept-box" id="beamDefConcept">
                <strong>Stiffness Depth Cube Law (<em>I = bd³/12</em>):</strong> Flip from <em>Flat</em> to <em>Edgewise</em>—the exact same bar becomes <strong>17.4× stiffer</strong> because depth <em>d</em> is cubed! Also click <em>Swap Load &amp; Gauge</em> to test Maxwell's Reciprocal Theorem.
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportBeamDef">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearBeamDef">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="beamDefTableWrap"></div>
          </div>
          <div id="beamDefGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#beamDefCanvas");
      const ctx = U.setupCanvas(canvas, 760, 450);
      const tableWrap = container.querySelector("#beamDefTableWrap");
      const guideWrap = container.querySelector("#beamDefGuideWrap");

      function deflectionAt(x, a, L, W, E, I, support) {
        if (support === "simply") {
          const c = L - a; // distance of load from the right support
          const term1 = (W * c * x * (L * L - c * c - x * x)) / (6 * E * I * L);
          const term2 = x > a ? (W * Math.pow(x - a, 3)) / (6 * E * I) : 0;
          return term1 + term2;
        } else {
          if (x <= a) return (W * x * x * (3 * a - x)) / (6 * E * I);
          return (W * a * a * (3 * x - a)) / (6 * E * I);
        }
      }

      function computeBeam() {
        const m = Lab.studentize("beam." + state.material, BEAM_MATS[state.material], { E: 0.03 });
        const b = state.orientation === "flat" ? 25 : 6;
        const d = state.orientation === "flat" ? 6 : 25;
        const I = (b * Math.pow(d, 3)) / 12; // mm^4
        const EI_Nm2 = (BEAM_MATS[state.material].E * I) / 1e6; // N*m^2 (handbook E)
        const a = Math.min(state.a, state.support === "simply" ? state.L - 40 : state.L);
        const x = Math.min(state.x, state.support === "simply" ? state.L - 40 : state.L);
        const deltaTrue = deflectionAt(x, a, state.L, state.W, m.E, I, state.support);
        // Dial gauge reading: least count 0.01 mm, ±0.6% repeatable scatter for this set-up
        const cfgKey = `${state.support}|${state.orientation}|${state.material}|${state.L}|${state.W}|${a}|${x}`;
        const deltaX = Lab.roundTo(Lab.scatter("beam.dial|" + cfgKey, deltaTrue, 0.006), 0.01);
        // Deflection coefficient with E = 1, so that E_exp = coef / δ_measured
        const coef = deflectionAt(x, a, state.L, state.W, 1, I, state.support);
        const E_exp = deltaX > 0 ? coef / deltaX : NaN;
        const Enom = BEAM_MATS[state.material].E; // handbook value used for the theoretical deflection
        const deltaTh = coef / Enom;

        let deltaMax = 0;
        for (let s = 0; s <= 100; s++) {
          const xs = (s / 100) * state.L;
          deltaMax = Math.max(deltaMax, deflectionAt(xs, a, state.L, state.W, m.E, I, state.support));
        }
        return { m, b, d, I, EI_Nm2, a, x, deltaX, deltaTrue, deltaTh, Enom, E_exp, deltaMax };
      }

      function draw() {
        const W = 760, H = 450;
        U.clearCanvas(ctx, W, H);
        const cur = computeBeam();

        const x0 = 75, x1 = 545, spanPx = x1 - x0;
        const beamY = 175;
        const toPx = (mm) => x0 + (mm / state.L) * spanPx;
        // Exaggerate deflection visually smoothly
        const visScale = Math.min(28, 70 / Math.max(1, cur.deltaMax));

        ctx.save();
        // Neutral undeformed reference dashed line
        ctx.strokeStyle = "#94a3b8";
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x0, beamY);
        ctx.lineTo(x1, beamY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Supports
        if (state.support === "simply") {
          U.drawPinSupport(ctx, x0, beamY + 6, "Support A");
          U.drawRollerSupport(ctx, x1, beamY + 6, "Support B");
        } else {
          U.drawFixedWall(ctx, x0, beamY, 96, "left");
        }

        // Deflected Beam Curve
        const thickPx = state.orientation === "flat" ? 9 : 16;
        ctx.strokeStyle = cur.m.color;
        ctx.lineWidth = thickPx;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let i = 0; i <= 100; i++) {
          const xm = (i / 100) * state.L;
          const dy = deflectionAt(xm, cur.a, state.L, state.W, cur.m.E, cur.I, state.support) * visScale;
          const px = toPx(xm);
          const py = beamY + dy;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Load Hanger at a
        const loadPx = toPx(cur.a);
        const loadDy = deflectionAt(cur.a, cur.a, state.L, state.W, cur.m.E, cur.I, state.support) * visScale;
        const loadY = beamY + loadDy;
        U.drawArrow(ctx, loadPx, loadY - 62, loadPx, loadY - thickPx / 2 - 2, "#e11d48", 3, 9);
        U.drawBadge(ctx, `W = ${state.W} N @ a=${cur.a}mm`, loadPx, loadY - 76, "#e11d48", "#fff");

        // Dial Gauge Probe at x
        const gaugePx = toPx(cur.x);
        const gaugeDy = cur.deltaX * visScale;
        const gaugeTipY = beamY + gaugeDy + thickPx / 2 + 2;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(gaugePx, gaugeTipY);
        ctx.lineTo(gaugePx, 295);
        ctx.stroke();

        U.drawDialGauge(ctx, gaugePx, 338, 44, cur.deltaX, 1.0, "mm", "DIAL (1mm/rev)", 2);
        U.drawBadge(ctx, `x = ${cur.x} mm | δ = ${cur.deltaX.toFixed(2)} mm`, gaugePx, 398, "#0f172a", "#fff");

        // Span dimension line
        U.drawDimensionLine(ctx, x0, 62, x1, 62, `Span L = ${state.L} mm`);

        // Cross-section inset card (top-right)
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(575, 16, 165, 92, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 10.5px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Beam Cross-Section", 657, 33);
        const bw = cur.b * 1.8, bd = cur.d * 1.8;
        ctx.fillStyle = cur.m.color;
        ctx.fillRect(657 - bw / 2, 66 - bd / 2, bw, bd);
        ctx.fillStyle = "#475569";
        ctx.font = "600 10px 'Cascadia Code', monospace";
        ctx.fillText(`b=${cur.b} × d=${cur.d} mm`, 657, 99);
        ctx.restore();
      }

      function updateUI() {
        Lab.saveRecords("beam-deflection", state.records);
        const maxPos = state.support === "simply" ? state.L - 40 : state.L;
        state.a = Math.min(state.a, maxPos);
        state.x = Math.min(state.x, maxPos);

        const rngBa = container.querySelector("#rngBa");
        const rngBx = container.querySelector("#rngBx");
        rngBa.max = maxPos;
        rngBx.max = maxPos;
        rngBa.value = state.a;
        rngBx.value = state.x;

        const cur = computeBeam();
        container.querySelector("#tabSimply").classList.toggle("active", state.support === "simply");
        container.querySelector("#tabCantilever").classList.toggle("active", state.support === "cantilever");
        container.querySelector("#tabFlat").classList.toggle("active", state.orientation === "flat");
        container.querySelector("#tabEdge").classList.toggle("active", state.orientation === "edge");
        container.querySelector("#beamDefBadge").textContent =
          state.support === "simply" ? "Simply Supported Beam" : "Cantilever Beam";
        container.querySelector("#btnCenterBeam").textContent =
          state.support === "simply" ? "◎ Center Load & Gauge" : "◎ Tip Load & Gauge";

        container.querySelector("#valBW").textContent = `${state.W} N`;
        container.querySelector("#valBa").textContent = `${cur.a} mm`;
        container.querySelector("#valBx").textContent = `${cur.x} mm`;

        container.querySelector("#outDefX").textContent = `${cur.deltaX.toFixed(2)} mm`;
        container.querySelector("#outDefMax").textContent = `${cur.deltaMax.toFixed(3)} mm`;
        container.querySelector("#outBeamI").textContent = `${cur.I.toFixed(1)} mm⁴`;
        container.querySelector("#outBeamEI").textContent = `${cur.EI_Nm2.toFixed(1)} N·m²`;

        const conceptEl = container.querySelector("#beamDefConcept");
        if (cur.deltaMax > state.L * 0.05) {
          conceptEl.innerHTML = `<strong>Large-Deflection Caution (δ_max = ${cur.deltaMax.toFixed(1)} mm &gt; 5% of L):</strong> Small-deflection Euler–Bernoulli theory assumes small slopes; real steel/timber bars of this thinness would yield or enter nonlinear large bending!`;
        } else {
          conceptEl.innerHTML = `<strong>Stiffness Depth Cube Law (<em>I = bd³/12</em>):</strong> Flip from <em>Flat</em> to <em>Edgewise</em>—the exact same bar becomes <strong>17.4× stiffer</strong> because depth <em>d</em> is cubed! Also click <em>Swap Load &amp; Gauge</em> to test Maxwell's Reciprocal Theorem.`;
        }

        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Support", "Material", "Orient.", "L (mm)", "W (N)", "Load a (mm)", "Gauge x (mm)", "δ at x (mm)", "I (mm⁴)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.supportName,
          r.matName,
          r.orient,
          r.L,
          r.W,
          r.a,
          r.x,
          r.deltaX.toFixed(2),
          r.I.toFixed(0)
        ]);
        U.renderObservationTable(tableWrap, cols, rows, "Record readings before and after clicking '⇄ Swap Load & Gauge' to verify Maxwell's Reciprocal Theorem.");
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cur = computeBeam();
        const ref = latest || {
          support: state.support,
          b: cur.b,
          d: cur.d,
          I: cur.I,
          L: state.L,
          W: state.W,
          a: cur.a,
          x: cur.x,
          deltaX: cur.deltaX,
          deltaTh: cur.deltaTh,
          E_exp: cur.E_exp,
          E: cur.Enom
        };

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ["Span L & dimensions b, d", "Load W & position a", "Dial Gauge position x", "Deflection δ (mm)"],
          calculated: ["Second Moment of Area I", "Theoretical Deflection δ_th", "Experimental E"],
          steps: [
            "Measure cross-section width b and thickness d to compute I = bh³/12.",
            "Place load W at position a (say 240 mm) and dial gauge at x (say 560 mm); record δ_AB.",
            "Click '⇄ Swap Load & Gauge' so W moves to 560 mm and gauge moves to 240 mm; record δ_BA.",
            "Compare δ_AB and δ_BA to confirm Maxwell's Reciprocal Theorem (δ_AB = δ_BA)."
          ],
          calcSteps: [
            {
              title: "Step 1: Second Moment of Area (I)",
              formula: "I = (b × d³) / 12",
              subst: `I = (${ref.b} × ${ref.d}³) / 12 = ${ref.I.toFixed(1)} mm⁴`
            },
            {
              title: "Step 2: Theoretical Deflection at Dial Gauge Position x (nominal E)",
              formula: ref.support === "simply"
                ? (ref.x <= ref.a
                    ? "δ(x) = [W·c·x·(L² − c² − x²)] / (6·E·I·L)   (x ≤ a, c = L − a)"
                    : "δ(x) = [W·c·x·(L² − c² − x²)] / (6·E·I·L) + [W·(x − a)³] / (6·E·I)   (x > a, c = L − a)")
                : (ref.x <= ref.a
                    ? "δ(x) = [W·x²·(3a − x)] / (6·E·I)   (x ≤ a)"
                    : "δ(x) = [W·a²·(3x − a)] / (6·E·I)   (x > a)"),
              subst: `W = ${ref.W} N, L = ${ref.L} mm, a = ${ref.a} mm${ref.support === "simply" ? `, c = ${ref.L - ref.a} mm` : ""}, x = ${ref.x} mm, E = ${(ref.E / 1000).toFixed(0)} GPa ⇒ δ_th = ${ref.deltaTh !== undefined ? ref.deltaTh.toFixed(3) : "—"} mm`
            },
            {
              title: "Step 3: Experimental Young's Modulus (E) from the Dial Reading",
              formula: ref.support === "simply"
                ? (ref.x <= ref.a
                    ? "E = [W·c·x·(L² − c² − x²)] / (6·I·L·δ)"
                    : "E = {[W·c·x·(L² − c² − x²)]/L + W·(x − a)³} / (6·I·δ)")
                : (ref.x <= ref.a
                    ? "E = [W·x²·(3a − x)] / (6·I·δ)"
                    : "E = [W·a²·(3x − a)] / (6·I·δ)"),
              subst: ref.deltaX > 0 && Number.isFinite(ref.E_exp)
                ? `Dial reading δ = ${ref.deltaX.toFixed(2)} mm ⇒ E = ${(ref.E_exp / 1000).toFixed(1)} GPa | % difference from δ_th = ${(((ref.deltaX - ref.deltaTh) / ref.deltaTh) * 100).toFixed(1)} %`
                : "Apply load W > 0"
            },
            {
              title: "Step 4: Maxwell's Reciprocal Theorem Check",
              formula: "δ_AB (load at A, gauge at B) = δ_BA (load at B, gauge at A) within experimental error",
              subst: (() => {
                const n = state.records.length;
                if (n < 2) return "Record one reading, click '⇄ Swap Load & Gauge', then record again.";
                const r1 = state.records[n - 2], r2 = state.records[n - 1];
                const swapped = r1.a === r2.x && r1.x === r2.a && r1.W === r2.W && r1.support === r2.support && r1.orient === r2.orient;
                if (!swapped) return "Last two readings are not a swapped pair (load and gauge positions interchanged at the same W).";
                return `δ_AB = ${r1.deltaX.toFixed(2)} mm , δ_BA = ${r2.deltaX.toFixed(2)} mm ⇒ difference = ${(Math.abs(r1.deltaX - r2.deltaX) / Math.max(r1.deltaX, 1e-9) * 100).toFixed(1)} %`;
              })()
            }
          ],
          viva: {
            question: "If you turn a 25 mm × 6 mm rectangular bar from Flat (d=6) to Edgewise (d=25), what happens to deflection?",
            options: [
              "Deflection drops by a factor of (25/6)² ≈ 17.4×",
              "Deflection stays the same because area is unchanged",
              "Deflection increases by 4×"
            ],
            correctIndex: 0,
            explanation: "While cross-sectional area b×d is unchanged, I = bd³/12 depends on the cube of depth d, making edgewise orientation ~17.4× stiffer!",
            hint: "Compare I_flat = 25×6³/12 with I_edge = 6×25³/12."
          }
        });
      }

      container.querySelector("#tabSimply").addEventListener("click", () => { state.support = "simply"; updateUI(); });
      container.querySelector("#tabCantilever").addEventListener("click", () => { state.support = "cantilever"; updateUI(); });
      container.querySelector("#tabFlat").addEventListener("click", () => { state.orientation = "flat"; updateUI(); });
      container.querySelector("#tabEdge").addEventListener("click", () => { state.orientation = "edge"; updateUI(); });

      container.querySelector("#selBeamMat").addEventListener("change", (e) => { state.material = e.target.value; updateUI(); });
      container.querySelector("#numBeamL").addEventListener("change", (e) => {
        state.L = Math.max(400, Math.min(1000, Number(e.target.value) || 800));
        e.target.value = state.L;
        updateUI();
      });
      container.querySelector("#rngBW").addEventListener("input", (e) => { state.W = Number(e.target.value); updateUI(); });
      container.querySelector("#rngBa").addEventListener("input", (e) => { state.a = Number(e.target.value); updateUI(); });
      container.querySelector("#rngBx").addEventListener("input", (e) => { state.x = Number(e.target.value); updateUI(); });

      container.querySelector("#btnSwapMaxwell").addEventListener("click", () => {
        const tmp = state.a;
        state.a = state.x;
        state.x = tmp;
        updateUI();
      });

      container.querySelector("#btnCenterBeam").addEventListener("click", () => {
        if (state.support === "simply") {
          state.a = state.L / 2;
          state.x = state.L / 2;
        } else {
          state.a = state.L;
          state.x = state.L;
        }
        updateUI();
      });

      container.querySelector("#btnRecordBeamDef").addEventListener("click", () => {
        const cur = computeBeam();
        state.records.push({
          support: state.support,
          supportName: state.support === "simply" ? "Simply Supp." : "Cantilever",
          matName: cur.m.name,
          orient: state.orientation === "flat" ? "Flat" : "Edge",
          b: cur.b,
          d: cur.d,
          L: state.L,
          W: state.W,
          a: cur.a,
          x: cur.x,
          deltaX: cur.deltaX,
          deltaTh: cur.deltaTh,
          E_exp: cur.E_exp,
          I: cur.I,
          E: cur.Enom
        });
        updateUI();
      });

      container.querySelector("#btnExportBeamDef").addEventListener("click", () => {
        U.exportCSV(
          "som_exp6_beam_deflection.csv",
          ["Trial", "Support", "Material", "Orientation", "L_mm", "W_N", "Load_a_mm", "Gauge_x_mm", "Deflection_mm", "I_mm4"],
          state.records.map((r, i) => [i + 1, r.supportName, r.matName, r.orient, r.L, r.W, r.a, r.x, r.deltaX.toFixed(2), r.I.toFixed(0)])
        );
      });

      container.querySelector("#btnClearBeamDef").addEventListener("click", () => {
        state.records = [];
        updateUI();
      });

      updateUI();

      return {
        reset() {
          state = defaultState();
          container.querySelector("#selBeamMat").value = state.material;
          container.querySelector("#numBeamL").value = state.L;
          container.querySelector("#rngBW").value = state.W;
          updateUI();
        }
      };
    }
  });
})();
