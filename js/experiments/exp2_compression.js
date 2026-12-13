(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const COMP_MATS = {
    castIron: {
      name: "Grey Cast Iron",
      mode: "Oblique Shear Fracture (~50–55°)",
      E: 105000, // MPa
      nu: 0.26,
      sigmaMax: 620,
      epsMax: 0.011,
      color: "#d97706",
      fill: "#64748b",
      brittle: true
    },
    brass: {
      name: "Ductile Brass (C360)",
      mode: "Barrelling (Plastic Bulging)",
      E: 100000,
      nu: 0.34,
      sigmaMax: 390,
      epsMax: 0.14,
      color: "#0284c7",
      fill: "#eab308",
      brittle: false
    },
    concrete: {
      name: "M25 Concrete (150 mm cube)",
      mode: "Columnar / Hourglass Crushing",
      E: 25000, // IS 456: Ec = 5000·√fck = 25 GPa for M25
      nu: 0.18,
      sigmaMax: 31.6, // mean cube strength of an M25 mix: fck + 1.65·s = 25 + 1.65×4 (IS 10262 target mean); fck = 25 MPa is the 5 % characteristic value
      epsMax: 0.0035,
      color: "#059669",
      fill: "#94a3b8",
      brittle: true
    }
  };

  function getCompMat(matKey) {
    return Lab.studentize("comp." + matKey, COMP_MATS[matKey], { E: 0.03, nu: 0.05, sigmaMax: 0.05, epsMax: 0.05 });
  }

  function evalComp(matKey, frac) {
    const m = getCompMat(matKey);
    const eps = frac * m.epsMax;
    let sigma = 0;
    if (matKey === "brass") {
      const epsY = 210 / m.E;
      if (eps <= epsY) sigma = eps * m.E;
      else {
        const t = (eps - epsY) / (m.epsMax - epsY);
        sigma = 210 + (m.sigmaMax - 210) * Math.pow(t, 0.45);
      }
    } else {
      // Linear elastic up to 0.45*sigmaMax with exact slope m.E, then smooth parabolic rise to sigmaMax
      const sLin = 0.45 * m.sigmaMax;
      const epsLin = sLin / m.E;
      if (eps <= epsLin) {
        sigma = eps * m.E;
      } else {
        const u = Math.min(1, (eps - epsLin) / (m.epsMax - epsLin));
        sigma = sLin + (m.sigmaMax - sLin) * (2 * u - u * u);
      }
    }
    return { eps, sigma };
  }

  Lab.registerExperiment({
    id: "compression-test",
    order: 2,
    shortTitle: "Compression Test",
    title: "Compression Test on Cast Iron, Brass & Concrete",
    category: "Material Testing",
    summary:
      "Compress cylindrical metal specimens or standard 150 mm M25 concrete cubes between platens. Observe oblique shear failure in Cast Iron, barrelling in Brass, and measure Poisson's Ratio.",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To determine the compressive strength, compressive modulus (<em>E</em>), Poisson's ratio (<em>ν</em>), and failure mode of brittle and ductile materials.</p>
      <h4>Theory</h4>
      <div class="formula-box">Compressive Stress: σc = P / A₀ &nbsp;&nbsp;(Cylinder: A₀ = π d₀²/4 &nbsp;|&nbsp; Cube: A₀ = a²)</div>
      <div class="formula-box">Axial Strain: εa = ΔL / L₀ &nbsp;&nbsp;|&nbsp;&nbsp; Lateral Strain: εl = Δd / d₀ &nbsp;&nbsp;|&nbsp;&nbsp; Poisson's Ratio: ν = εl / εa</div>
      <p><strong>Failure Modes:</strong> Brittle Cast Iron fails along an oblique plane. Maximum shear stress (<em>τmax = σc / 2</em>) acts at 45°, but the measured angle is typically 50–55° because internal friction raises the resistance on the 45° plane (Mohr–Coulomb). Ductile Brass does not shatter; friction at platens causes outward <em>barrelling</em>.</p>
      <p><strong>Concrete note:</strong> Per Indian practice (IS 516 / IS 456), "M25" denotes a characteristic compressive strength of 25 MPa tested on a standard <strong>150 mm × 150 mm × 150 mm cube</strong> in a Compression Testing Machine (CTM), loaded at 14 N/mm²/min with <em>Ec = 5000√fck</em>. Because f<sub>ck</sub> is the 5 % characteristic value, a properly designed M25 mix averages about 31.6 MPa (IS 10262 target mean), so test cubes normally crush above 25 MPa.</p>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 516 (Part 1/Sec 1): 2021</strong> — Hardened Concrete: Compressive Strength (150 mm cubes; supersedes IS 516:1959).</li>
        <li><strong>IS 456: 2000</strong> — Plain and Reinforced Concrete (M25 grade &amp; <em>Ec = 5000√fck</em>).</li>
        <li><strong>IS 1828 (Part 1): 2022</strong> — Calibration of Tension/Compression Testing Machines; <strong>ASTM E9</strong> (metallic compression).</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Select specimen material and dimensions (150 mm cube for concrete; L₀/d₀ ≈ 2 cylinder for metals).</li>
        <li>Click <strong>▶ Apply Compressive Load</strong> to raise the lower hydraulic platen.</li>
        <li>Track axial compression (ΔL) and lateral expansion (Δd) gauges to compute Poisson's ratio ν and compressive strength.</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        material: "castIron",
        d0: 25,
        L0: 50,
        progress: 0,
        running: false,
        records: Lab.loadRecords("compression-test")
      });

      let state = defaultState();
      let rafId = null;
      let lastTs = 0;

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>UTM Compression Platens &amp; Failure Visualization</h3>
              <span class="exp-badge" id="compStage">Unloaded</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="compCanvas" width="760" height="455"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-primary" id="btnRunComp">▶ Apply Compressive Load</button>
                <button class="btn btn-sm btn-secondary" id="btnResetCompSpec">↺ New Specimen</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordComp">＋ Record Reading</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Compression Controls &amp; Gauges</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Specimen Parameters</div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selCompMat">Material</label>
                  <select id="selCompMat">
                    <option value="castIron">Grey Cast Iron (Oblique Shear Failure)</option>
                    <option value="brass">Ductile Brass (Barrelling)</option>
                    <option value="concrete">M25 Concrete 150 mm Cube (IS 516)</option>
                  </select>
                </div>
                <div id="compCylSliders">
                  <div class="slider-row">
                    <div class="slider-label"><span>Diameter (d₀)</span><span class="slider-val" id="valCompD">25 mm</span></div>
                    <input type="range" id="rngCompD" min="15" max="40" step="1" value="25" />
                  </div>
                  <div class="slider-row">
                    <div class="slider-label"><span>Height (L₀) — keep L₀/d₀ ≈ 2</span><span class="slider-val" id="valCompL">50 mm</span></div>
                    <input type="range" id="rngCompL" min="30" max="80" step="5" value="50" />
                  </div>
                </div>
                <div id="compCubeInfo" class="status-banner info" hidden>
                  Standard IS 516 Concrete Cube: <strong>150 × 150 × 150 mm</strong> (A₀ = 22,500 mm²)
                </div>
              </div>

              <div class="control-group" style="border-left:4px solid #d97706;">
                <div class="control-group-title">Hydraulic Ram Stroke</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Compression Progress</span><span class="slider-val" id="valCompProg">0.0%</span></div>
                  <input type="range" id="rngCompProg" min="0" max="100" step="0.5" value="0" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Compressive Load (P)</span><span class="readout-value" id="outCompP">0.0 kN</span></div>
                <div class="readout-card highlight"><span class="readout-label">Compressive Stress (σc)</span><span class="readout-value" id="outCompS">0.0 MPa</span></div>
                <div class="readout-card"><span class="readout-label">Axial Shortening (ΔL)</span><span class="readout-value" id="outCompDL">0.000 mm</span></div>
                <div class="readout-card"><span class="readout-label">Lateral Expansion (Δd)</span><span class="readout-value" id="outCompDD">0.000 mm</span></div>
                <div class="readout-card ok"><span class="readout-label">Poisson's Ratio (ν)</span><span class="readout-value calc-answer" id="outCompNu">0.26</span></div>
                <div class="readout-card warn"><span class="readout-label">Failure Mode</span><span class="readout-value" id="outCompMode" style="font-size:0.84rem;">Oblique Shear</span></div>
              </div>

              <div class="concept-box" id="compConcept">
                <strong>Concept Focus:</strong> Under uniaxial compression, maximum shear stress <em>τ<sub>max</sub> = σ<sub>c</sub> / 2</em> occurs on planes inclined at 45° to the load axis—which is why brittle Cast Iron cracks along a diagonal. Real cast iron breaks at about 50–55° because internal friction (Mohr–Coulomb) adds resistance on the 45° plane.
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportComp">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearComp">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="compTableWrap"></div>
          </div>
          <div id="compGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#compCanvas");
      const ctx = U.setupCanvas(canvas, 760, 455);
      const tableWrap = container.querySelector("#compTableWrap");
      const guideWrap = container.querySelector("#compGuideWrap");
      const btnRun = container.querySelector("#btnRunComp");
      const rngProg = container.querySelector("#rngCompProg");

      function computeComp() {
        const m = getCompMat(state.material);
        const isCube = state.material === "concrete";
        const widthMm = isCube ? 150 : state.d0;
        const heightMm = isCube ? 150 : state.L0;
        const A0 = isCube ? widthMm * widthMm : (Math.PI / 4) * widthMm * widthMm;
        const { eps: epsTrue, sigma } = evalComp(state.material, state.progress);
        const P_kN = (sigma * A0) / 1000;
        // Dial readings (least count 0.001 mm); the lateral gauge carries ~3% scatter
        const dL = Lab.roundTo(epsTrue * heightMm, 0.001);
        const eps = dL / heightMm;
        const epsY = state.material === "brass" ? 210 / m.E : m.epsMax;
        const isPlastic = !m.brittle && eps > epsY;
        const latTrue = !isPlastic
          ? m.nu * epsTrue
          : m.nu * epsY + 0.5 * (epsTrue - epsY);
        const dd = Lab.roundTo(Lab.scatter(`comp.dd|${state.material}|${widthMm}|${heightMm}|${state.progress.toFixed(2)}`, latTrue * widthMm, 0.03), 0.001);
        const latStrain = dd / widthMm;
        const nuApparent = eps > 1e-6 ? latStrain / eps : m.nu;
        return { m, isCube, widthMm, heightMm, A0, eps, sigma, P_kN, dL, dd, latStrain, isPlastic, nuApparent };
      }

      function draw() {
        const W = 760, H = 455;
        U.clearCanvas(ctx, W, H);
        const cur = computeComp();
        const m = cur.m;

        // Left apparatus (x: 20..320)
        const cx = 165;
        const topPlatenBottom = 115;
        const baseSpecH = cur.isCube ? 132 : 170 * (cur.heightMm / 60);
        const baseSpecW = cur.isCube ? 132 : 86 * (cur.widthMm / 25);
        const visualSquash = m.brittle ? state.progress * 10 : state.progress * 38;
        const specH = Math.max(80, baseSpecH - visualSquash);
        const botPlatenTop = topPlatenBottom + specH;

        // Upper spherical seat platen
        ctx.save();
        ctx.fillStyle = "#334155";
        ctx.fillRect(80, 56, 170, 22);
        // Spherical seat dome
        ctx.fillStyle = "#475569";
        ctx.beginPath();
        ctx.arc(cx, 92, 22, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(68, 92, 194, 23);

        // Specimen with optional barrelling bulge or 150 mm concrete cube
        const bulge = m.brittle ? state.progress * 2 : state.progress * 20;
        const halfW = baseSpecW / 2;
        ctx.fillStyle = m.fill;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.8;

        const failed = state.progress >= 0.99;

        if (cur.isCube) {
          // 150 mm Concrete Cube (front square face + 3D depth bevel on right/top)
          const depthDx = 18;
          const depthDy = -12;
          const left = cx - halfW - 6;
          const right = cx + halfW - 6;
          // Right side 3D face
          ctx.fillStyle = "#64748b";
          ctx.beginPath();
          ctx.moveTo(right, topPlatenBottom);
          ctx.lineTo(right + depthDx, topPlatenBottom + depthDy);
          ctx.lineTo(right + depthDx, botPlatenTop + depthDy);
          ctx.lineTo(right, botPlatenTop);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Front 150x150 face
          ctx.fillStyle = m.fill;
          ctx.fillRect(left, topPlatenBottom, baseSpecW, specH);
          ctx.strokeRect(left, topPlatenBottom, baseSpecW, specH);
          // Subtle aggregate speckles
          ctx.fillStyle = "rgba(15, 23, 42, 0.16)";
          [[0.22, 0.25], [0.7, 0.3], [0.45, 0.55], [0.28, 0.78], [0.78, 0.72]].forEach(([fx, fy]) => {
            ctx.fillRect(left + fx * baseSpecW, topPlatenBottom + fy * specH, 4, 4);
          });
          // Hourglass / diagonal cone cracking as concrete approaches failure
          if (state.progress > 0.68) {
            ctx.strokeStyle = "#1e293b";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(left + 14, topPlatenBottom + 4);
            ctx.lineTo(left + baseSpecW * 0.42, topPlatenBottom + specH * 0.48);
            ctx.lineTo(left + 18, botPlatenTop - 6);
            ctx.moveTo(right - 14, topPlatenBottom + 4);
            ctx.lineTo(left + baseSpecW * 0.58, topPlatenBottom + specH * 0.52);
            ctx.lineTo(right - 18, botPlatenTop - 6);
            ctx.stroke();
            if (failed) U.drawBadge(ctx, "CUBE CRUSHING FAILURE", cx, topPlatenBottom + specH / 2, "#e11d48", "#fff");
          }
          U.drawBadge(ctx, "150 × 150 mm", cx - 6, topPlatenBottom + 16, "rgba(15,23,42,0.75)", "#fff");
        } else if (m.brittle && failed && state.material === "castIron") {
          // Fracture plane at ~52° to the load axis (tan 52° ≈ 1.28 → vertical drop = width / 1.28)
          const diagDrop = Math.min(specH * 0.72, (halfW * 2) / Math.tan((52 * Math.PI) / 180));
          const yRight = topPlatenBottom + (specH - diagDrop) * 0.5;
          const yLeft = yRight + diagDrop;
          ctx.beginPath();
          ctx.moveTo(cx - halfW, topPlatenBottom);
          ctx.lineTo(cx + halfW, topPlatenBottom);
          ctx.lineTo(cx + halfW, yRight);
          ctx.lineTo(cx - halfW, yLeft);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.save();
          ctx.translate(6, 3);
          ctx.beginPath();
          ctx.moveTo(cx + halfW, yRight + 2);
          ctx.lineTo(cx + halfW, botPlatenTop);
          ctx.lineTo(cx - halfW, botPlatenTop);
          ctx.lineTo(cx - halfW, yLeft + 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          U.drawBadge(ctx, "OBLIQUE SHEAR FRACTURE", cx, topPlatenBottom + specH * 0.52, "#e11d48", "#fff");
        } else {
          ctx.beginPath();
          ctx.moveTo(cx - halfW, topPlatenBottom);
          ctx.quadraticCurveTo(cx - halfW - bulge, topPlatenBottom + specH / 2, cx - halfW, botPlatenTop);
          ctx.lineTo(cx + halfW, botPlatenTop);
          ctx.quadraticCurveTo(cx + halfW + bulge, topPlatenBottom + specH / 2, cx + halfW, topPlatenBottom);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          if (!m.brittle && state.progress > 0.7) {
            U.drawBadge(ctx, "BARRELING (PLASTIC BULGE)", cx, topPlatenBottom + specH / 2, "#0284c7", "#fff");
          }
        }

        // Lower moving platen & hydraulic piston
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(68, botPlatenTop, 194, 22);
        ctx.fillStyle = "#64748b";
        ctx.fillRect(138, botPlatenTop + 22, 54, Math.max(20, 415 - (botPlatenTop + 22)));
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(50, 405, 230, 26);

        // Compressive arrows
        if (cur.P_kN > 1) {
          U.drawArrow(ctx, cx, 20, cx, 54, "#e11d48", 3, 9);
          U.drawArrow(ctx, cx, 400, cx, botPlatenTop + 26, "#e11d48", 3, 9);
          U.drawBadge(ctx, `P = ${cur.P_kN.toFixed(1)} kN`, cx, 22, "#e11d48", "#fff");
        }

        U.drawDimensionLine(ctx, cx - halfW - 36, topPlatenBottom, cx - halfW - 36, botPlatenTop, `L=${(cur.heightMm - cur.dL).toFixed(2)}mm`);
        U.drawDialGauge(ctx, 290, 295, 31, cur.dL, m.brittle ? 1 : 5, "mm", "AXIAL ΔL");
        ctx.restore();

        // Right XY Plot: Stress vs Axial Strain
        const pts = [];
        const ghost = [];
        for (let i = 0; i <= 100; i++) {
          const f = i / 100;
          const ev = evalComp(state.material, f);
          ghost.push([ev.eps * 100, ev.sigma]);
          if (f <= state.progress + 1e-6) pts.push([ev.eps * 100, ev.sigma]);
        }

        U.drawXYChart(
          ctx,
          { x: 335, y: 24, w: 408, h: 406 },
          {
            title: `Compressive Stress vs Axial Strain (${m.name})`,
            xLabel: "Axial Compressive Strain εa (%)",
            yLabel: "Compressive Stress σc (MPa)",
            xMin: 0,
            xMax: Number((m.epsMax * 100 * 1.1).toFixed(2)),
            yMin: 0,
            yMax: Math.ceil((m.sigmaMax * 1.15) / 10) * 10,
            xDigits: m.epsMax < 0.02 ? 2 : 1,
            yDigits: 0,
            color: m.color,
            ghostPoints: ghost,
            points: pts,
            marker: [cur.eps * 100, cur.sigma]
          }
        );
      }

      function updateUI() {
        Lab.saveRecords("compression-test", state.records);
        const cur = computeComp();
        container.querySelector("#compCylSliders").hidden = cur.isCube;
        container.querySelector("#compCubeInfo").hidden = !cur.isCube;
        container.querySelector("#valCompD").textContent = `${state.d0} mm`;
        container.querySelector("#valCompL").textContent = `${state.L0} mm`;
        container.querySelector("#valCompProg").textContent = `${(state.progress * 100).toFixed(1)}%`;
        rngProg.value = (state.progress * 100).toFixed(1);

        container.querySelector("#compStage").textContent =
          state.progress >= 0.99 ? cur.m.mode : state.progress === 0 ? "Unloaded" : "Under Compression";
        container.querySelector("#outCompP").textContent = `${U.fmt(cur.P_kN, 1)} kN`;
        container.querySelector("#outCompS").textContent = `${U.fmt(cur.sigma, 1)} MPa`;
        container.querySelector("#outCompDL").textContent = `${U.fmt(cur.dL, 3)} mm`;
        container.querySelector("#outCompDD").textContent = `${U.fmt(cur.dd, 4)} mm`;
        container.querySelector("#outCompNu").textContent = cur.isPlastic
          ? `${cur.nuApparent.toFixed(2)} (plastic)`
          : `${cur.nuApparent.toFixed(2)}`;
        container.querySelector("#outCompMode").textContent = cur.m.mode;

        const slenderness = cur.heightMm / cur.widthMm;
        const conceptEl = container.querySelector("#compConcept");
        if (!cur.isCube && (slenderness > 2.5 || slenderness < 1.2)) {
          conceptEl.innerHTML = `<strong>Aspect Ratio Caution (L₀/d₀ = ${slenderness.toFixed(2)}):</strong> Keep <em>L₀/d₀ ≈ 2.0</em> for standard metallic compression tests! Too slender (>2.5) risks buckling; too short (<1.2) over-predicts strength due to platen friction.`;
        } else if (state.material === "brass") {
          conceptEl.innerHTML = `<strong>Barrelling Effect:</strong> Friction between specimen ends and steel platens restricts radial expansion at the top and bottom, forcing the middle section to bulge outward. Note how apparent <em>ε<sub>l</sub>/ε<sub>a</sub></em> rises toward 0.50 during plastic flow.`;
        } else if (state.material === "concrete") {
          conceptEl.innerHTML = `<strong>150 mm Concrete Cube (IS 516 / IS 456):</strong> M25 means a <em>characteristic</em> strength <em>f<sub>ck</sub> = 25 MPa</em> — the value only 5 % of cubes may fall below. A properly designed M25 mix therefore averages about <em>31.6 MPa</em> (IS 10262 target mean f<sub>ck</sub> + 1.65 s, s = 4 MPa), i.e. a failure load of about 711 kN on the 22,500 mm² face. E<sub>c</sub> = 5000√f<sub>ck</sub> ≈ 25 GPa (IS 456).`;
        } else {
          conceptEl.innerHTML = `<strong>Oblique Shear Failure:</strong> Under pure axial compression, the 45° planes carry the maximum shear stress <em>τ = σ<sub>c</sub> / 2</em>, and cast iron is weaker in shear than in compression. The observed fracture plane is usually at <em>≈ 50–55°</em> to the load axis, not exactly 45°, because internal friction (normal stress on the plane) also resists sliding — the Mohr–Coulomb criterion.`;
        }

        btnRun.textContent = state.running ? "⏸ Pause Load" : state.progress >= 0.999 ? "✓ Max Load Reached" : "▶ Apply Compressive Load";
        btnRun.disabled = state.progress >= 0.999 && !state.running;
        container.querySelector("#btnRecordComp").disabled = state.progress < 0.01;

        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Material", "d₀ / a (mm)", "L₀ (mm)", "Load P (kN)", "σc (MPa)", "ΔL (mm)", "Δd (mm)", "εl/εa"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.matName,
          r.d0,
          r.L0,
          r.P.toFixed(1),
          r.sigma.toFixed(1),
          r.dL.toFixed(3),
          r.dd.toFixed(4),
          r.nuApparent.toFixed(2)
        ]);
        U.renderObservationTable(tableWrap, cols, rows);
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cur = computeComp();
        const ref = latest || {
          matName: cur.m.name,
          isCube: cur.isCube,
          d0: cur.widthMm,
          L0: cur.heightMm,
          A0: cur.A0,
          P: cur.P_kN,
          sigma: cur.sigma,
          dL: cur.dL,
          dd: cur.dd,
          eps: cur.eps,
          latStrain: cur.latStrain,
          nu: cur.m.nu,
          nuApparent: cur.nuApparent,
          isPlastic: cur.isPlastic
        };

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ref.isCube
            ? ["Cube side a = 150 mm", "Compressive Load P (kN)", "Axial shortening ΔL", "Lateral expansion Δa"]
            : ["Initial diameter d₀ & height L₀", "Compressive Load P (kN)", "Axial shortening ΔL", "Lateral expansion Δd"],
          calculated: ["Compressive Stress σc", "Axial Strain εa", "Lateral Strain εl", "Poisson's Ratio ν"],
          steps: [
            "Measure specimen dimensions (150 mm cube per IS 516 for concrete, or L₀/d₀ ≈ 2 cylinder for metals).",
            "Center the specimen on the lower platen beneath the spherical seat.",
            "Apply load gradually and record P, ΔL, and Δd in the elastic range to measure Poisson's ratio ν.",
            "Continue to failure and inspect the failure mode (50–55° shear in cast iron, barrelling in brass, hourglass crushing in concrete cube)."
          ],
          calcSteps: [
            {
              title: "Step 1: Compressive Stress",
              formula: ref.isCube ? "σc = P / A₀ = P / a²" : "σc = P / A₀ = P / (π d₀² / 4)",
              subst: `σc = (${ref.P.toFixed(1)} × 10³) / ${ref.A0.toFixed(1)} = ${ref.sigma.toFixed(1)} MPa`
            },
            {
              title: "Step 2: Axial & Lateral Strains",
              formula: "εa = ΔL / L₀ ,  εl = Δd / d₀",
              subst: `εa = ${ref.dL.toFixed(3)} / ${ref.L0} = ${ref.eps.toFixed(5)} ,  εl = ${ref.latStrain.toFixed(5)}`
            },
            {
              title: "Step 3: Poisson's Ratio (Elastic Range Only)",
              formula: "ν = Lateral Strain / Axial Strain = εl / εa",
              subst: ref.eps <= 1e-6
                ? "Apply compressive load to compute εl / εa."
                : ref.isPlastic
                ? `Plastic barrelling: εl/εa = ${ref.nuApparent.toFixed(2)} (approaches 0.50 volume constancy; elastic ν = ${ref.nu.toFixed(2)})`
                : `ν = ${ref.latStrain.toFixed(5)} / ${ref.eps.toFixed(5)} = ${ref.nuApparent.toFixed(2)}`
            }
          ],
          viva: {
            question: "Why is L₀/d₀ kept around 2 for a standard compression specimen?",
            options: [
              "To prevent buckling (if too long) and excessive platen friction (if too short)",
              "Because UTM jaws cannot hold longer rods",
              "To make Poisson's ratio equal to 1.0"
            ],
            correctIndex: 0,
            explanation: "If L₀/d₀ > 3, the specimen may buckle instead of crushing; if L₀/d₀ < 1, platen end friction artificially inflates apparent strength.",
            hint: "Consider what happens to a very slender column vs a thin pancake under compression."
          }
        });
      }

      function stepAnim(ts) {
        if (!state.running) return;
        if (!lastTs) lastTs = ts;
        const dt = (ts - lastTs) / 1000;
        lastTs = ts;
        state.progress = Math.min(1, state.progress + dt * 0.18);
        if (state.progress >= 1) state.running = false;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      }

      btnRun.addEventListener("click", () => {
        if (state.progress >= 0.999) return;
        state.running = !state.running;
        lastTs = 0;
        updateUI();
        if (state.running) rafId = requestAnimationFrame(stepAnim);
      });

      container.querySelector("#btnResetCompSpec").addEventListener("click", () => {
        state.running = false;
        if (rafId) cancelAnimationFrame(rafId);
        state.progress = 0;
        updateUI();
      });

      container.querySelector("#selCompMat").addEventListener("change", (e) => {
        state.material = e.target.value;
        state.running = false;
        state.progress = 0;
        updateUI();
      });

      container.querySelector("#rngCompD").addEventListener("input", (e) => {
        state.d0 = Number(e.target.value);
        updateUI();
      });

      container.querySelector("#rngCompL").addEventListener("input", (e) => {
        state.L0 = Number(e.target.value);
        updateUI();
      });

      rngProg.addEventListener("input", (e) => {
        state.running = false;
        state.progress = Number(e.target.value) / 100;
        updateUI();
      });

      container.querySelector("#btnRecordComp").addEventListener("click", () => {
        if (state.progress < 0.01) return;
        const cur = computeComp();
        state.records.push({
          matName: cur.m.name,
          isCube: cur.isCube,
          d0: cur.widthMm,
          L0: cur.heightMm,
          A0: cur.A0,
          P: cur.P_kN,
          sigma: cur.sigma,
          dL: cur.dL,
          dd: cur.dd,
          eps: cur.eps,
          latStrain: cur.latStrain,
          nu: cur.m.nu,
          nuApparent: cur.nuApparent,
          isPlastic: cur.isPlastic
        });
        updateUI();
      });

      container.querySelector("#btnExportComp").addEventListener("click", () => {
        U.exportCSV(
          "som_exp2_compression_test.csv",
          ["Trial", "Material", "d0_mm", "L0_mm", "Load_kN", "Stress_MPa", "dL_mm", "dd_mm", "nu_apparent"],
          state.records.map((r, i) => [i + 1, r.matName, r.d0, r.L0, r.P.toFixed(1), r.sigma.toFixed(1), r.dL.toFixed(3), r.dd.toFixed(4), r.nuApparent.toFixed(2)])
        );
      });

      container.querySelector("#btnClearComp").addEventListener("click", () => {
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
          container.querySelector("#selCompMat").value = state.material;
          container.querySelector("#rngCompD").value = state.d0;
          container.querySelector("#rngCompL").value = state.L0;
          updateUI();
        }
      };
    }
  });
})();
