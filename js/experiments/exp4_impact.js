(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const IMPACT_CASES = {
    steelWarm: {
      name: "Mild Steel (25°C — Room Temp)",
      charpyJ: 148,
      izodJ: 98,
      fracture: "Fibrous / Ductile (Bent & Torn)",
      color: "#0284c7",
      shatter: false
    },
    steelCold: {
      name: "Mild Steel (−40°C — Sub-Zero)",
      charpyJ: 24,
      izodJ: 18,
      fracture: "Crystalline / Brittle (DBTT!)",
      color: "#4f46e5",
      shatter: true
    },
    brass: {
      name: "Brass (25°C)",
      charpyJ: 58,
      izodJ: 42,
      fracture: "Semi-Ductile",
      color: "#d97706",
      shatter: false
    },
    aluminum: {
      name: "Aluminum 6061 (25°C)",
      charpyJ: 34,
      izodJ: 26,
      fracture: "Moderately Ductile",
      color: "#059669",
      shatter: false
    },
    castIron: {
      name: "Grey Cast Iron (25°C)",
      charpyJ: 8,
      izodJ: 6,
      fracture: "Flat Brittle Shatter",
      color: "#e11d48",
      shatter: true
    }
  };

  Lab.registerExperiment({
    id: "impact-test",
    order: 4,
    shortTitle: "Impact Test (Charpy / Izod)",
    title: "Charpy & Izod Impact Toughness Test",
    category: "Material Testing",
    summary:
      "Latch and release a heavy pendulum hammer to strike V-notched specimens in Charpy or Izod mode. Measure follow-through angle β, energy absorbed, and Ductile-to-Brittle Transition (DBTT).",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To determine the impact toughness (energy absorbed before fracture) of notched specimens using Charpy and Izod pendulum impact tests.</p>
      <h4>Charpy vs Izod</h4>
      <ul>
        <li><strong>Charpy Test:</strong> Specimen (10×10×55 mm, 2 mm V-notch) rests horizontally as a <em>simply supported beam</em>; striker hits the face <strong>opposite</strong> the notch. Initial Energy <em>E₀ = 300 J</em> (α = 140°).</li>
        <li><strong>Izod Test:</strong> Specimen (10×10×75 mm) is clamped vertically as a <em>cantilever</em>; striker hits the <strong>same side</strong> as the V-notch. Initial Energy <em>E₀ = 168 J</em> (α = 90°).</li>
      </ul>
      <div class="formula-box">Absorbed Energy: U = E₀ − E_rem − E_friction = W·R·(cos β − cos α) − Ef</div>
      <div class="formula-box">Impact Strength (Notch Toughness) = U / A_notch &nbsp;&nbsp;(A_notch = 10 × 8 = 80 mm²)</div>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 1757 (Part 1): 2020</strong> — Metallic Materials: Charpy Pendulum Impact Test (4th Revision).</li>
        <li><strong>IS 1598: 2024</strong> — Izod Impact Test of Metals — Method of Test (2nd Revision).</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Select test mode (Charpy or Izod) and specimen condition (including −40°C Mild Steel to observe DBTT).</li>
        <li>Click <strong>1. Latch Pendulum</strong> to raise the hammer to release angle α and reset the drag pointer.</li>
        <li>Click <strong>2. Release Hammer!</strong> to swing through bottom dead center, fracture the specimen, and read follow-through angle β.</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        mode: "charpy",
        specimen: "steelWarm",
        frictionJ: 2.0,
        phase: "latched", // latched | swinging | done
        angleDeg: 140,
        peakBetaDeg: 0,
        broken: false,
        records: Lab.loadRecords("impact-test")
      });

      let state = defaultState();
      let rafId = null;
      let swingT = 0;

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>Pendulum Impact Testing Machine</h3>
              <span class="exp-badge" id="impStatusBadge">Latched at α</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="impactCanvas" width="760" height="460"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-secondary" id="btnLatchImp">1. Latch Pendulum &amp; Load Specimen</button>
                <button class="btn btn-sm btn-rose" id="btnReleaseImp">2. Release Hammer!</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordImp">＋ Record Impact Trial</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Test Setup &amp; Energy Dial Readouts</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Impact Method &amp; Specimen</div>
                <div class="seg-tabs" style="margin-bottom:10px;">
                  <button class="seg-tab active" id="tabCharpy">Charpy (300 J)</button>
                  <button class="seg-tab" id="tabIzod">Izod (168 J)</button>
                </div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selImpSpec">Specimen Material &amp; Temperature</label>
                  <select id="selImpSpec">
                    <option value="steelWarm">Mild Steel @ 25°C (Ductile)</option>
                    <option value="steelCold">Mild Steel @ −40°C (Brittle Transition!)</option>
                    <option value="brass">Brass @ 25°C</option>
                    <option value="aluminum">Aluminum 6061 @ 25°C</option>
                    <option value="castIron">Grey Cast Iron @ 25°C</option>
                  </select>
                </div>
                <div class="slider-row">
                  <div class="slider-label"><span>Windage / Bearing Loss (Ef)</span><span class="slider-val" id="valImpFric">2.0 J</span></div>
                  <input type="range" id="rngImpFric" min="0" max="6" step="0.5" value="2" />
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card"><span class="readout-label">Initial Energy (E₀)</span><span class="readout-value" id="outImpE0">300.0 J</span></div>
                <div class="readout-card"><span class="readout-label">Release Angle (α)</span><span class="readout-value" id="outImpAlpha">140.0°</span></div>
                <div class="readout-card highlight"><span class="readout-label">Follow-Through (β)</span><span class="readout-value" id="outImpBeta">—</span></div>
                <div class="readout-card ok"><span class="readout-label">Absorbed Energy (U)</span><span class="readout-value" id="outImpU">—</span></div>
                <div class="readout-card warn"><span class="readout-label">Impact Strength (U/A)</span><span class="readout-value calc-answer" id="outImpStr">—</span></div>
                <div class="readout-card indigo"><span class="readout-label">Fracture Appearance</span><span class="readout-value" id="outImpFrac" style="font-size:0.82rem;">—</span></div>
              </div>

              <div class="concept-box" id="impConcept">
                <strong>DBTT Insight:</strong> Try testing <em>Mild Steel at 25°C</em> and then at <em>−40°C</em>! BCC metals like mild steel undergo a dramatic Ductile-to-Brittle Transition at low temperatures, absorbing far less impact energy.
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportImp">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearImp">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="impTableWrap"></div>
          </div>
          <div id="impGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#impactCanvas");
      const ctx = U.setupCanvas(canvas, 760, 460);
      const tableWrap = container.querySelector("#impTableWrap");
      const guideWrap = container.querySelector("#impGuideWrap");

      function getConfig() {
        const isCharpy = state.mode === "charpy";
        const E0 = isCharpy ? 300 : 168;
        const alphaDeg = isCharpy ? 140 : 90;
        const spec = Lab.studentize("imp." + state.specimen, IMPACT_CASES[state.specimen], { charpyJ: 0.08, izodJ: 0.08 });
        const U_abs = Lab.roundTo(isCharpy ? spec.charpyJ : spec.izodJ, 0.5); // energy scale read to 0.5 J
        // E_rem = W*R*(1 - cos(beta)) = E0 - U_abs - frictionJ
        // E0 = W*R*(1 - cos(alpha)) => cos(beta) = 1 - ((E0 - U_abs - frictionJ) / E0) * (1 - cos(alpha))
        const alphaRad = U.degToRad(alphaDeg);
        const remRatio = Math.max(0.02, (E0 - U_abs - state.frictionJ) / E0);
        const cosBeta = 1 - remRatio * (1 - Math.cos(alphaRad));
        const betaDeg = U.radToDeg(Math.acos(Math.max(-1, Math.min(1, cosBeta))));
        const A_notch = 80; // 10mm x 8mm
        const strength = U_abs / (A_notch * 1e-6) / 1000; // kJ/m^2
        return { isCharpy, E0, alphaDeg, betaDeg, U_abs, spec, A_notch, strength };
      }

      function draw() {
        const W = 760, H = 460;
        U.clearCanvas(ctx, W, H);
        const cfg = getConfig();

        // Pendulum Rig (pivot lowered to py=200, armL=148 so α=140° stays inside canvas and striker hits specimen at y=348)
        const px = 285, py = 200, armL = 148;

        ctx.save();
        // A-frame column & base
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(105, 378, 360, 26);
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.moveTo(255, 378);
        ctx.lineTo(278, 190);
        ctx.lineTo(298, 190);
        ctx.lineTo(320, 378);
        ctx.closePath();
        ctx.fill();

        // Anvil / Vise & Specimen at bottom (y ~ 348)
        if (cfg.isCharpy) {
          ctx.fillStyle = "#475569";
          ctx.fillRect(250, 353, 24, 25);
          ctx.fillRect(298, 353, 24, 25);
        } else {
          // Izod vertical clamping vise
          ctx.fillStyle = "#475569";
          ctx.fillRect(262, 356, 46, 22);
        }

        // Specimen bar
        ctx.fillStyle = cfg.spec.color;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.5;
        if (!state.broken) {
          if (cfg.isCharpy) {
            ctx.fillRect(256, 343, 58, 10);
            ctx.strokeRect(256, 343, 58, 10);
            // V-notch on top/back face
            ctx.fillStyle = "#f8fafc";
            ctx.beginPath();
            ctx.moveTo(282, 343);
            ctx.lineTo(285, 347);
            ctx.lineTo(288, 343);
            ctx.fill();
          } else {
            // Vertical Izod cantilever with V-notch on left (striker) face
            ctx.fillRect(280, 326, 10, 44);
            ctx.strokeRect(280, 326, 10, 44);
            ctx.fillStyle = "#f8fafc";
            ctx.beginPath();
            ctx.moveTo(280, 352);
            ctx.lineTo(284, 354);
            ctx.lineTo(280, 356);
            ctx.fill();
          }
        } else if (cfg.isCharpy) {
          // Broken Charpy halves
          ctx.save();
          ctx.translate(262, 347);
          ctx.rotate(cfg.spec.shatter ? -0.45 : -0.2);
          ctx.fillRect(-14, -5, 26, 10);
          ctx.restore();

          ctx.save();
          ctx.translate(312, 345);
          ctx.rotate(cfg.spec.shatter ? 0.55 : 0.25);
          ctx.fillRect(-12, -5, 26, 10);
          ctx.restore();
        } else {
          // Izod: clamped lower stub + snapped/bent top fragment
          ctx.fillRect(280, 355, 10, 20);
          ctx.strokeRect(280, 355, 10, 20);
          ctx.save();
          ctx.translate(302, 344);
          ctx.rotate(cfg.spec.shatter ? 0.65 : 0.35);
          ctx.fillRect(-5, -14, 10, 24);
          ctx.restore();
        }

        // Angle arc guide
        ctx.strokeStyle = "#cbd5e1";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(px, py, armL, Math.PI / 2 - U.degToRad(cfg.alphaDeg), Math.PI / 2 + U.degToRad(cfg.alphaDeg));
        ctx.stroke();
        ctx.setLineDash([]);

        // Left release is screen angle PI/2 + alpha, right follow-through is PI/2 - beta
        const screenAng = state.phase === "latched"
          ? Math.PI / 2 + U.degToRad(cfg.alphaDeg)
          : Math.PI / 2 - U.degToRad(state.angleDeg);

        const hx = px + armL * Math.cos(screenAng);
        const hy = py + armL * Math.sin(screenAng);

        // Rod
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        // Heavy Hammer Head
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(screenAng - Math.PI / 2);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-18, -14, 36, 28, 6);
        ctx.fill();
        ctx.fillStyle = "#e11d48";
        ctx.fillRect(14, -6, 6, 12); // striker edge
        ctx.restore();

        // Pivot & Analog Energy Dial at Pivot
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Drag pointer showing peak beta
        if (state.phase === "done") {
          const betaScreen = Math.PI / 2 - U.degToRad(cfg.betaDeg);
          ctx.strokeStyle = "#e11d48";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + 29 * Math.cos(betaScreen), py + 29 * Math.sin(betaScreen));
          ctx.stroke();
          U.drawBadge(ctx, `β = ${cfg.betaDeg.toFixed(1)}°`, px + 76, py - 10, "#e11d48", "#fff");
        }
        U.drawBadge(ctx, `α = ${cfg.alphaDeg}°`, px - 86, py - 10, "#334155", "#fff");

        // Right panel inside canvas: Specimen Close-Up & Energy Bar (x: 500..740)
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(495, 22, 245, 412, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#0f172a";
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(cfg.isCharpy ? "Charpy Specimen Setup" : "Izod Specimen Setup", 617, 45);

        // Schematic of notch & striker direction
        ctx.fillStyle = "#e2e8f0";
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.5;
        if (cfg.isCharpy) {
          ctx.fillRect(548, 86, 138, 28);
          ctx.strokeRect(548, 86, 138, 28);
          // V notch on top
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.moveTo(611, 86);
          ctx.lineTo(617, 96);
          ctx.lineTo(623, 86);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          U.drawArrow(ctx, 617, 145, 617, 118, "#e11d48", 3, 8);
          ctx.fillStyle = "#e11d48";
          ctx.font = "700 10.5px 'Segoe UI', sans-serif";
          ctx.fillText("Striker hits OPPOSITE notch", 617, 160);
        } else {
          ctx.fillRect(603, 66, 28, 100);
          ctx.strokeRect(603, 66, 28, 100);
          ctx.fillStyle = "#475569";
          ctx.fillRect(585, 122, 64, 44);
          // V notch on left face
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.moveTo(603, 110);
          ctx.lineTo(612, 115);
          ctx.lineTo(603, 120);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          U.drawArrow(ctx, 558, 92, 599, 92, "#e11d48", 3, 8);
          ctx.fillStyle = "#e11d48";
          ctx.font = "700 10.5px 'Segoe UI', sans-serif";
          ctx.fillText("Striker hits NOTCH side", 617, 182);
        }

        // Energy Breakdown Bar
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 11.5px 'Segoe UI', sans-serif";
        ctx.fillText("Energy Balance (Joules)", 617, 218);

        const barX = 525, barY = 236, barW = 184, barH = 26;
        const absW = state.phase === "done" ? (cfg.U_abs / cfg.E0) * barW : 0;
        const fricW = state.phase === "done" ? (state.frictionJ / cfg.E0) * barW : 0;
        const remW = Math.max(0, barW - absW - fricW);

        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(barX, barY, barW, barH);
        if (state.phase === "done") {
          ctx.fillStyle = cfg.spec.color;
          ctx.fillRect(barX, barY, absW, barH);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(barX + absW, barY, fricW, barH);
          ctx.fillStyle = "#cbd5e1";
          ctx.fillRect(barX + absW + fricW, barY, remW, barH);
        }
        ctx.strokeStyle = "#334155";
        ctx.strokeRect(barX, barY, barW, barH);

        ctx.textAlign = "left";
        ctx.font = "600 11px 'Segoe UI', sans-serif";
        ctx.fillStyle = cfg.spec.color;
        ctx.fillText(`■ Absorbed (U): ${state.phase === "done" ? cfg.U_abs + " J" : "Pending"}`, 525, 290);
        ctx.fillStyle = "#64748b";
        ctx.fillText(`■ Friction Loss (Ef): ${state.frictionJ.toFixed(1)} J`, 525, 312);
        ctx.fillStyle = "#334155";
        ctx.fillText(`■ Remaining (Erem): ${state.phase === "done" ? (cfg.E0 - cfg.U_abs - state.frictionJ).toFixed(1) + " J" : "—"}`, 525, 334);

        ctx.fillStyle = "#0f172a";
        ctx.font = "700 11px 'Segoe UI', sans-serif";
        ctx.fillText("Fracture Morphology:", 525, 372);
        ctx.fillStyle = cfg.spec.shatter ? "#e11d48" : "#059669";
        ctx.font = "700 11px 'Segoe UI', sans-serif";
        ctx.fillText(state.phase === "done" ? cfg.spec.fracture : "Release hammer to inspect", 525, 392);
        ctx.restore();
      }

      function updateUI() {
        Lab.saveRecords("impact-test", state.records);
        const cfg = getConfig();
        container.querySelector("#tabCharpy").classList.toggle("active", state.mode === "charpy");
        container.querySelector("#tabIzod").classList.toggle("active", state.mode === "izod");
        container.querySelector("#valImpFric").textContent = `${state.frictionJ.toFixed(1)} J`;

        container.querySelector("#outImpE0").textContent = `${cfg.E0.toFixed(1)} J`;
        container.querySelector("#outImpAlpha").textContent = `${cfg.alphaDeg.toFixed(1)}°`;
        container.querySelector("#outImpBeta").textContent = state.phase === "done" ? `${cfg.betaDeg.toFixed(1)}°` : "—";
        container.querySelector("#outImpU").textContent = state.phase === "done" ? `${cfg.U_abs.toFixed(1)} J` : "—";
        container.querySelector("#outImpStr").textContent = state.phase === "done" ? `${cfg.strength.toFixed(0)} kJ/m²` : "—";
        container.querySelector("#outImpFrac").textContent = state.phase === "done" ? cfg.spec.fracture : "Not tested yet";

        container.querySelector("#impStatusBadge").textContent =
          state.phase === "latched" ? `Latched at α = ${cfg.alphaDeg}°` : state.phase === "swinging" ? "Pendulum Swinging..." : `Fractured (U = ${cfg.U_abs} J)`;

        container.querySelector("#btnReleaseImp").disabled = state.phase !== "latched";
        container.querySelector("#btnRecordImp").disabled = state.phase !== "done";

        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Test", "Specimen", "E₀ (J)", "α (deg)", "β (deg)", "Ef (J)", "Absorbed U (J)", "Strength (kJ/m²)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.modeName,
          r.specName,
          r.E0,
          r.alphaDeg,
          r.betaDeg.toFixed(1),
          r.frictionJ.toFixed(1),
          r.U_abs.toFixed(1),
          r.strength.toFixed(0)
        ]);
        U.renderObservationTable(tableWrap, cols, rows, "Latch and release the pendulum to break a specimen, then click '+ Record Impact Trial'.");
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const cfg = getConfig();
        const ref = latest || {
          modeName: cfg.isCharpy ? "Charpy" : "Izod",
          specName: cfg.spec.name,
          E0: cfg.E0,
          alphaDeg: cfg.alphaDeg,
          betaDeg: cfg.betaDeg,
          frictionJ: state.frictionJ,
          U_abs: cfg.U_abs,
          strength: cfg.strength
        };

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: ["Initial angle α & Energy E₀", "Friction loss Ef", "Follow-through angle β", "Notch cross-section A_notch (80 mm²)"],
          calculated: ["Remaining Energy E_rem", "Absorbed Energy U (J)", "Impact Strength (kJ/m²)"],
          steps: [
            "Select Charpy (simply supported) or Izod (cantilever) and mount the V-notched specimen.",
            "Click '1. Latch Pendulum' to lock the hammer at initial release angle α.",
            "Click '2. Release Hammer!' and observe the follow-through angle β indicated by the red drag pointer.",
            "Test Mild Steel at both 25°C and −40°C to observe the Ductile-to-Brittle Transition."
          ],
          calcSteps: [
            {
              title: "Step 1: Remaining Energy after Fracture",
              formula: "E_rem = E₀ × (1 − cos β) / (1 − cos α)",
              subst: `E_rem = ${ref.E0} × (1 − cos ${ref.betaDeg.toFixed(1)}°) / (1 − cos ${ref.alphaDeg}°) = ${(ref.E0 - ref.U_abs - ref.frictionJ).toFixed(1)} J`
            },
            {
              title: "Step 2: Energy Absorbed by Specimen (U)",
              formula: "U = E₀ − E_rem − Ef",
              subst: `U = ${ref.E0} − ${(ref.E0 - ref.U_abs - ref.frictionJ).toFixed(1)} − ${ref.frictionJ.toFixed(1)} = ${ref.U_abs.toFixed(1)} J`
            },
            {
              title: "Step 3: Notch Impact Strength",
              formula: "Impact Strength = (U / 1000) / A_notch  (A_notch = 10 × 8 = 80 mm²)",
              subst: `Strength = ${(ref.U_abs / 1000).toFixed(4)} kJ / (80 × 10⁻⁶ m²) = ${ref.strength.toFixed(0)} kJ/m²`
            }
          ],
          viva: {
            question: "What does a higher follow-through angle β on the dial indicate?",
            options: [
              "Lower energy absorbed (more brittle specimen)",
              "Higher energy absorbed (tougher specimen)",
              "Zero friction in the machine"
            ],
            correctIndex: 0,
            explanation: "If the pendulum swings high after impact (large β), very little energy was needed to break the specimen—typical of brittle materials.",
            hint: "Think about conservation of energy: U = E₀ − E_remaining."
          }
        });
      }

      function animateSwing() {
        if (state.phase !== "swinging") return;
        const cfg = getConfig();
        swingT += 0.032;
        if (swingT >= 1) {
          state.phase = "done";
          state.angleDeg = cfg.betaDeg;
          state.broken = true;
          updateUI();
          return;
        }
        // Smooth ease from -alphaDeg through 0 (at t=0.52) to +betaDeg
        const split = 0.52;
        if (swingT < split) {
          const p = swingT / split;
          state.angleDeg = -cfg.alphaDeg * Math.cos((p * Math.PI) / 2);
        } else {
          state.broken = true;
          const p = (swingT - split) / (1 - split);
          state.angleDeg = cfg.betaDeg * Math.sin((p * Math.PI) / 2);
        }
        draw();
        rafId = requestAnimationFrame(animateSwing);
      }

      function latchSpecimen() {
        if (rafId) cancelAnimationFrame(rafId);
        const cfg = getConfig();
        state.phase = "latched";
        state.broken = false;
        state.angleDeg = -cfg.alphaDeg;
        updateUI();
      }

      container.querySelector("#btnLatchImp").addEventListener("click", latchSpecimen);
      container.querySelector("#btnReleaseImp").addEventListener("click", () => {
        if (state.phase !== "latched") return;
        state.phase = "swinging";
        swingT = 0;
        updateUI();
        rafId = requestAnimationFrame(animateSwing);
      });

      container.querySelector("#tabCharpy").addEventListener("click", () => {
        state.mode = "charpy";
        latchSpecimen();
      });
      container.querySelector("#tabIzod").addEventListener("click", () => {
        state.mode = "izod";
        latchSpecimen();
      });
      container.querySelector("#selImpSpec").addEventListener("change", (e) => {
        state.specimen = e.target.value;
        latchSpecimen();
      });
      container.querySelector("#rngImpFric").addEventListener("input", (e) => {
        state.frictionJ = Number(e.target.value);
        if (state.phase === "done") {
          state.angleDeg = getConfig().betaDeg;
        }
        updateUI();
      });

      container.querySelector("#btnRecordImp").addEventListener("click", () => {
        if (state.phase !== "done") return;
        const cfg = getConfig();
        state.records.push({
          modeName: cfg.isCharpy ? "Charpy" : "Izod",
          specName: cfg.spec.name,
          E0: cfg.E0,
          alphaDeg: cfg.alphaDeg,
          betaDeg: cfg.betaDeg,
          frictionJ: state.frictionJ,
          U_abs: cfg.U_abs,
          strength: cfg.strength
        });
        updateUI();
      });

      container.querySelector("#btnExportImp").addEventListener("click", () => {
        U.exportCSV(
          "som_exp4_impact_test.csv",
          ["Trial", "Method", "Specimen", "E0_J", "Alpha_deg", "Beta_deg", "Friction_J", "Absorbed_J", "Strength_kJ_m2"],
          state.records.map((r, i) => [i + 1, r.modeName, r.specName, r.E0, r.alphaDeg, r.betaDeg.toFixed(1), r.frictionJ.toFixed(1), r.U_abs.toFixed(1), r.strength.toFixed(0)])
        );
      });

      container.querySelector("#btnClearImp").addEventListener("click", () => {
        state.records = [];
        updateUI();
      });

      latchSpecimen();

      return {
        cleanup() {
          if (rafId) cancelAnimationFrame(rafId);
        },
        reset() {
          if (rafId) cancelAnimationFrame(rafId);
          state = defaultState();
          container.querySelector("#selImpSpec").value = state.specimen;
          container.querySelector("#rngImpFric").value = state.frictionJ;
          latchSpecimen();
        }
      };
    }
  });
})();
