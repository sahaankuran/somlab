(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  Lab.registerExperiment({
    id: "bending-stress",
    order: 7,
    shortTitle: "Bending Stress & Neutral Axis",
    title: "Bending Stress Distribution & Neutral Axis (4-Point Pure Bending)",
    category: "Structural Mechanics",
    summary:
      "Apply pure bending (zero shear) via a 4-point bending rig. Measure longitudinal strains at multiple depths across Rectangle, I-Beam, and Asymmetric T-Sections to locate the Neutral Axis.",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To verify Euler–Bernoulli Flexure Formula (<em>M/I = σ/y = E/R</em>), plot the linear strain/stress profile through beam depth, and locate the Neutral Axis (NA) for symmetric and asymmetric sections.</p>
      <h4>Flexure Equation</h4>
      <div class="formula-box">M / I = σ / y = E / R &nbsp;&nbsp;⇒&nbsp;&nbsp; σ(y) = − (M × y) / I</div>
      <div class="formula-box">4-Point Pure Bending Moment (center span): M = (W / 2) × a</div>
      <p>Where <em>y</em> is distance from the centroidal <strong>Neutral Axis</strong> (where σ = 0, ε = 0). On a T-section, the Neutral Axis shifts toward the wider flange, making top compressive stress and bottom tensile stress unequal!</p>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 800: 2007</strong> (reviewed 2022; revision in progress) — General Construction in Steel (plastic/elastic section properties &amp; flexural bending).</li>
        <li><strong>IS 516 (Part 1/Sec 1): 2021</strong> — Concrete flexural strength test; uses the same two-point (third-point) loading arrangement that produces a constant-moment zone. Cited for the loading principle only — it is a concrete test, not a steel standard.</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Select cross-section (Rectangle, I-Section, or Asymmetric T-Section).</li>
        <li>Apply load <em>W</em> and read the 5 embedded strain gauges from top fiber to bottom fiber.</li>
        <li>Inspect the linear strain &amp; stress profiles and verify where strain crosses zero (Neutral Axis).</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        section: "tsection", // rect | ibeam | tsection
        W: 8.0, // total load kN (W/2 at each roller)
        L: 1200, // mm
        a: 350, // shear span mm
        E: 200000, // MPa (Steel)
        h: 120, // total depth mm
        bFlange: 90, // mm
        tWeb: 14, // mm
        records: Lab.loadRecords("bending-stress")
      });

      let state = defaultState();

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>4-Point Pure Bending Rig &amp; Cross-Section Stress Profile</h3>
              <span class="exp-badge">Pure Bending Zone (V = 0)</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="bendCanvas" width="760" height="460"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="seg-tabs">
                <button class="seg-tab" id="tabRect">Rectangle</button>
                <button class="seg-tab" id="tabIBeam">Symmetric I-Beam</button>
                <button class="seg-tab active" id="tabTSec">Asymmetric T-Section</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordBend">＋ Record Strain Profile</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Load &amp; Section Parameters</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group" style="border-left:4px solid #0284c7;">
                <div class="control-group-title">4-Point Bending Load (Span L = 1200 mm, a = 350 mm)</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Total Applied Load (W)</span><span class="slider-val" id="valBendW">8.0 kN</span></div>
                  <input type="range" id="rngBendW" min="1" max="20" step="0.5" value="8" />
                </div>
              </div>

              <div class="control-group">
                <div class="control-group-title">Cross-Section Dimensions (Steel, E = 200 GPa)</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Total Depth (h)</span><span class="slider-val" id="valBendH">120 mm</span></div>
                  <input type="range" id="rngBendH" min="80" max="160" step="10" value="120" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Width / Flange Width (bf)</span><span class="slider-val" id="valBendB">90 mm</span></div>
                  <input type="range" id="rngBendB" min="40" max="130" step="10" value="90" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Pure Bending Moment (M)</span><span class="readout-value" id="outBendM">1.40 kN·m</span></div>
                <div class="readout-card"><span class="readout-label">Neutral Axis (ȳ from bot)</span><span class="readout-value calc-answer" id="outBendNA">78.4 mm</span></div>
                <div class="readout-card alert"><span class="readout-label">Top Compression (σc)</span><span class="readout-value calc-answer" id="outBendSc">-24.5 MPa</span></div>
                <div class="readout-card ok"><span class="readout-label">Bottom Tension (σt)</span><span class="readout-value calc-answer" id="outBendSt">+46.2 MPa</span></div>
                <div class="readout-card"><span class="readout-label">Top Strain (ε_top)</span><span class="readout-value" id="outBendEc">-122 µε</span></div>
                <div class="readout-card"><span class="readout-label">Bottom Strain (ε_bot)</span><span class="readout-value" id="outBendEt">+231 µε</span></div>
              </div>

              <div class="concept-box" id="bendConcept">
                <strong>Pure Bending Concept:</strong> Between the two inner load rollers, Shear Force <em>V = 0</em> and Bending Moment <em>M = (W/2)a</em> is constant! Plane sections remain plane, so strain <em>ε(y)</em> varies linearly across the depth.
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportBend">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearBend">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="bendTableWrap"></div>
          </div>
          <div id="bendGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#bendCanvas");
      const ctx = U.setupCanvas(canvas, 760, 460);
      const tableWrap = container.querySelector("#bendTableWrap");
      const guideWrap = container.querySelector("#bendGuideWrap");

      function computeSection() {
        const h = state.h;
        const bf = state.bFlange;
        const tf = 16;
        const tw = state.tWeb;
        let yBar = h / 2;
        let I = 0;

        if (state.section === "rect") {
          yBar = h / 2;
          I = (bf * Math.pow(h, 3)) / 12;
        } else if (state.section === "ibeam") {
          const hw = h - 2 * tf;
          yBar = h / 2;
          I = (bf * Math.pow(h, 3) - (bf - tw) * Math.pow(hw, 3)) / 12;
        } else {
          // T-section: top flange (bf x tf), bottom stem (tw x hw)
          const hw = h - tf;
          const A1 = bf * tf;
          const y1 = hw + tf / 2;
          const A2 = tw * hw;
          const y2 = hw / 2;
          yBar = (A1 * y1 + A2 * y2) / (A1 + A2);
          const I1 = (bf * Math.pow(tf, 3)) / 12 + A1 * Math.pow(y1 - yBar, 2);
          const I2 = (tw * Math.pow(hw, 3)) / 12 + A2 * Math.pow(y2 - yBar, 2);
          I = I1 + I2;
        }

        const M_kNm = (state.W / 2) * (state.a / 1000);
        const M_Nmm = M_kNm * 1e6;
        const cTop = h - yBar;
        const cBot = yBar;
        const sigmaTop = -(M_Nmm * cTop) / I; // compression (-)
        const sigmaBot = (M_Nmm * cBot) / I; // tension (+)
        const epsTopMicro = (sigmaTop / state.E) * 1e6;
        const epsBotMicro = (sigmaBot / state.E) * 1e6;
        // Five strain gauges at 0, h/4, h/2, 3h/4, h from the bottom. The real beam has this student's E;
        // each gauge reads to 1 µε with ±2% scatter (gauge factor / alignment).
        const Ereal = Lab.vary("bend.E", state.E, 0.03);
        const gaugeY = [0, h * 0.25, h * 0.5, h * 0.75, h];
        const gauges = gaugeY.map((yy, k) => {
          const eTrue = (-(M_Nmm * (yy - yBar)) / (I * Ereal)) * 1e6;
          return Math.round(Lab.scatter(`bend.g${k}|${state.section}|${h}|${bf}|${tw}|${state.W}|${state.a}`, eTrue, 0.02));
        });
        return { h, bf, tf, tw, yBar, I, M_kNm, M_Nmm, cTop, cBot, sigmaTop, sigmaBot, epsTopMicro, epsBotMicro, gaugeY, gauges };
      }

      function draw() {
        const W = 760, H = 460;
        U.clearCanvas(ctx, W, H);
        const cur = computeSection();

        // Top: 4-Point Bending Rig (y: 20..195)
        ctx.save();
        const x0 = 65, x1 = 445, spanPx = x1 - x0;
        const aPx = (state.a / state.L) * spanPx;
        const beamY = 115;

        U.drawPinSupport(ctx, x0, beamY + 10, "A");
        U.drawRollerSupport(ctx, x1, beamY + 10, "B");

        // Slightly curved sagging beam
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(x0, beamY);
        ctx.quadraticCurveTo((x0 + x1) / 2, beamY + Math.min(18, state.W * 0.9), x1, beamY);
        ctx.stroke();

        // Pure bending zone highlight
        ctx.fillStyle = "rgba(79, 70, 229, 0.12)";
        ctx.fillRect(x0 + aPx, 65, spanPx - 2 * aPx, 95);
        U.drawBadge(ctx, "PURE BENDING (V=0)", (x0 + x1) / 2, 150, "#4f46e5", "#fff");

        // Twin W/2 point loads
        U.drawArrow(ctx, x0 + aPx, 48, x0 + aPx, beamY - 12, "#e11d48", 3, 8);
        U.drawArrow(ctx, x1 - aPx, 48, x1 - aPx, beamY - 12, "#e11d48", 3, 8);
        U.drawBadge(ctx, `W/2 = ${(state.W / 2).toFixed(1)} kN`, x0 + aPx, 36, "#e11d48", "#fff");
        U.drawBadge(ctx, `W/2 = ${(state.W / 2).toFixed(1)} kN`, x1 - aPx, 36, "#e11d48", "#fff");

        // Mini BMD below rig (y: 215..435, x: 30..460)
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(24, 210, 445, 228, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 11.5px 'Segoe UI', sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Bending Moment Diagram (Trapezoidal Constant-M Zone)", 38, 232);

        const bmdBase = 378, bmdTop = 272;
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(55, bmdBase);
        ctx.lineTo(435, bmdBase);
        ctx.stroke();

        const bx1 = 55 + (state.a / state.L) * 380;
        const bx2 = 435 - (state.a / state.L) * 380;
        ctx.fillStyle = "rgba(2, 132, 199, 0.2)";
        ctx.strokeStyle = "#0284c7";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(55, bmdBase);
        ctx.lineTo(bx1, bmdTop);
        ctx.lineTo(bx2, bmdTop);
        ctx.lineTo(435, bmdBase);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        U.drawBadge(ctx, `M_const = ${cur.M_kNm.toFixed(2)} kN·m`, 245, bmdTop - 16, "#0284c7", "#fff");

        // 5-Depth Strain Gauge readout strip inside BMD box (0, h/4, h/2, 3h/4, h from bottom)
        const [sg0, sg1, sg2, sg3, sg4] = cur.gauges;
        const fmtSg = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(0)}`;
        ctx.fillStyle = "#334155";
        ctx.font = "600 9.5px 'Cascadia Code', monospace";
        ctx.fillText(
          `5 Gauges (Top→Bot): ${fmtSg(sg4)} | ${fmtSg(sg3)} | ${fmtSg(sg2)} | ${fmtSg(sg1)} | ${fmtSg(sg0)} µε`,
          34,
          418
        );

        // Right Panel: Cross-section + Linear Stress/Strain Diagram (x: 485..742, y: 20..438)
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(485, 20, 255, 418, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Cross-Section & Bending Stress σ(y)", 612, 42);

        const secCx = 548;
        const secTop = 85;
        const secH = 215;
        // Single isotropic scale so cross-section proportions remain true and stay within [495..600]
        const scale = Math.min(secH / cur.h, 96 / cur.bf);
        const drawnH = cur.h * scale;
        const secBot = secTop + drawnH;
        const naY = secBot - cur.yBar * scale;

        // Draw cross-section
        ctx.fillStyle = "#94a3b8";
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 1.6;
        if (state.section === "rect") {
          const w = cur.bf * scale;
          ctx.fillRect(secCx - w / 2, secTop, w, drawnH);
          ctx.strokeRect(secCx - w / 2, secTop, w, drawnH);
        } else if (state.section === "ibeam") {
          const wf = cur.bf * scale;
          const ww = cur.tw * scale;
          const tfp = cur.tf * scale;
          ctx.fillRect(secCx - wf / 2, secTop, wf, tfp);
          ctx.strokeRect(secCx - wf / 2, secTop, wf, tfp);
          ctx.fillRect(secCx - ww / 2, secTop + tfp, ww, drawnH - 2 * tfp);
          ctx.strokeRect(secCx - ww / 2, secTop + tfp, ww, drawnH - 2 * tfp);
          ctx.fillRect(secCx - wf / 2, secBot - tfp, wf, tfp);
          ctx.strokeRect(secCx - wf / 2, secBot - tfp, wf, tfp);
        } else {
          const wf = cur.bf * scale;
          const ww = cur.tw * scale;
          const tfp = cur.tf * scale;
          ctx.fillRect(secCx - wf / 2, secTop, wf, tfp);
          ctx.strokeRect(secCx - wf / 2, secTop, wf, tfp);
          ctx.fillRect(secCx - ww / 2, secTop + tfp, ww, drawnH - tfp);
          ctx.strokeRect(secCx - ww / 2, secTop + tfp, ww, drawnH - tfp);
        }

        // Neutral Axis line across both cross-section and stress profile
        ctx.strokeStyle = "#0f172a";
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(498, naY);
        ctx.lineTo(726, naY);
        ctx.stroke();
        ctx.setLineDash([]);
        U.drawBadge(ctx, "N.A. (σ=0)", 548, naY, "#0f172a", "#fff");

        // Linear Stress Profile at profX = 655
        const profX = 655;
        const maxMag = Math.max(Math.abs(cur.sigmaTop), Math.abs(cur.sigmaBot), 1);
        const topDx = -(Math.abs(cur.sigmaTop) / maxMag) * 52; // compression left
        const botDx = (Math.abs(cur.sigmaBot) / maxMag) * 52; // tension right

        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(profX, secTop);
        ctx.lineTo(profX, secBot);
        ctx.stroke();

        // Compression triangle (red)
        ctx.fillStyle = "rgba(225, 29, 72, 0.25)";
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(profX, naY);
        ctx.lineTo(profX, secTop);
        ctx.lineTo(profX + topDx, secTop);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Tension triangle (emerald)
        ctx.fillStyle = "rgba(5, 150, 105, 0.25)";
        ctx.strokeStyle = "#059669";
        ctx.beginPath();
        ctx.moveTo(profX, naY);
        ctx.lineTo(profX, secBot);
        ctx.lineTo(profX + botDx, secBot);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#e11d48";
        ctx.font = "700 10.5px 'Cascadia Code', monospace";
        ctx.textAlign = "center";
        ctx.fillText(`σc = ${cur.sigmaTop.toFixed(1)} MPa`, profX, secTop - 12);

        ctx.fillStyle = "#059669";
        ctx.fillText(`σt = +${cur.sigmaBot.toFixed(1)} MPa`, profX, secBot + 16);

        ctx.fillStyle = "#475569";
        ctx.font = "600 10.5px 'Segoe UI', sans-serif";
        ctx.fillText(`ȳ = ${cur.yBar.toFixed(1)} mm from bottom`, 612, 366);
        ctx.fillText(`I_NA = ${(cur.I / 1e4).toFixed(2)} × 10⁴ mm⁴`, 612, 386);
        ctx.restore();
      }

      function updateUI() {
        Lab.saveRecords("bending-stress", state.records);
        const cur = computeSection();
        container.querySelector("#tabRect").classList.toggle("active", state.section === "rect");
        container.querySelector("#tabIBeam").classList.toggle("active", state.section === "ibeam");
        container.querySelector("#tabTSec").classList.toggle("active", state.section === "tsection");

        container.querySelector("#valBendW").textContent = `${state.W.toFixed(1)} kN`;
        container.querySelector("#valBendH").textContent = `${state.h} mm`;
        container.querySelector("#valBendB").textContent = `${state.bFlange} mm`;

        container.querySelector("#outBendM").textContent = `${cur.M_kNm.toFixed(2)} kN·m`;
        container.querySelector("#outBendNA").textContent = `${cur.yBar.toFixed(1)} mm`;
        container.querySelector("#outBendSc").textContent = `${cur.sigmaTop.toFixed(1)} MPa`;
        container.querySelector("#outBendSt").textContent = `+${cur.sigmaBot.toFixed(1)} MPa`;
        container.querySelector("#outBendEc").textContent = `${cur.epsTopMicro.toFixed(0)} µε`;
        container.querySelector("#outBendEt").textContent = `+${cur.epsBotMicro.toFixed(0)} µε`;

        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Section", "W (kN)", "M (kN·m)", "ȳ (mm)", "I (×10⁴ mm⁴)", "σ_top (MPa)", "σ_bot (MPa)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.secName,
          r.W.toFixed(1),
          r.M_kNm.toFixed(2),
          r.yBar.toFixed(1),
          (r.I / 1e4).toFixed(2),
          r.sigmaTop.toFixed(1),
          `+${r.sigmaBot.toFixed(1)}`
        ]);
        U.renderObservationTable(tableWrap, cols, rows);
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cur = computeSection();
        const ref = latest || {
          section: state.section,
          secName: state.section === "rect" ? "Rectangle" : state.section === "ibeam" ? "I-Beam" : "T-Section",
          W: state.W,
          a: state.a,
          h: cur.h,
          bf: cur.bf,
          tf: cur.tf,
          tw: cur.tw,
          M_kNm: cur.M_kNm,
          M_Nmm: cur.M_Nmm,
          yBar: cur.yBar,
          cTop: cur.cTop,
          cBot: cur.cBot,
          I: cur.I,
          sigmaTop: cur.sigmaTop,
          sigmaBot: cur.sigmaBot,
          gaugeY: cur.gaugeY,
          gauges: cur.gauges
        };

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ["Load W (kN) & shear span a (350 mm)", "Dimensions (h, bf, tf=16 mm, tw=14 mm)", "5-depth longitudinal strains (µε)"],
          calculated: ["Pure Bending Moment M", "Centroid / Neutral Axis ȳ", "Second Moment I_NA", "Extreme fiber stresses σc, σt"],
          steps: [
            "Compare a symmetric section (I-Beam) with an asymmetric T-section (flange tf = 16 mm, web tw = 14 mm).",
            "Observe how the Neutral Axis shifts toward the heavier top flange on the T-section.",
            "Check that strain crosses zero linearly right at ȳ, confirming plane sections remain plane."
          ],
          calcSteps: [
            {
              title: "Step 1: Pure Bending Moment",
              formula: "M = (W / 2) × a",
              subst: `M = (${(ref.W / 2).toFixed(1)} kN) × ${(ref.a / 1000).toFixed(2)} m = ${ref.M_kNm.toFixed(2)} kN·m`
            },
            {
              title: "Step 2: Neutral Axis & Second Moment of Area",
              formula: ref.section === "rect" ? "ȳ = h/2 ,  I_NA = (bf·h³)/12" : "ȳ = Σ(Ai·yi)/ΣAi ,  I_NA = Σ(Ici + Ai·di²)",
              subst: ref.section === "rect"
                ? `ȳ = ${ref.h}/2 = ${ref.yBar.toFixed(1)} mm ,  I_NA = (${ref.bf}×${ref.h}³)/12 = ${(ref.I / 1e4).toFixed(2)} × 10⁴ mm⁴`
                : `bf=${ref.bf}, h=${ref.h}, tf=${ref.tf}, tw=${ref.tw} mm ⇒ ȳ = ${ref.yBar.toFixed(1)} mm ,  I_NA = ${(ref.I / 1e4).toFixed(2)} × 10⁴ mm⁴`
            },
            {
              title: "Step 3: Extreme Fiber Bending Stresses",
              formula: "σ_top = −M·c_top / I ,  σ_bot = +M·c_bot / I",
              subst: `σ_top = −(${ref.M_kNm.toFixed(2)}×10⁶ × ${ref.cTop.toFixed(1)}) / ${Math.round(ref.I)} = ${ref.sigmaTop.toFixed(1)} MPa | σ_bot = +(${ref.M_kNm.toFixed(2)}×10⁶ × ${ref.cBot.toFixed(1)}) / ${Math.round(ref.I)} = ${ref.sigmaBot.toFixed(1)} MPa`
            },
            {
              title: "Step 4: Experimental Neutral Axis & E from the 5 Strain Gauges",
              formula: "Fit ε = α + β·y (least squares, y from bottom) ⇒ ȳ_exp = −α/β (where ε = 0) ;  E_exp = −M / (I·β)",
              subst: (() => {
                if (!ref.gauges || ref.M_Nmm <= 0) return "Apply load W > 0 to read the strain gauges.";
                const ys = ref.gaugeY, es = ref.gauges.map((e) => e * 1e-6);
                const n = ys.length;
                const my = ys.reduce((a, b) => a + b, 0) / n;
                const me = es.reduce((a, b) => a + b, 0) / n;
                let sxy = 0, sxx = 0;
                for (let k = 0; k < n; k++) { sxy += (ys[k] - my) * (es[k] - me); sxx += (ys[k] - my) ** 2; }
                const beta = sxy / sxx;
                const alpha = me - beta * my;
                const yExp = -alpha / beta;
                const Eexp = -ref.M_Nmm / (ref.I * beta);
                return `Gauges bottom→top (µε): ${ref.gauges.join(", ")} at heights ${ys.map((v) => v.toFixed(0)).join(", ")} mm | ȳ_exp = ${yExp.toFixed(1)} mm (compare with Step 2) | E_exp = ${(Eexp / 1000).toFixed(1)} GPa`;
              })()
            }
          ],
          viva: {
            question: "Why is an asymmetric T-section made of cast iron (weak in tension) oriented with the flange at the BOTTOM under downward sagging loads?",
            options: [
              "To bring the Neutral Axis closer to the tension face and reduce tensile stress",
              "To increase shear force at midspan",
              "To eliminate the Neutral Axis completely"
            ],
            correctIndex: 0,
            explanation: "Placing the wide flange on the tension side lowers c_bot, reducing tensile bending stress σ_t = M·c_bot/I where brittle cast iron is weakest.",
            hint: "Remember σ = My/I: larger distance y from the Neutral Axis means higher stress."
          }
        });
      }

      container.querySelector("#tabRect").addEventListener("click", () => { state.section = "rect"; updateUI(); });
      container.querySelector("#tabIBeam").addEventListener("click", () => { state.section = "ibeam"; updateUI(); });
      container.querySelector("#tabTSec").addEventListener("click", () => { state.section = "tsection"; updateUI(); });
      container.querySelector("#rngBendW").addEventListener("input", (e) => { state.W = Number(e.target.value); updateUI(); });
      container.querySelector("#rngBendH").addEventListener("input", (e) => { state.h = Number(e.target.value); updateUI(); });
      container.querySelector("#rngBendB").addEventListener("input", (e) => { state.bFlange = Number(e.target.value); updateUI(); });

      container.querySelector("#btnRecordBend").addEventListener("click", () => {
        const cur = computeSection();
        state.records.push({
          section: state.section,
          secName: state.section === "rect" ? "Rectangle" : state.section === "ibeam" ? "I-Beam" : "T-Section",
          W: state.W,
          a: state.a,
          h: cur.h,
          bf: cur.bf,
          tf: cur.tf,
          tw: cur.tw,
          M_kNm: cur.M_kNm,
          M_Nmm: cur.M_Nmm,
          yBar: cur.yBar,
          cTop: cur.cTop,
          cBot: cur.cBot,
          I: cur.I,
          sigmaTop: cur.sigmaTop,
          sigmaBot: cur.sigmaBot,
          gaugeY: cur.gaugeY,
          gauges: cur.gauges
        });
        updateUI();
      });

      container.querySelector("#btnExportBend").addEventListener("click", () => {
        U.exportCSV(
          "som_exp7_bending_stress.csv",
          ["Trial", "Section", "W_kN", "M_kNm", "yBar_mm", "I_e4_mm4", "SigmaTop_MPa", "SigmaBot_MPa"],
          state.records.map((r, i) => [i + 1, r.secName, r.W.toFixed(1), r.M_kNm.toFixed(2), r.yBar.toFixed(1), (r.I / 1e4).toFixed(2), r.sigmaTop.toFixed(1), r.sigmaBot.toFixed(1)])
        );
      });

      container.querySelector("#btnClearBend").addEventListener("click", () => {
        state.records = [];
        updateUI();
      });

      updateUI();

      return {
        reset() {
          state = defaultState();
          container.querySelector("#rngBendW").value = state.W;
          container.querySelector("#rngBendH").value = state.h;
          container.querySelector("#rngBendB").value = state.bFlange;
          updateUI();
        }
      };
    }
  });
})();
