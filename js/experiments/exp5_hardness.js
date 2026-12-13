(function () {
  const Lab = window.SOMLab;
  const U = Lab.utils;

  const HARD_MATS = {
    toolSteel: { name: "Hardened Tool Steel", bhn: 440, hrc: 46, hrb: null, loadBrinell: 3000, fill: "#475569" },
    mildSteel: { name: "Mild Steel", bhn: 135, hrc: null, hrb: 75, loadBrinell: 3000, fill: "#94a3b8" },
    brass: { name: "Cartridge Brass", bhn: 85, hrc: null, hrb: 48, loadBrinell: 1000, fill: "#eab308" },
    aluminum: { name: "Aluminum 6061-T6", bhn: 95, hrc: null, hrb: 60, loadBrinell: 1000, fill: "#cbd5e1" } // same temper as the tensile test
  };

  function solveBrinellDiameter(P, D, bhn) {
    // BHN = 2P / (pi * D * (D - sqrt(D^2 - d^2)))
    const term = D - (2 * P) / (Math.PI * D * bhn);
    const val = D * D - term * term;
    return val > 0 ? Math.sqrt(val) : D * 0.6;
  }

  Lab.registerExperiment({
    id: "hardness-test",
    order: 5,
    shortTitle: "Hardness (Brinell / Rockwell)",
    title: "Brinell & Rockwell Hardness Testing",
    category: "Material Testing",
    summary:
      "Perform indentation hardness testing step-by-step: apply Minor Load → Major Load → Dwell → Release, inspect the optical microscope indentation diameter, and read BHN / HRC / HRB.",
    theoryHTML: `
      <h4>Aim</h4>
      <p>To determine the Brinell Hardness Number (BHN / HBW) and Rockwell Hardness Number (HRB / HRC) of metallic specimens.</p>
      <h4>Formulas</h4>
      <div class="formula-box">Brinell: HBW = (2 × P) / [π × D × (D − √(D² − d²))] &nbsp;&nbsp;(P in kgf, D = 10 mm)</div>
      <div class="formula-box">Rockwell C (150 kgf, Diamond Cone): HRC = 100 − (h / 0.002 mm)</div>
      <div class="formula-box">Rockwell B (100 kgf, 1/16" Steel Ball): HRB = 130 − (h / 0.002 mm)</div>
      <div class="formula-box">Empirical UTS Correlation (Steels): σu ≈ 3.45 × BHN (MPa)</div>
      <h4>Relevant Standards</h4>
      <ul>
        <li><strong>IS 1500 (Part 1): 2019</strong> (reviewed 2024) — Metallic Materials: Brinell Hardness Test (5th Revision).</li>
        <li><strong>IS 1586 (Part 1): 2025</strong> — Metallic Materials: Rockwell Hardness Test — Scales A, B, C (6th Revision).</li>
      </ul>
      <h4>Procedure</h4>
      <ol>
        <li>Choose <strong>Brinell</strong> (optical diameter measurement) or <strong>Rockwell</strong> (differential depth dial).</li>
        <li>Follow the sequential lever steps: <strong>Minor Load → Major Load → Release &amp; Measure</strong>.</li>
        <li>Verify that Brinell indentation diameter falls in the valid range <em>0.24 D ≤ d ≤ 0.60 D</em>.</li>
      </ol>
    `,
    mount(container) {
      const defaultState = () => ({
        method: "brinell", // brinell | rockwell
        material: "mildSteel",
        ballD: 10,
        brinellLoad: 3000,
        rockScale: "HRB", // HRB | HRC
        step: 0, // 0: Ready, 1: Minor/Contact, 2: Major Applied, 3: Released & Measured
        records: Lab.loadRecords("hardness-test")
      });

      let state = defaultState();

      container.innerHTML = `
        <div class="lab-grid">
          <div class="panel">
            <div class="panel-header">
              <h3>Hardness Tester, Indenter Cross-Section &amp; Microscope / Dial</h3>
              <span class="exp-badge" id="hardStepBadge">Step 0: Specimen Mounted</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="hardCanvas" width="760" height="455"></canvas>
            </div>
            <div class="canvas-toolbar">
              <div class="btn-row">
                <button class="btn btn-sm btn-secondary" id="btnHStep1">1. Apply Minor / Contact</button>
                <button class="btn btn-sm btn-primary" id="btnHStep2">2. Apply Major Load (Dwell)</button>
                <button class="btn btn-sm btn-amber" id="btnHStep3">3. Release &amp; Measure</button>
                <button class="btn btn-sm btn-secondary" id="btnHReset">↺ Unload</button>
              </div>
              <button class="btn btn-sm btn-emerald" id="btnRecordHard">＋ Record Hardness</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Machine Setup &amp; Hardness Readouts</h3>
            </div>
            <div class="panel-body control-stack">
              <div class="control-group">
                <div class="control-group-title">Testing Method</div>
                <div class="seg-tabs" style="margin-bottom:10px;">
                  <button class="seg-tab active" id="tabBrinell">Brinell (HBW)</button>
                  <button class="seg-tab" id="tabRockwell">Rockwell (HRB / HRC)</button>
                </div>
                <div style="margin-bottom:10px;">
                  <label class="field-label" for="selHardMat">Specimen Material</label>
                  <select id="selHardMat">
                    <option value="mildSteel">Mild Steel (~135 HBW / 75 HRB)</option>
                    <option value="toolSteel">Hardened Tool Steel (~440 HBW / 46 HRC)</option>
                    <option value="brass">Cartridge Brass (~85 HBW / 48 HRB)</option>
                    <option value="aluminum">Aluminum 6061-T6 (~95 HBW / 60 HRB)</option>
                  </select>
                </div>

                <div id="brinellControls">
                  <label class="field-label" for="selBrinellLoad">Major Load P (with D = 10 mm ball)</label>
                  <select id="selBrinellLoad">
                    <option value="3000">3000 kgf (P/D² = 30 — Steel/Cast Iron)</option>
                    <option value="1000">1000 kgf (P/D² = 10 — Brass, Copper, Al alloys)</option>
                    <option value="500">500 kgf (P/D² = 5 — soft/annealed Al, Cu)</option>
                  </select>
                </div>

                <div id="rockwellControls" hidden>
                  <label class="field-label" for="selRockScale">Rockwell Scale</label>
                  <select id="selRockScale">
                    <option value="HRB">Scale B (HRB) — 100 kgf, 1/16" Steel Ball</option>
                    <option value="HRC">Scale C (HRC) — 150 kgf, 120° Diamond Cone</option>
                  </select>
                </div>
              </div>

              <div class="readout-grid">
                <div class="readout-card highlight"><span class="readout-label" id="lblH1">Ball Diameter (D)</span><span class="readout-value" id="outH1">10 mm</span></div>
                <div class="readout-card highlight"><span class="readout-label" id="lblH2">Indent Diameter (d)</span><span class="readout-value" id="outH2">—</span></div>
                <div class="readout-card ok"><span class="readout-label" id="lblH3">Hardness Number</span><span class="readout-value" id="outH3">—</span></div>
                <div class="readout-card warn"><span class="readout-label">Est. UTS (≈ 3.45×BHN)</span><span class="readout-value calc-answer" id="outH4">—</span></div>
              </div>

              <div class="status-banner info" id="hardStatusBanner">
                Follow steps 1 → 2 → 3 using the buttons below the machine view to conduct the indentation sequence!
              </div>
            </div>
          </div>
        </div>

        <div class="bottom-section">
          <div class="panel">
            <div class="panel-header">
              <h3>Observation Table</h3>
              <div class="toggle-group">
                <button class="btn btn-sm btn-secondary" id="btnExportHard">⬇ Export CSV</button>
                <button class="btn btn-sm btn-danger-outline" id="btnClearHard">Clear</button>
              </div>
            </div>
            <div class="table-scroll" id="hardTableWrap"></div>
          </div>
          <div id="hardGuideWrap"></div>
        </div>
      `;

      const canvas = container.querySelector("#hardCanvas");
      const ctx = U.setupCanvas(canvas, 760, 455);
      const tableWrap = container.querySelector("#hardTableWrap");
      const guideWrap = container.querySelector("#hardGuideWrap");

      function computeHardness() {
        const m = Lab.studentize("hard." + state.material, HARD_MATS[state.material], { bhn: 0.04, hrc: 0.04, hrb: 0.04 });
        const isSteel = state.material === "mildSteel" || state.material === "toolSteel";
        const estUTS = isSteel ? Math.round(3.45 * m.bhn) : null;
        if (state.method === "brinell") {
          // Microscope reading: least count 0.01 mm, ±0.5% reading scatter; HBW is then computed from d
          const dTrue = solveBrinellDiameter(state.brinellLoad, state.ballD, m.bhn);
          const d = Lab.roundTo(Lab.scatter(`hard.d|${state.material}|${state.brinellLoad}`, dTrue, 0.005), 0.01);
          const D = state.ballD;
          const hbw = (2 * state.brinellLoad) / (Math.PI * D * (D - Math.sqrt(D * D - d * d)));
          const ratio = d / state.ballD;
          const valid = ratio >= 0.24 && ratio <= 0.60;
          return {
            method: "brinell",
            m,
            d,
            ballD: state.ballD,
            ratio,
            valid,
            hardness: Math.round(hbw),
            unit: "HBW",
            estUTS: isSteel ? Math.round(3.45 * Math.round(hbw)) : null,
            load: state.brinellLoad
          };
        } else {
          // Rockwell
          const isC = state.rockScale === "HRC";
          let val = isC ? (m.hrc === null ? null : Lab.roundTo(m.hrc, 0.5)) : (m.hrb === null ? null : Lab.roundTo(m.hrb, 0.5));
          let scaleWarning = "";
          let offScale = false;
          if (isC && val === null) {
            offScale = true;
            val = Math.max(0, Math.round((m.hrb - 80) * 0.5));
            scaleWarning = `Specimen too soft (< 20 HRC, Off-Scale) — switch to HRB!`;
          } else if (!isC && val === null) {
            offScale = true;
            val = 100;
            scaleWarning = `Specimen too hard (> 100 HRB, Off-Scale) — switch to HRC!`;
          }
          const h_mm = isC ? (100 - val) * 0.002 : (130 - val) * 0.002;
          return {
            method: "rockwell",
            rockScale: state.rockScale,
            m,
            val,
            h_mm,
            offScale,
            scaleWarning,
            hardness: val,
            unit: state.rockScale,
            estUTS,
            load: isC ? 150 : 100
          };
        }
      }

      function draw() {
        const W = 760, H = 455;
        U.clearCanvas(ctx, W, H);
        const res = computeHardness();
        const m = res.m;

        // Left: Machine Anvil & Indenter Cross-Section (x: 24..370)
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(22, 20, 355, 415, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#0f172a";
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(state.method === "brinell" ? "Brinell Ball Indenter Cross-Section" : "Rockwell Indenter & Penetration Depth", 200, 44);

        // Specimen block
        const specTop = 270;
        ctx.fillStyle = m.fill;
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 1.8;
        ctx.fillRect(90, specTop, 220, 75);
        ctx.strokeRect(90, specTop, 220, 75);

        // Anvil base
        ctx.fillStyle = "#334155";
        ctx.fillRect(145, specTop + 75, 110, 55);
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(65, specTop + 130, 270, 18);

        // Indentation pocket (clipped strictly inside specimen block y >= specTop)
        const indentDepthPx = state.step === 0 ? 0 : state.step === 1 ? 6 : state.step === 2 ? 26 : 19;
        const indentHalfW = state.method === "brinell"
          ? Math.min(54, Math.max(10, (res.d / 10) * 54))
          : 24;

        if (state.step >= 1) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(90, specTop, 220, 75);
          ctx.clip();

          ctx.fillStyle = "#f8fbff";
          ctx.beginPath();
          if (state.method === "brinell" || state.rockScale === "HRB") {
            const R = state.method === "brinell" ? Math.max(indentHalfW, (indentHalfW * indentHalfW + indentDepthPx * indentDepthPx) / (2 * indentDepthPx)) : 26;
            const cyArc = specTop + indentDepthPx - R;
            ctx.arc(200, cyArc, R, 0, Math.PI * 2);
          } else {
            ctx.moveTo(200 - indentHalfW * 0.7, specTop);
            ctx.lineTo(200, specTop + indentDepthPx);
            ctx.lineTo(200 + indentHalfW * 0.7, specTop);
            ctx.closePath();
          }
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Indenter plunger position
        const indY = state.step === 0 ? 155 : state.step === 1 ? specTop + 6 : state.step === 2 ? specTop + 26 : 185;
        ctx.fillStyle = "#475569";
        ctx.fillRect(184, 72, 32, indY - 96);
        if (state.method === "brinell" || state.rockScale === "HRB") {
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.arc(200, indY - 22, 24, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 120 deg diamond cone
          ctx.fillStyle = "#38bdf8";
          ctx.beginPath();
          ctx.moveTo(182, indY - 24);
          ctx.lineTo(200, indY);
          ctx.lineTo(218, indY - 24);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        if (state.step === 2) {
          U.drawArrow(ctx, 200, 62, 200, 108, "#e11d48", 3, 9);
          U.drawBadge(ctx, `MAJOR LOAD: ${res.load} kgf`, 200, 56, "#e11d48", "#fff");
        } else if (state.step === 1) {
          U.drawBadge(ctx, state.method === "rockwell" ? "MINOR LOAD: 10 kgf (ZEROED)" : "PRE-CONTACT", 200, 74, "#0284c7", "#fff");
        }
        ctx.restore();

        // Right panel: Brinell Microscope OR Rockwell Dial Gauge (x: 395..740)
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(395, 20, 345, 415, 10);
        ctx.fill();
        ctx.stroke();

        const rx = 567, ry = 220;
        if (state.method === "brinell") {
          ctx.fillStyle = "#0f172a";
          ctx.font = "700 12px 'Segoe UI', sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Optical Brinell Microscope (20× Reticle)", rx, 44);

          // Microscope eyepiece circle
          ctx.fillStyle = m.fill;
          ctx.beginPath();
          ctx.arc(rx, ry, 118, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 4;
          ctx.stroke();

          // Indentation circle if step === 3
          if (state.step === 3) {
            const radPx = (res.d / 10) * 95;
            ctx.fillStyle = "rgba(15, 23, 42, 0.38)";
            ctx.beginPath();
            ctx.arc(rx, ry, radPx, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 2;
            ctx.stroke();

            U.drawDimensionLine(ctx, rx - radPx, ry + radPx + 18, rx + radPx, ry + radPx + 18, `d = ${res.d.toFixed(2)} mm`, "#0f172a");
          } else {
            U.drawBadge(ctx, state.step === 2 ? "Indenter Down (Release to Measure)" : "Waiting for Indentation", rx, ry, "#0f172a", "#fff");
          }

          // Millimeter reticle scale
          ctx.strokeStyle = "rgba(255,255,255,0.6)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx - 110, ry);
          ctx.lineTo(rx + 110, ry);
          ctx.moveTo(rx, ry - 110);
          ctx.lineTo(rx, ry + 110);
          ctx.stroke();
          for (let mm = -5; mm <= 5; mm++) {
            const tx = rx + mm * 19;
            ctx.beginPath();
            ctx.moveTo(tx, ry - 5);
            ctx.lineTo(tx, ry + 5);
            ctx.stroke();
          }
          ctx.fillStyle = "#0f172a";
          ctx.font = "700 12px 'Cascadia Code', monospace";
          ctx.fillText(state.step === 3 ? `HBW = ${res.hardness} (Load ${state.brinellLoad} kgf)` : "Complete steps 1 → 2 → 3", rx, 395);
        } else {
          ctx.fillStyle = "#0f172a";
          ctx.font = "700 12px 'Segoe UI', sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`Rockwell Dial Gauge (${state.rockScale})`, rx, 44);

          const shownVal = state.step === 3 ? res.hardness : 0;
          U.drawDialGauge(ctx, rx, ry - 10, 108, shownVal, 100, state.rockScale, state.rockScale, 0, true);

          ctx.fillStyle = res.scaleWarning ? "#e11d48" : "#065f46";
          ctx.font = "700 11.5px 'Segoe UI', sans-serif";
          ctx.fillText(
            state.step === 3
              ? res.scaleWarning || `Permanent Depth h = ${res.h_mm.toFixed(3)} mm`
              : "Apply Minor (1) → Major (2) → Release (3)",
            rx,
            385
          );
        }
        ctx.restore();
      }

      function updateUI() {
        Lab.saveRecords("hardness-test", state.records);
        const res = computeHardness();
        container.querySelector("#tabBrinell").classList.toggle("active", state.method === "brinell");
        container.querySelector("#tabRockwell").classList.toggle("active", state.method === "rockwell");
        container.querySelector("#brinellControls").hidden = state.method !== "brinell";
        container.querySelector("#rockwellControls").hidden = state.method !== "rockwell";

        const stepNames = [
          "Step 0: Specimen Mounted",
          "Step 1: Minor Load / Contact",
          "Step 2: Major Load Applied",
          "Step 3: Released & Measured"
        ];
        container.querySelector("#hardStepBadge").textContent = stepNames[state.step];

        container.querySelector("#btnHStep1").disabled = state.step !== 0;
        container.querySelector("#btnHStep2").disabled = state.step !== 1;
        container.querySelector("#btnHStep3").disabled = state.step !== 2;
        container.querySelector("#btnRecordHard").disabled = state.step !== 3;

        if (state.method === "brinell") {
          container.querySelector("#lblH1").textContent = "Ball Diameter (D)";
          container.querySelector("#outH1").textContent = `${state.ballD} mm`;
          container.querySelector("#lblH2").textContent = "Indent Diameter (d)";
          container.querySelector("#outH2").textContent = state.step === 3 ? `${res.d.toFixed(2)} mm` : "—";
          container.querySelector("#lblH3").textContent = "Brinell Hardness";
          container.querySelector("#outH3").textContent = state.step === 3 ? `${res.hardness} HBW` : "—";
          container.querySelector("#outH3").classList.add("calc-answer"); // Brinell number is calculated from d
        } else {
          container.querySelector("#lblH1").textContent = "Major Load";
          container.querySelector("#outH1").textContent = `${res.load} kgf`;
          container.querySelector("#lblH2").textContent = "Permanent Depth (h)";
          container.querySelector("#outH2").textContent = state.step === 3 ? `${res.h_mm.toFixed(3)} mm` : "—";
          container.querySelector("#lblH3").textContent = `Rockwell (${state.rockScale})`;
          container.querySelector("#outH3").classList.remove("calc-answer"); // Rockwell number is read directly from the dial
          container.querySelector("#outH3").textContent = state.step === 3
            ? res.offScale
              ? `Off-Scale`
              : `${res.hardness} ${state.rockScale}`
            : "—";
        }
        container.querySelector("#outH4").textContent =
          state.step === 3 ? (res.estUTS !== null ? `${res.estUTS} MPa` : "— (Steels only)") : "—";

        const banner = container.querySelector("#hardStatusBanner");
        if (state.step === 3 && state.method === "brinell" && !res.valid) {
          banner.className = "status-banner warn";
          banner.textContent = `Warning: d/D = ${res.ratio.toFixed(2)} is outside optimal 0.24–0.60 range! Adjust Major Load P for accurate HBW.`;
        } else if (state.step === 3 && state.method === "rockwell" && res.scaleWarning) {
          banner.className = "status-banner alert";
          banner.textContent = res.scaleWarning;
        } else {
          banner.className = state.step === 3 ? "status-banner ok" : "status-banner info";
          banner.textContent =
            state.step === 3
              ? `Test complete! Measured ${res.hardness} ${res.unit}. Record this trial into the observation table.`
              : "Operate the machine sequence (Steps 1 → 2 → 3) using the toolbar buttons under the apparatus.";
        }

        draw();
        renderTable();
        renderGuide();
      }

      function renderTable() {
        const cols = ["Trial", "Method", "Material", "Load (kgf)", "Indent / Depth", "Hardness", "Est. UTS (MPa)"];
        const rows = state.records.map((r, i) => [
          `#${i + 1}`,
          r.methodLabel,
          r.matName,
          r.load,
          r.measureStr,
          r.offScale ? "Off-Scale" : (Lab.student.studentMode && r.unit === "HBW" ? "(calculate)" : `${r.hardness} ${r.unit}`),
          r.estUTS !== null ? r.estUTS : "— (Non-steel)"
        ]);
        U.renderObservationTable(tableWrap, cols, rows);
      }

      function renderGuide() {
        const latest = state.records[state.records.length - 1];
        const res = computeHardness();
        const ref = latest || {
          method: state.method,
          rockScale: state.rockScale,
          matName: res.m.name,
          load: res.load,
          d: res.d,
          ballD: state.ballD,
          h_mm: res.h_mm,
          hardness: res.hardness,
          unit: res.unit,
          estUTS: res.estUTS,
          scaleWarning: res.scaleWarning
        };
        const isBrinell = ref.method === "brinell";

        U.renderStudentGuide(guideWrap, {
          isRecorded: Boolean(latest),
          trialLabel: latest ? `Trial #${state.records.length}` : "",
          measured: isBrinell
            ? ["Ball diameter D (10 mm)", "Major Load P (kgf)", "Microscope indent diameter d (mm)"]
            : ["Minor Load (10 kgf)", "Major Load (100 or 150 kgf)", "Permanent depth h (mm) / Dial reading"],
          calculated: [isBrinell ? "Brinell Number (HBW)" : "Rockwell Number (HRB/HRC)", "Estimated Tensile Strength (Steels)"],
          steps: [
            "Select Brinell or Rockwell mode and place the polished flat specimen on the anvil.",
            "Step 1: Bring indenter into contact (in Rockwell, apply 10 kgf minor load to zero the dial and eliminate surface roughness error).",
            "Step 2: Apply the Major Load and hold for dwell time.",
            "Step 3: Release Major Load and read indentation diameter (Brinell) or direct dial number (Rockwell)."
          ],
          calcSteps: isBrinell
            ? [
                {
                  title: "Step 1: Check d / D Ratio Validity",
                  formula: "0.24 ≤ (d / D) ≤ 0.60",
                  subst: `d / D = ${ref.d.toFixed(2)} / ${ref.ballD} = ${(ref.d / ref.ballD).toFixed(2)}`
                },
                {
                  title: "Step 2: Brinell Hardness Number (HBW)",
                  formula: "HBW = 2P / [π D (D − √(D² − d²))]",
                  subst: `HBW = (2 × ${ref.load}) / [π×${ref.ballD}×(${ref.ballD} − √(${ref.ballD}² − ${ref.d.toFixed(2)}²))] = ${ref.hardness}`
                },
                {
                  title: "Step 3: Empirical UTS Estimate (Steels Only)",
                  formula: "σu ≈ 3.45 × HBW (MPa, valid for carbon/alloy steels)",
                  subst: ref.estUTS !== null ? `σu ≈ 3.45 × ${ref.hardness} = ${ref.estUTS} MPa` : `Not applicable to ${ref.matName} (steel empirical rule)`
                }
              ]
            : [
                {
                  title: "Step 1: Rockwell Differential Depth Formula",
                  formula: ref.rockScale === "HRC" ? "HRC = 100 − (h / 0.002)" : "HRB = 130 − (h / 0.002)",
                  subst: `h = ${ref.h_mm.toFixed(3)} mm ⇒ ${ref.rockScale} = ${ref.hardness}`
                },
                {
                  title: "Step 2: Indenter Selection Rule",
                  formula: "HRC: 120° Diamond Cone (Hard) | HRB: 1/16\" Ball (Soft/Medium)",
                  subst: ref.scaleWarning || `Scale ${ref.rockScale} is appropriate for ${ref.matName}.`
                }
              ],
          viva: {
            question: "Why is a 10 kgf Minor Load applied first in the Rockwell hardness test?",
            options: [
              "To seat the indenter and eliminate surface roughness/backlash errors before zeroing",
              "To melt the top oxide layer",
              "To double the final hardness number"
            ],
            correctIndex: 0,
            explanation: "The minor load establishes a clean reference datum (zero position) after seating through minor surface imperfections.",
            hint: "Think about why Rockwell doesn't need an optical microscope like Brinell."
          }
        });
      }

      container.querySelector("#btnHStep1").addEventListener("click", () => { state.step = 1; updateUI(); });
      container.querySelector("#btnHStep2").addEventListener("click", () => { state.step = 2; updateUI(); });
      container.querySelector("#btnHStep3").addEventListener("click", () => { state.step = 3; updateUI(); });
      container.querySelector("#btnHReset").addEventListener("click", () => { state.step = 0; updateUI(); });

      container.querySelector("#tabBrinell").addEventListener("click", () => { state.method = "brinell"; state.step = 0; updateUI(); });
      container.querySelector("#tabRockwell").addEventListener("click", () => { state.method = "rockwell"; state.step = 0; updateUI(); });
      container.querySelector("#selHardMat").addEventListener("change", (e) => {
        state.material = e.target.value;
        state.brinellLoad = HARD_MATS[state.material].loadBrinell;
        container.querySelector("#selBrinellLoad").value = String(state.brinellLoad);
        state.step = 0;
        updateUI();
      });
      container.querySelector("#selBrinellLoad").addEventListener("change", (e) => {
        state.brinellLoad = Number(e.target.value);
        state.step = 0;
        updateUI();
      });
      container.querySelector("#selRockScale").addEventListener("change", (e) => {
        state.rockScale = e.target.value;
        state.step = 0;
        updateUI();
      });

      container.querySelector("#btnRecordHard").addEventListener("click", () => {
        if (state.step !== 3) return;
        const res = computeHardness();
        state.records.push({
          method: state.method,
          rockScale: state.rockScale,
          methodLabel: state.method === "brinell" ? "Brinell" : `Rockwell (${state.rockScale})`,
          matName: res.m.name,
          load: res.load,
          d: res.d,
          ballD: state.ballD,
          h_mm: res.h_mm,
          offScale: res.offScale,
          scaleWarning: res.scaleWarning,
          measureStr: state.method === "brinell" ? `d = ${res.d.toFixed(2)} mm` : `h = ${res.h_mm.toFixed(3)} mm`,
          hardness: res.hardness,
          unit: res.unit,
          estUTS: res.estUTS
        });
        updateUI();
      });

      container.querySelector("#btnExportHard").addEventListener("click", () => {
        U.exportCSV(
          "som_exp5_hardness_test.csv",
          ["Trial", "Method", "Material", "Load_kgf", "Measurement", "Hardness", "Unit", "Est_UTS_MPa"],
          state.records.map((r, i) => [i + 1, r.methodLabel, r.matName, r.load, r.measureStr, r.offScale ? "Off-Scale" : r.hardness, r.unit, r.estUTS ?? "N/A"])
        );
      });

      container.querySelector("#btnClearHard").addEventListener("click", () => {
        state.records = [];
        updateUI();
      });

      updateUI();

      return {
        reset() {
          state = defaultState();
          container.querySelector("#selHardMat").value = state.material;
          container.querySelector("#selBrinellLoad").value = String(state.brinellLoad);
          container.querySelector("#selRockScale").value = state.rockScale;
          updateUI();
        }
      };
    }
  });
})();
