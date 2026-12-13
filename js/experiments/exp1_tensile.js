(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const MATERIALS = {
    mildSteel: {
      name: "Mild Steel (Fe 250)",
      type: "Ductile (Yield Plateau)",
      E: 205000, // MPa
      sigmaY: 260,
      sigmaU: 425,
      epsU: 0.16,
      epsF: 0.28,
      raPct: 54,
      color: "#0284c7",
      specFill: "#94a3b8"
    },
    aluminum: {
      name: "Aluminum 6061-T6",
      type: "Ductile (0.2% Proof)",
      E: 69000,
      sigmaY: 275,
      sigmaU: 315,
      epsU: 0.085,
      epsF: 0.13,
      raPct: 32,
      color: "#059669",
      specFill: "#cbd5e1"
    },
    castIron: {
      name: "Grey Cast Iron",
      type: "Brittle (No Yield Point)",
      E: 100000, // initial tangent modulus (grey iron has no straight-line region)
      sigmaY: null,
      sigmaU: 210,
      epsU: 0.00336, // recomputed in getMat so the curve's initial slope equals E
      epsF: 0.00336,
      raPct: 1.2,
      color: "#d97706",
      specFill: "#64748b"
    }
  };

  const CI_A = 1.6; // cast-iron curve shape: sigma = sigmaU*(a*r - (a-1)*r^2), initial slope = a*sigmaU/epsF

  // Material properties for this student (seeded by roll number) and this specimen geometry.
  function getMat(matKey, L0, d0) {
    const base = Lab.studentize("tensile." + matKey, MATERIALS[matKey], {
      E: 0.03, sigmaY: 0.05, sigmaU: 0.04, epsU: 0.06, epsF: 0.06, raPct: 0.06
    });
    const m = Object.assign({}, base);
    m.sigmaU = Math.round(m.sigmaU);
    if (m.sigmaY !== null) m.sigmaY = Math.round(m.sigmaY);
    if (matKey === "castIron") {
      m.epsF = (CI_A * m.sigmaU) / m.E;
      m.epsU = m.epsF;
    } else if (L0 && d0) {
      // Barba's law: uniform elongation scales with L0, necking elongation is local (~ sqrt(A0)).
      // At the proportional gauge length L0 = 5.65*sqrt(A0) the reference value is unchanged.
      const Lref = 5.65 * Math.sqrt((Math.PI / 4) * d0 * d0);
      m.epsF = m.epsU + (base.epsF - base.epsU) * (Lref / L0);
    }
    return m;
  }

  function evalStressStrain(matKey, frac, mOverride) {
    const m = mOverride || getMat(matKey);
    const eps = frac * m.epsF;
    let sigma = 0;

    if (matKey === "castIron") {
      // Slightly curved brittle stress-strain up to fracture
      const r = frac;
      sigma = m.sigmaU * (CI_A * r - (CI_A - 1) * r * r);
      return { eps, sigma, stage: frac >= 0.999 ? "Brittle Fracture" : "Elastic / Pre-Fracture", necking: 0 };
    }

    const epsY = m.sigmaY / m.E;
    if (matKey === "mildSteel") {
      const epsPlateauEnd = 0.018;
      if (eps <= epsY * 1.06) {
        // Elastic up to upper yield
        sigma = Math.min(m.sigmaY * 1.06, eps * m.E);
        return { eps, sigma, stage: "Elastic Region (Hooke's Law)", necking: 0 };
      } else if (eps <= epsPlateauEnd) {
        // Upper -> lower yield plateau with slight Lüders ripples
        const t = (eps - epsY * 1.06) / (epsPlateauEnd - epsY * 1.06);
        sigma = m.sigmaY * (0.96 + 0.04 * (1 - t) + 0.012 * Math.sin(t * 14));
        return { eps, sigma, stage: "Yielding Plateau (Upper → Lower Yield)", necking: 0 };
      } else if (eps <= m.epsU) {
        // Strain hardening parabolic rise to UTS
        const t = (eps - epsPlateauEnd) / (m.epsU - epsPlateauEnd);
        sigma = m.sigmaY * 0.98 + (m.sigmaU - m.sigmaY * 0.98) * (1 - Math.pow(1 - t, 1.85));
        return { eps, sigma, stage: "Strain Hardening (Uniform Elongation)", necking: 0 };
      } else {
        // Necking down to fracture
        const t = (eps - m.epsU) / (m.epsF - m.epsU);
        const sigmaF = m.sigmaU * 0.74;
        sigma = m.sigmaU - (m.sigmaU - sigmaF) * Math.pow(t, 1.35);
        return {
          eps,
          sigma,
          stage: frac >= 0.999 ? "Cup-and-Cone Fracture!" : "Necking (Localized Reduction)",
          necking: t
        };
      }
    } else {
      // Aluminum 6061 smooth Ramberg-Osgood style
      if (eps <= epsY) {
        sigma = eps * m.E;
        return { eps, sigma, stage: "Elastic Region (Hooke's Law)", necking: 0 };
      } else if (eps <= m.epsU) {
        const t = (eps - epsY) / (m.epsU - epsY);
        sigma = m.sigmaY + (m.sigmaU - m.sigmaY) * Math.pow(t, 0.55);
        return { eps, sigma, stage: "Plastic Strain Hardening (0.2% Proof Passed)", necking: 0 };
      } else {
        const t = (eps - m.epsU) / (m.epsF - m.epsU);
        const sigmaF = m.sigmaU * 0.82;
        sigma = m.sigmaU - (m.sigmaU - sigmaF) * Math.pow(t, 1.4);
        return {
          eps,
          sigma,
          stage: frac >= 0.999 ? "Ductile Shear Fracture!" : "Necking Region",
          necking: t
        };
      }
    }
  }

  Lab.registerExperiment({
    id: "tensile-utm",
    order: 1,
    shortTitle: "Tensile Test (UTM)",
    title: "Tensile Test on Mild Steel, Aluminum & Cast Iron (UTM)",
    category: "Material Testing",
    summary:
      "Operate a Universal Testing Machine (UTM) to pull standard cylindrical specimens to fracture. Watch elastic elongation, yielding, necking, and the live Stress–Strain curve.",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To conduct a uniaxial tensile test on a standard specimen using a Universal Testing Machine (UTM) and determine Young's Modulus (<em>E</em>), Yield Stress, Ultimate Tensile Strength (UTS), % Elongation, and % Reduction in Area.</p>
      <h4>Theory &amp; Governing Equations</h4>
      <div class="formula-box">Engineering Stress: σ = P / A₀ &nbsp;&nbsp;|&nbsp;&nbsp; A₀ = (π / 4) × d₀²</div>
      <div class="formula-box">Engineering Strain: ε = ΔL / L₀ &nbsp;&nbsp;|&nbsp;&nbsp; Hooke's Law: E = σ / ε (within proportional limit)</div>
      <div class="formula-box">% Elongation = [(Lf − L₀) / L₀] × 100 &nbsp;&nbsp;|&nbsp;&nbsp; % Reduction in Area = [(A₀ − Af) / A₀] × 100</div>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 1608 (Part 1): 2022</strong> — Metallic Materials: Tensile Testing at Room Temperature (5th Revision).</li>
        <li><strong>IS 1828 (Part 1): 2022</strong> — Calibration and Verification of Static Uniaxial Testing Machines.</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Select the specimen material, initial diameter <em>d₀</em>, and gauge length <em>L₀</em>.</li>
        <li>Pull slowly in the elastic range and click <strong>＋ Record Elastic Point</strong> 5–10 times below yield to fit Young's modulus <em>E</em> by least squares.</li>
        <li>Continue pulling until necking and fracture occur, then click <strong>＋ Record Specimen</strong> to log <em>Py, Pmax, Lf</em>, and <em>df</em>.</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        material: "mildSteel",
        d0: 12,
        L0: 60,
        progress: 0, // 0 to 1
        running: false,
        showGhost: true,
        elasticRecords: Lab.loadRecords("tensile-utm.elastic"),
        records: Lab.loadRecords("tensile-utm")
      });

      let state = defaultState();
      let rafId = null;
      let lastTs = 0;

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>Universal Testing Machine (UTM) &amp; Live Test Curve</h3>
              <span class="exp-badge" id="stageBadge">Ready</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="tensileCanvas" width="760" height="460"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-primary" id="btnRunTensile">▶ Run Tensile Pull</button>
                <button class="btn btn-sm btn-secondary" id="btnNewSpec">↺ Load New Specimen</button>
                <label class="checkbox-pill"><input type="checkbox" id="chkGhost" checked /> Show Full Curve Guide</label>
              </div>
              <div class="btn-row">
                <button class="btn btn-sm btn-indigo" id="btnRecordElastic">＋ Record Elastic Point</button>
                <button class="btn btn-sm btn-emerald" id="btnRecordTensile">＋ Record Specimen</button>
              </div>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>UTM Specimen &amp; Loading Console</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Specimen Setup</div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selMat">Specimen Material</label>
                  <select id="selMat">
                    <option value="mildSteel">Mild Steel (Fe 250 — Ductile)</option>
                    <option value="aluminum">Aluminum 6061-T6 (0.2% Proof)</option>
                    <option value="castIron">Grey Cast Iron (Brittle)</option>
                  </select>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Initial Diameter (d₀)</span><span class="slider-val" id="valD0">12.0 mm</span></div>
                  <input type="range" id="rngD0" min="8" max="16" step="1" value="12" />
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Gauge Length (L₀)</span><span class="slider-val" id="valL0">60 mm</span></div>
                  <input type="range" id="rngL0" min="40" max="80" step="5" value="60" />
                </div>
              </div>

              <div class="control-group" style="border-left:4px solid #0284c7;">
                <div class="control-group-title">Crosshead Travel (Manual / Live Scrub)</div>
                <div class="slider-row">
                  <div class="slider-label"><span>Test Progress</span><span class="slider-val" id="valProg">0.0%</span></div>
                  <input type="range" id="rngProg" min="0" max="100" step="0.05" value="0" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label">Applied Load (P)</span><span class="readout-value" id="outLoad">0.00 kN</span></div>
                <div class="readout-card highlight"><span class="readout-label">Stress (σ)</span><span class="readout-value calc-answer" id="outStress">0.0 MPa</span></div>
                <div class="readout-card"><span class="readout-label">Extension (ΔL)</span><span class="readout-value" id="outExt">0.00 mm</span></div>
                <div class="readout-card"><span class="readout-label">Strain (ε)</span><span class="readout-value" id="outStrain">0.0000</span></div>
                <div class="readout-card ok"><span class="readout-label">UTS (σᵤ)</span><span class="readout-value calc-answer" id="outUTS">425 MPa</span></div>
                <div class="readout-card warn"><span class="readout-label">Young's Modulus (E)</span><span class="readout-value calc-answer" id="outE">205 GPa</span></div>
              </div>

              <div class="concept-box" id="tensileConcept">
                <strong>Concept Focus:</strong> Within the linear elastic limit, atomic bonds stretch reversibly (<em>σ = E·ε</em>). Past yield, crystal planes slip permanently via dislocation motion!
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Elastic Load–Extension Points (Below Yield — for E Regression)</h3>
              <span class="exp-badge" id="elasticCountBadge">0 pts</span>
            </div>
            <div class="table-scroll" id="tensileElasticTableWrap"></div>
          </div>
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table (Completed Tensile Tests)</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportTensile">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearTensile">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="tensileTableWrap"></div>
          </div>
          <div id="tensileGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#tensileCanvas");
      const ctx = U.setupCanvas(canvas, 760, 460);
      const elasticTableWrap = container.querySelector("#tensileElasticTableWrap");
      const tableWrap = container.querySelector("#tensileTableWrap");
      const guideWrap = container.querySelector("#tensileGuideWrap");
      const btnRun = container.querySelector("#btnRunTensile");
      const btnRecordElastic = container.querySelector("#btnRecordElastic");
      const rngProg = container.querySelector("#rngProg");

      function isBelowYield(cur) {
        if (state.progress <= 0.0001) return false; // any reading above zero load counts (mild steel yields at ~0.45 % travel)
        if (state.material === "castIron") return state.progress <= 0.45;
        return cur.eps <= (cur.m.sigmaY / cur.m.E) * 0.96;
      }

      function makeElasticPoint(cur) {
        const cfg = `${state.material}|${state.d0}|${state.L0}|${state.progress.toFixed(3)}`;
        const P_kN = Lab.roundTo(cur.P_kN, 0.01);
        const dL_mm = Lab.roundTo(Lab.scatter("ten.elpt|" + cfg, cur.dL, 0.012), 0.001);
        return {
          material: state.material,
          matName: cur.m.name,
          d0: state.d0,
          L0: state.L0,
          A0: cur.A0,
          P_kN,
          dL_mm
        };
      }

      function fitElasticE(pts) {
        if (!pts || pts.length < 2) return null;
        const n = pts.length;
        let sx = 0, sy = 0, sxx = 0, sxy = 0;
        pts.forEach((p) => {
          sx += p.dL_mm;
          sy += p.P_kN;
          sxx += p.dL_mm * p.dL_mm;
          sxy += p.dL_mm * p.P_kN;
        });
        const denom = n * sxx - sx * sx;
        if (Math.abs(denom) < 1e-12) return null;
        const slope_kN_mm = (n * sxy - sx * sy) / denom;
        const p0 = pts[0];
        const E_MPa = ((slope_kN_mm * 1000) / p0.A0) * p0.L0;
        return { n, slope_kN_mm, E_MPa };
      }

      // Raw readings a student would actually take, then results computed from them.
      function makeRecord(cur) {
        const m = cur.m;
        const A0 = cur.A0;
        const cfg = `${state.material}|${state.d0}|${state.L0}`;
        // Elastic reading pair for E (load cell + extensometer, least count 0.001 mm)
        const epsRef = state.material === "castIron" ? 0.0002 : 0.0005;
        const evRef = evalStressStrain(state.material, epsRef / m.epsF, m);
        const P_el = Lab.roundTo((evRef.sigma * A0) / 1000, 0.01); // kN
        const dL_el = Lab.roundTo(Lab.scatter("ten.el|" + cfg, epsRef * state.L0, 0.012), 0.001); // mm
        const Py = m.sigmaY !== null ? Lab.roundTo((m.sigmaY * A0) / 1000, 0.01) : null;
        const Pmax = Lab.roundTo((m.sigmaU * A0) / 1000, 0.01);
        const Lf = Lab.roundTo(state.L0 * (1 + m.epsF), 0.1); // steel rule after fitting broken halves
        const dfTrue = state.d0 * Math.sqrt(1 - m.raPct / 100);
        const df = Lab.roundTo(Lab.scatter("ten.df|" + cfg, dfTrue, 0.01), 0.01); // vernier
        const Af = (Math.PI / 4) * df * df;
        const E = ((P_el * 1000) / A0) / (dL_el / state.L0); // MPa
        return {
          matName: m.name,
          material: state.material,
          d0: state.d0,
          L0: state.L0,
          A0,
          P_el, dL_el, Py, Pmax, Lf, df, Af,
          E,
          sigmaY: Py !== null ? (Py * 1000) / A0 : null,
          sigmaU: (Pmax * 1000) / A0,
          elongPct: ((Lf - state.L0) / state.L0) * 100,
          raPct: ((A0 - Af) / A0) * 100
        };
      }

      function computeCurrent() {
        const m = getMat(state.material, state.L0, state.d0);
        const A0 = (Math.PI / 4) * state.d0 * state.d0; // mm^2
        const res = evalStressStrain(state.material, state.progress, m);
        const broken = state.progress >= 0.999;
        const P_kN = (res.sigma * A0) / 1000; // load at the instant of fracture is kept on display
        const dL = res.eps * state.L0;
        const df = state.d0 * Math.sqrt(1 - (m.raPct / 100) * Math.min(1, res.necking + res.eps * 0.8));
        return { m, A0, ...res, broken, P_kN, dL, df };
      }

      function draw() {
        const W = 760, H = 460;
        U.clearCanvas(ctx, W, H);
        const cur = computeCurrent();
        const m = cur.m;

        // Left side: UTM Frame & Specimen (x: 15..320)
        ctx.save();
        // Top fixed crosshead
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(30, 24, 276, 26);
        // Threaded columns
        ctx.fillStyle = "#64748b";
        ctx.fillRect(46, 50, 14, 365);
        ctx.fillRect(276, 50, 14, 365);
        // Base platen
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(24, 415, 288, 24);

        // Visual elongation scaling
        const stretchPx = state.material === "castIron" ? cur.eps * 1500 : Math.min(44, cur.eps * 155);
        const bottomGripY = 258 + stretchPx;

        // Moving lower crosshead
        ctx.fillStyle = "#334155";
        ctx.fillRect(60, bottomGripY + 34, 216, 22);
        // Hydraulic ram
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(142, bottomGripY + 56, 38, Math.max(8, 415 - (bottomGripY + 56)));

        // Upper & Lower Wedge Grips
        ctx.fillStyle = "#475569";
        ctx.fillRect(130, 50, 62, 34);
        ctx.fillRect(130, bottomGripY, 62, 34);

        // Specimen geometry
        const sx = 161;
        const halfW = (state.d0 / 12) * 14;
        const specTop = 84;
        const specBot = bottomGripY;
        const midY = (specTop + specBot) / 2;
        const neckRatio = state.material === "castIron" ? 0 : cur.necking * 0.36;
        const broken = cur.broken;

        const drawSpecimenHalf = (yStart, yEnd, isTop) => {
          ctx.fillStyle = m.specFill;
          ctx.strokeStyle = "#1e293b";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const steps = 28;
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const yy = yStart + t * (yEnd - yStart);
            const distFromMid = Math.abs(yy - midY) / ((specBot - specTop) * 0.35);
            const neckFactor = 1 - neckRatio * Math.exp(-distFromMid * distFromMid * 3.2);
            const w = halfW * neckFactor;
            if (i === 0) ctx.moveTo(sx - w, yy);
            else ctx.lineTo(sx - w, yy);
          }
          for (let i = steps; i >= 0; i--) {
            const t = i / steps;
            const yy = yStart + t * (yEnd - yStart);
            const distFromMid = Math.abs(yy - midY) / ((specBot - specTop) * 0.35);
            const neckFactor = 1 - neckRatio * Math.exp(-distFromMid * distFromMid * 3.2);
            const w = halfW * neckFactor;
            ctx.lineTo(sx + w, yy);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        };

        if (!broken) {
          drawSpecimenHalf(specTop, specBot, true);
        } else {
          drawSpecimenHalf(specTop, midY - 7, true);
          drawSpecimenHalf(midY + 7, specBot, false);
        }

        // Gauge length marks (L0 + dL)
        const gTop = specTop + (specBot - specTop) * 0.22;
        const gBot = specTop + (specBot - specTop) * 0.78;
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - halfW - 6, gTop);
        ctx.lineTo(sx + halfW + 6, gTop);
        ctx.moveTo(sx - halfW - 6, gBot);
        ctx.lineTo(sx + halfW + 6, gBot);
        ctx.stroke();

        U.drawDimensionLine(ctx, sx - 44, gTop, sx - 44, gBot, `L=${(state.L0 + cur.dL).toFixed(1)}mm`, "#0f172a");

        // Load arrow (placed cleanly inside hydraulic frame above base platen)
        if (cur.P_kN > 0.5 && !broken) {
          U.drawArrow(ctx, sx, bottomGripY + 56, sx, bottomGripY + 86, "#e11d48", 3, 8);
          U.drawBadge(ctx, `P = ${cur.P_kN.toFixed(1)} kN`, sx, bottomGripY + 98, "#e11d48", "#fff");
        }

        // Extensometer dial gauge (clear of right column at x=276)
        U.drawDialGauge(ctx, 232, 175, 32, cur.dL, 5, "mm", "EXTENSOMETER");
        if (broken) {
          U.drawBadge(ctx, state.material === "castIron" ? "BRITTLE SNAP" : "CUP & CONE FRACTURE", sx, Math.min(bottomGripY + 98, 402), "#e11d48", "#fff");
        }
        ctx.restore();

        // Right side: live curve. Student mode = raw Load–Extension diagram (as a UTM records it);
        // otherwise the Stress–Strain curve.
        const rawPlot = Boolean(Lab.student.studentMode);
        const toPlot = (eps, sigma) => (rawPlot ? [eps * state.L0, (sigma * cur.A0) / 1000] : [eps * 100, sigma]);
        const pts = [];
        const ghostPts = [];
        const samples = 140;
        for (let i = 0; i <= samples; i++) {
          const f = i / samples;
          const ev = evalStressStrain(state.material, f, m);
          ghostPts.push(toPlot(ev.eps, ev.sigma));
          if (f <= state.progress + 1e-6) {
            pts.push(toPlot(ev.eps, ev.sigma));
          }
        }
        const xMaxPct = rawPlot
          ? Math.max(0.2, Math.ceil(m.epsF * state.L0 * 1.1 * 10) / 10)
          : Math.max(0.6, Math.ceil(m.epsF * 100 * 1.1 * 100) / 100);
        const yMaxStress = rawPlot
          ? Math.ceil((m.sigmaU * cur.A0 * 1.18) / 1000 / 5) * 5
          : Math.ceil((m.sigmaU * 1.18) / 50) * 50;

        U.drawXYChart(
          ctx,
          { x: 335, y: 24, w: 408, h: 412 },
          {
            title: rawPlot ? `Load–Extension Diagram (${m.name})` : `Stress–Strain Curve (${m.name})`,
            xLabel: rawPlot ? "Extension ΔL (mm)" : "Engineering Strain ε (%)",
            yLabel: rawPlot ? "Load P (kN)" : "Engineering Stress σ (MPa)",
            xMin: 0,
            xMax: xMaxPct,
            yMin: 0,
            yMax: yMaxStress,
            xDigits: state.material === "castIron" ? 2 : 1,
            yDigits: rawPlot ? 1 : 0,
            color: m.color,
            ghostPoints: state.showGhost ? ghostPts : null,
            points: pts,
            marker: toPlot(cur.eps, cur.sigma),
            afterPlot(c, mapX, mapY) {
              // Key point callouts
              if (m.sigmaY !== null && state.progress > 0.15) {
                const yFrac = state.material === "mildSteel" ? 0.04 : (m.sigmaY / m.E + 0.002) / m.epsF;
                const yp = evalStressStrain(state.material, yFrac, m);
                c.fillStyle = "#0f172a";
                c.font = "600 10px 'Segoe UI', sans-serif";
                c.textAlign = "left";
                const ypt = toPlot(yp.eps, m.sigmaY);
                const ylbl = rawPlot
                  ? `${state.material === "aluminum" ? "P0.2" : "Py"} ≈ ${((m.sigmaY * cur.A0) / 1000).toFixed(2)} kN`
                  : `${state.material === "aluminum" ? "σ0.2" : "σy"} ≈ ${m.sigmaY} MPa`;
                c.fillText(ylbl, mapX(ypt[0]) + 6, mapY(ypt[1]) - 6);
              }
              if (state.progress >= m.epsU / m.epsF) {
                c.fillStyle = "#b45309";
                c.font = "700 10px 'Segoe UI', sans-serif";
                c.textAlign = "center";
                const upt = toPlot(m.epsU, m.sigmaU);
                c.fillText(rawPlot ? `Pmax = ${((m.sigmaU * cur.A0) / 1000).toFixed(2)} kN` : `UTS = ${m.sigmaU} MPa`, mapX(upt[0]), mapY(upt[1]) - 10);
              }
            }
          }
        );
      }

      function updateUI() {
        Lab.saveRecords("tensile-utm", state.records);
        Lab.saveRecords("tensile-utm.elastic", state.elasticRecords);
        const cur = computeCurrent();
        const m = cur.m;

        container.querySelector("#valD0").textContent = `${state.d0.toFixed(1)} mm`;
        container.querySelector("#valL0").textContent = `${state.L0} mm`;
        container.querySelector("#valProg").textContent = `${(state.progress * 100).toFixed(2)}%`;
        rngProg.value = (state.progress * 100).toFixed(2);

        container.querySelector("#stageBadge").textContent = cur.stage;
        container.querySelector("#outLoad").textContent = `${U.fmt(cur.P_kN, 2)} kN`;
        container.querySelector("#outStress").textContent = `${U.fmt(cur.sigma, 1)} MPa`;
        container.querySelector("#outExt").textContent = `${U.fmt(cur.dL, 2)} mm`;
        container.querySelector("#outStrain").textContent = `${U.fmt(cur.eps, 4)}`;
        container.querySelector("#outUTS").textContent = `${m.sigmaU} MPa`;
        container.querySelector("#outE").textContent = `${(m.E / 1000).toFixed(0)} GPa${state.material === "castIron" ? " (initial)" : ""}`;

        const conceptEl = container.querySelector("#tensileConcept");
        if (state.material === "castIron") {
          conceptEl.innerHTML = `<strong>Brittle Material Insight:</strong> Grey Cast Iron fractures at only <em>ε<sub>f</sub> ≈ ${(m.epsF * 100).toFixed(2)}%</em>, perpendicular to the tensile axis, with no necking. Its σ–ε curve has <em>no straight portion</em> (graphite flakes act as micro-cracks), so E is reported as the <em>initial tangent modulus</em>.`;
        } else if (cur.necking > 0.05) {
          conceptEl.innerHTML = `<strong>Necking Insight:</strong> Beyond UTS, cross-sectional area drops faster than strain hardening can compensate—engineering stress falls even though <em>true stress</em> (<em>σ<sub>T</sub> = P / A<sub>inst</sub></em>) keeps rising!`;
        } else {
          conceptEl.innerHTML = `<strong>Elastic vs Plastic:</strong> Slope of the initial straight line gives Young's Modulus (<em>E = σ / ε</em>). Area under the curve represents <em>Toughness</em> (energy absorbed before fracture).`;
        }

        btnRun.textContent = state.running
          ? "⏸ Pause Pull"
          : state.progress >= 0.999
          ? "✓ Fractured (Reset to Re-run)"
          : "▶ Run Tensile Pull";
        btnRun.disabled = state.progress >= 0.999 && !state.running;
        const canElastic = isBelowYield(cur);
        btnRecordElastic.disabled = !canElastic;
        btnRecordElastic.title = canElastic
          ? "Log (P, ΔL) pair in the elastic region for least-squares E fit"
          : "Move slider into the elastic region below yield (0 < progress ≤ yield) to record an elastic point";
        container.querySelector("#btnRecordTensile").disabled = state.progress < 0.999;
        container.querySelector("#btnRecordTensile").title = state.progress < 0.999 ? "Pull to fracture first: Lf and df are measured on the broken specimen" : "";

        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        container.querySelector("#elasticCountBadge").textContent = `${state.elasticRecords.length} pts`;
        const elCols = ["Pt", "Material", "d₀ (mm)", "L₀ (mm)", "Load P (kN)", "Extension ΔL (mm)"];
        const elRows = state.elasticRecords.map((p, i) => [
          `#${i + 1}`,
          p.matName,
          p.d0.toFixed(1),
          p.L0,
          p.P_kN.toFixed(2),
          p.dL_mm.toFixed(3)
        ]);
        U.renderObservationTable(elasticTableWrap, elCols, elRows, "Pull slowly below yield and click '+ Record Elastic Point' (record 5–10 pairs to fit E by least squares).");

        const cols = ["Trial", "Material", "d₀ (mm)", "L₀ (mm)", "Py (kN)", "Pmax (kN)", "Lf (mm)", "df (mm)", "Yield σy (MPa)", "UTS σu (MPa)", "E (GPa)", "% Elong", "% RA"];
        const rows = state.records.filter((r) => r.Pmax !== undefined && r.Lf !== undefined).map((r, i) => [
          `#${i + 1}`,
          r.matName,
          r.d0.toFixed(1),
          r.L0,
          r.Py !== null ? r.Py.toFixed(2) : "—",
          r.Pmax.toFixed(2),
          r.Lf.toFixed(1),
          r.df.toFixed(2),
          r.sigmaY !== null ? r.sigmaY.toFixed(0) : "— (Brittle)",
          r.sigmaU.toFixed(0),
          (r.E / 1000).toFixed(0),
          `${r.elongPct.toFixed(1)}%`,
          `${r.raPct.toFixed(1)}%`
        ]);
        U.renderObservationTable(tableWrap, cols, rows, "Pull the specimen past yield / fracture and click '+ Record Specimen'.");
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cur = computeCurrent();
        const ref = latest && latest.Lf !== undefined ? latest : makeRecord(cur);
        const matchingElastic = state.elasticRecords.filter(
          (p) => p.material === ref.material && p.d0 === ref.d0 && p.L0 === ref.L0
        );
        const fit = fitElasticE(matchingElastic);
        const usedE = fit ? fit.E_MPa : ref.E;

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: [
            "Initial diameter d₀ & gauge length L₀",
            "5–10 elastic (P, ΔL) pairs below yield",
            "Yield & Peak Load Pmax (kN)",
            "Final length Lf & neck diameter df"
          ],
          calculated: ["Area A₀ & Af", "Young's Modulus E (least-squares fit)", "Yield Stress σy", "UTS (σu)", "% Elongation & % RA"],
          steps: [
            "Measure specimen diameter d₀ with vernier calipers and punch gauge marks at L₀.",
            "Pull slowly in the elastic zone below yield and click '+ Record Elastic Point' 5–10 times.",
            "Continue pulling until necking and fracture occur, then click '+ Record Specimen'.",
            "Fit the slope ΔP/ΔL of your elastic points by least squares to find E, and compute σy, σu, %El, and %RA."
          ],
          calcSteps: [
            {
              title: fit
                ? `Step 1: Young's Modulus (E) — Least-Squares Fit (${fit.n} elastic points)`
                : "Step 1: Original Area & Young's Modulus (E) from Elastic Reading",
              formula: fit
                ? "A₀ = (π/4)·d₀² ,  slope = (nΣΔL·P − ΣΔLΣP)/(nΣΔL² − (ΣΔL)²) ,  E = (slope × L₀) / A₀"
                : "A₀ = (π/4)·d₀² ,  E = (P/A₀) / (ΔL/L₀)" + (ref.material === "castIron" ? "  (cast iron: initial tangent)" : "  (record ≥2 elastic points for least-squares fit)"),
              subst: fit
                ? `A₀ = ${ref.A0.toFixed(2)} mm² | Fit slope (${fit.n} pts) = ${fit.slope_kN_mm.toFixed(2)} kN/mm ⇒ E = (${(fit.slope_kN_mm * 1000).toFixed(0)} × ${ref.L0}) / ${ref.A0.toFixed(2)} = ${(fit.E_MPa / 1000).toFixed(1)} GPa`
                : `A₀ = (π/4)×${ref.d0.toFixed(1)}² = ${ref.A0.toFixed(2)} mm² | Reading: P = ${ref.P_el.toFixed(2)} kN at ΔL = ${ref.dL_el.toFixed(3)} mm ⇒ E = ${(ref.E / 1000).toFixed(1)} GPa`
            },
            {
              title: "Step 2: Yield Stress (σy) & Ultimate Tensile Strength (UTS)",
              formula: ref.sigmaY !== null ? "σy = Py / A₀ ,  σu = Pmax / A₀" : "σu = Pmax / A₀ (Brittle: no distinct yield)",
              subst: ref.sigmaY !== null
                ? `σy = (${(ref.Py * 1000).toFixed(0)} N)/${ref.A0.toFixed(2)} mm² = ${ref.sigmaY.toFixed(1)} MPa | σu = (${(ref.Pmax * 1000).toFixed(0)} N)/${ref.A0.toFixed(2)} mm² = ${ref.sigmaU.toFixed(1)} MPa`
                : `σu = (${(ref.Pmax * 1000).toFixed(0)} N) / ${ref.A0.toFixed(2)} mm² = ${ref.sigmaU.toFixed(1)} MPa (Brittle)`
            },
            {
              title: "Step 3: Ductility (% Elongation & % Reduction in Area)",
              formula: "%El = [(Lf − L₀)/L₀]×100 ,  %RA = [(A₀ − Af)/A₀]×100",
              subst: `%El = [(${ref.Lf.toFixed(1)} − ${ref.L0})/${ref.L0}]×100 = ${ref.elongPct.toFixed(1)}% | Af = (π/4)×${ref.df.toFixed(2)}² = ${ref.Af.toFixed(1)} mm² ⇒ %RA = [(${ref.A0.toFixed(1)} − ${ref.Af.toFixed(1)})/${ref.A0.toFixed(1)}]×100 = ${ref.raPct.toFixed(1)}%`
            }
          ],
          summaryNote: `Results: ${ref.matName} | E = ${(usedE / 1000).toFixed(1)} GPa | σu = ${ref.sigmaU.toFixed(1)} MPa | %El = ${ref.elongPct.toFixed(1)}% (note: %El depends on gauge length — compare trials at different L₀)`,
          viva: {
            question: "Why does engineering stress decrease after UTS even though the material continues strain-hardening (true stress increases)?",
            options: [
              "Because localized necking reduces the actual cross-sectional area faster than strain hardening raises stress",
              "Because Young's modulus becomes negative",
              "Because the UTM motor reverses direction"
            ],
            correctIndex: 0,
            explanation: "Engineering stress divides load by the original area A₀; once necking starts, the instantaneous area drops rapidly so P = σ_true × A_inst decreases.",
            hint: "Think about the difference between engineering stress (P/A₀) and true stress (P/A_actual)."
          }
        });
      }

      function stepAnim(ts) {
        if (!state.running) return;
        if (!lastTs) lastTs = ts;
        const dt = (ts - lastTs) / 1000;
        lastTs = ts;
        state.progress = Math.min(1, state.progress + dt * 0.14);
        if (state.progress >= 1) {
          state.running = false;
        }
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

      container.querySelector("#btnNewSpec").addEventListener("click", () => {
        state.running = false;
        if (rafId) cancelAnimationFrame(rafId);
        state.progress = 0;
        updateUI();
      });

      container.querySelector("#selMat").addEventListener("change", (e) => {
        state.material = e.target.value;
        state.running = false;
        state.progress = 0;
        updateUI();
      });

      container.querySelector("#rngD0").addEventListener("input", (e) => {
        state.d0 = Number(e.target.value);
        updateUI();
      });

      container.querySelector("#rngL0").addEventListener("input", (e) => {
        state.L0 = Number(e.target.value);
        updateUI();
      });

      rngProg.addEventListener("input", (e) => {
        state.running = false;
        state.progress = Number(e.target.value) / 100;
        updateUI();
      });

      container.querySelector("#chkGhost").addEventListener("change", (e) => {
        state.showGhost = e.target.checked;
        draw();
      });

      btnRecordElastic.addEventListener("click", () => {
        const cur = computeCurrent();
        if (!isBelowYield(cur)) return;
        state.elasticRecords.push(makeElasticPoint(cur));
        updateUI();
      });

      container.querySelector("#btnRecordTensile").addEventListener("click", () => {
        if (state.progress < 0.999) return; // Lf and df can only be measured on the broken specimen
        const cur = computeCurrent();
        state.records.push(makeRecord(cur));
        updateUI();
      });

      container.querySelector("#btnExportTensile").addEventListener("click", () => {
        U.exportCSV(
          "som_exp1_tensile_test.csv",
          ["Trial", "Material", "d0_mm", "L0_mm", "P_elastic_kN", "dL_elastic_mm", "Py_kN", "Pmax_kN", "Lf_mm", "df_mm", "Yield_MPa", "UTS_MPa", "E_GPa", "Elong_pct", "RA_pct"],
          state.records.filter((r) => r.Lf !== undefined).map((r, i) => [i + 1, r.matName, r.d0, r.L0, r.P_el.toFixed(2), r.dL_el.toFixed(3), r.Py !== null ? r.Py.toFixed(2) : "Brittle", r.Pmax.toFixed(2), r.Lf.toFixed(1), r.df.toFixed(2), r.sigmaY !== null ? r.sigmaY.toFixed(1) : "Brittle", r.sigmaU.toFixed(1), (r.E / 1000).toFixed(1), r.elongPct.toFixed(1), r.raPct.toFixed(1)])
        );
      });

      container.querySelector("#btnClearTensile").addEventListener("click", () => {
        state.records = [];
        state.elasticRecords = [];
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
          container.querySelector("#selMat").value = state.material;
          container.querySelector("#rngD0").value = state.d0;
          container.querySelector("#rngL0").value = state.L0;
          container.querySelector("#chkGhost").checked = true;
          updateUI();
        }
      };
    }
  });
})();
