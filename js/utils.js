(function () {
  const G = 9.81;

  // ---------- Student identity, per-student specimen data, saved readings ----------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };

  const student = Object.assign({ name: "", roll: "", studentMode: true, sharedData: false, batchCode: "", dataMode: "" }, LS.get("somlab.student", {}));
  if (!student.dataMode) {
    student.dataMode = student.sharedData ? ((student.batchCode || "").trim() ? "group" : "standard") : "individual";
  }
  // Answer-key mode (teacher.html): readings are neither loaded nor saved, and answers are never masked
  const keyState = { active: false };

  function saveStudent() { LS.set("somlab.student", student); }

  // FNV-1a string hash -> uniform number in [0, 1)
  function hash01(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    // one mulberry32 step for better mixing
    let t = (h + 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function rollKey() { return (student.roll || "").trim().toUpperCase(); }
  function specimenSeedKey() {
    if (student.dataMode === "standard") return "";
    if (student.dataMode === "group") return (student.batchCode || "").trim().toUpperCase();
    return student.sharedData ? (student.batchCode || "").trim().toUpperCase() : rollKey();
  }

  // ---------- Answer release: only the teacher can let students untick Student mode ----------
  // The teacher portal (teacher.html, kept off student computers) gives a short code that is valid
  // only for one specimen data set (group / class code, roll number, or textbook data) and only on one day.
  const REL_ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const TEACHER_SEED = "*ANY-DATA*";
  function dayStamp(d) {
    d = d || new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  }
  function releaseSeedLabel(seed) { return String(seed || "").trim().toUpperCase() || "TEXTBOOK"; }
  function releaseCode(seed, day) {
    const base = `SOMLAB-RELEASE|${seed === TEACHER_SEED ? seed : releaseSeedLabel(seed)}|${day || dayStamp()}`;
    let out = "";
    for (let i = 0; i < 6; i++) out += REL_ALPHA[Math.floor(hash01(base + "|" + i) * REL_ALPHA.length)];
    return out.slice(0, 3) + "-" + out.slice(3);
  }
  function teacherCode(day) { return releaseCode(TEACHER_SEED, day); }
  function normCode(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function releaseValid() {
    const r = student.release;
    if (!r || r.day !== dayStamp()) return false;
    return r.seed === TEACHER_SEED || r.seed === releaseSeedLabel(specimenSeedKey());
  }
  function tryRelease(code) {
    const c = normCode(code);
    const day = dayStamp();
    if (!c) return null;
    if (c === normCode(releaseCode(specimenSeedKey(), day))) {
      student.release = { seed: releaseSeedLabel(specimenSeedKey()), day };
      saveStudent();
      return "data";
    }
    if (c === normCode(teacherCode(day))) {
      student.release = { seed: TEACHER_SEED, day };
      saveStudent();
      return "teacher";
    }
    return null;
  }
  // Student mode can be off only while a valid release is in force (same data, same day)
  function enforceStudentMode() {
    if (!student.studentMode && !releaseValid()) {
      student.studentMode = true;
      saveStudent();
    }
  }
  enforceStudentMode();

  // Deterministic per-student (or shared-batch) variation: same seed always gives the same value.
  // Without a seed (no roll number, or shared mode with no batch code) the nominal (textbook) value is returned.
  function vary(key, base, pct) {
    const sk = specimenSeedKey();
    if (!Number.isFinite(base) || !sk) return base;
    const u = hash01(sk + "|" + key);
    return base * (1 + pct * (2 * u - 1));
  }

  // Small, repeatable reading scatter (instrument + operator error), keyed by the test configuration.
  function scatter(key, value, pct) {
    if (!Number.isFinite(value)) return value;
    const seed = (specimenSeedKey() || "NOMINAL") + "|reading|" + key;
    const u = hash01(seed);
    return value * (1 + pct * (2 * u - 1));
  }

  function roundTo(value, step) { return Math.round(value / step) * step; }

  const studentCache = new Map();
  // Returns a copy of a material record with selected numeric properties varied for this student/batch.
  function studentize(key, mat, spec) {
    const ck = specimenSeedKey() + "|" + key;
    if (studentCache.has(ck)) return studentCache.get(ck);
    const out = Object.assign({}, mat);
    Object.keys(spec || {}).forEach((prop) => {
      if (typeof mat[prop] === "number") out[prop] = vary(key + "." + prop, mat[prop], spec[prop]);
    });
    studentCache.set(ck, out);
    return out;
  }

  function recordsKey(expId) { return `somlab.records.${rollKey() || "_"}.${expId}`; }
  const lastSaved = new Map();
  function loadRecords(expId) {
    if (keyState.active) return [];
    const arr = LS.get(recordsKey(expId), []);
    return Array.isArray(arr) ? arr : [];
  }
  function saveRecords(expId, records) {
    if (keyState.active) return;
    const k = recordsKey(expId);
    const json = JSON.stringify(records || []);
    if (lastSaved.get(k) === json) return;
    lastSaved.set(k, json);
    try { localStorage.setItem(k, json); } catch (e) { /* ignore */ }
  }

  // Student mode: hides calculated answers so students must work them out.
  const MASK = "____";
  function maskResults(text) {
    if (!student.studentMode || keyState.active || typeof text !== "string") return text;
    return text
      .split(" | ")
      .map((seg) => {
        const re = /(=|≈)\s*(−|-)?\d[\d.,]*(\s*×\s*10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)?/g;
        let last = null, m;
        while ((m = re.exec(seg)) !== null) last = m;
        if (!last) return seg;
        return seg.slice(0, last.index) + last[1] + " " + MASK + seg.slice(last.index + last[0].length);
      })
      .join(" | ");
  }

  // Column headers (table + CSV) that hold calculated results, hidden in student mode.
  const CALC_COLUMNS = new Set([
    "Yield σy (MPa)", "UTS σu (MPa)", "E (GPa)", "% Elong", "% RA",
    "σc (MPa)", "εl/εa", "J (mm⁴)", "τmax (MPa)", "G (GPa)", "Strength (kJ/m²)",
    "Est. UTS (MPa)", "I (mm⁴)", "M (kN·m)", "ȳ (mm)", "I (×10⁴ mm⁴)", "σ_top (MPa)", "σ_bot (MPa)",
    "I_min (mm⁴)", "λ", "Euler Pcr (N)", "k_eq (N/mm)", "σ₁ (MPa)", "σ₂ (MPa)",
    "Shear Area (mm²)", "Shear Strength τ (MPa)",
    "Yield_MPa", "UTS_MPa", "E_GPa", "Elong_pct", "RA_pct", "Stress_MPa", "nu_apparent",
    "J_mm4", "TauMax_MPa", "G_GPa", "Strength_kJ_m2", "Est_UTS_MPa", "I_mm4", "M_kNm", "yBar_mm",
    "I_e4_mm4", "SigmaTop_MPa", "SigmaBot_MPa", "Imin_mm4", "Slenderness", "Pcr_N", "Stiffness_N_mm",
    "S1_MPa", "S2_MPa", "ShearArea_mm2", "ShearStrength_MPa",
    "σh / σθ,bore (MPa)", "σl / σz (MPa)", "σr (MPa)", "σ_allow (MPa)", "Max utilisation",
    "Hoop_MPa", "Long_MPa", "Radial_MPa", "Allow_MPa", "MaxUtil_pct"
  ]);
  function isCalcColumn(h) { return student.studentMode && !keyState.active && CALC_COLUMNS.has(h); }

  function setupCanvas(canvas, logicalWidth, logicalHeight) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = logicalWidth * dpr;
    canvas.height = logicalHeight * dpr;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function clearCanvas(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, lineWidth = 2.5, headLen = 10) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle - Math.PI / 7),
      y2 - headLen * Math.sin(angle - Math.PI / 7)
    );
    ctx.lineTo(
      x2 - headLen * Math.cos(angle + Math.PI / 7),
      y2 - headLen * Math.sin(angle + Math.PI / 7)
    );
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDimensionLine(ctx, x1, y1, x2, y2, label, color = "#475569") {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const angle = Math.atan2(y2 - y1, x2 - x1);
    const perp = angle + Math.PI / 2;
    const tick = 5;
    [[x1, y1], [x2, y2]].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.moveTo(px - tick * Math.cos(perp), py - tick * Math.sin(perp));
      ctx.lineTo(px + tick * Math.cos(perp), py + tick * Math.sin(perp));
      ctx.stroke();
    });

    if (label) {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      ctx.font = "600 11px 'Segoe UI', sans-serif";
      const w = ctx.measureText(label).width + 8;
      ctx.fillStyle = "rgba(248, 251, 255, 0.92)";
      ctx.fillRect(mx - w / 2, my - 9, w, 17);
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, mx, my);
    }
    ctx.restore();
  }

  function drawBadge(ctx, text, x, y, bg = "#0f172a", fg = "#ffffff") {
    ctx.save();
    ctx.font = "600 11.5px 'Segoe UI', sans-serif";
    const w = ctx.measureText(text).width + 14;
    const h = 21;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 6);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  function drawPinSupport(ctx, x, y, label) {
    ctx.save();
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 13, y + 20);
    ctx.lineTo(x + 13, y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x - 18, y + 22);
    ctx.lineTo(x + 18, y + 22);
    ctx.stroke();

    if (label) {
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 11.5px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, x, y + 36);
    }
    ctx.restore();
  }

  function drawRollerSupport(ctx, x, y, label) {
    ctx.save();
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 12, y + 15);
    ctx.lineTo(x + 12, y + 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    [-8, 0, 8].forEach((dx) => {
      ctx.beginPath();
      ctx.arc(x + dx, y + 20, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "#64748b";
      ctx.fill();
      ctx.stroke();
    });

    ctx.beginPath();
    ctx.moveTo(x - 18, y + 25);
    ctx.lineTo(x + 18, y + 25);
    ctx.stroke();

    if (label) {
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 11.5px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, x, y + 39);
    }
    ctx.restore();
  }

  function drawFixedWall(ctx, x, y, h, side = "left") {
    ctx.save();
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    const w = 16;
    const rx = side === "left" ? x - w : x;
    ctx.fillRect(rx, y - h / 2, w, h);
    ctx.beginPath();
    ctx.moveTo(x, y - h / 2);
    ctx.lineTo(x, y + h / 2);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#64748b";
    for (let yy = y - h / 2 + 6; yy < y + h / 2; yy += 10) {
      ctx.beginPath();
      if (side === "left") {
        ctx.moveTo(x, yy);
        ctx.lineTo(x - w + 2, yy + 8);
      } else {
        ctx.moveTo(x, yy);
        ctx.lineTo(x + w - 2, yy + 8);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Realistic analog Dial Indicator Gauge (like Mitutoyo dial gauge)
  function drawDialGauge(ctx, cx, cy, radius, value, maxPerRev, unitLabel, titleText, digits = 2, clampNeedle = false) {
    ctx.save();
    const compact = radius < 46;
    // Outer bezel
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
    ctx.fill();

    // Face
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Ticks (100 divisions per revolution, major tick every 10, medium tick every 5)
    for (let i = 0; i < 100; i++) {
      const ang = -Math.PI / 2 + (i / 100) * Math.PI * 2;
      const isMajor = i % 10 === 0;
      const isMid = !isMajor && i % 5 === 0;
      const r1 = radius - (isMajor ? (compact ? 7 : 10) : isMid ? (compact ? 5 : 7) : (compact ? 3 : 4.5));
      const r2 = radius - 2;
      ctx.strokeStyle = isMajor ? "#0f172a" : isMid ? "#475569" : "#94a3b8";
      ctx.lineWidth = isMajor ? 1.5 : isMid ? 1.2 : 0.85;
      ctx.beginPath();
      ctx.moveTo(cx + r1 * Math.cos(ang), cy + r1 * Math.sin(ang));
      ctx.lineTo(cx + r2 * Math.cos(ang), cy + r2 * Math.sin(ang));
      ctx.stroke();

      if (isMajor) {
        // On compact dials, label every 20 divisions and skip bottom 50 so numbers stay clear of the readout
        if (compact && (i % 20 !== 0 || i === 50)) continue;
        if (!compact && i === 50) continue;
        const numVal = (i / 100) * maxPerRev;
        const num = maxPerRev >= 10 ? numVal.toFixed(0) : numVal.toFixed(1);
        const rt = radius - (compact ? 13 : 18);
        ctx.fillStyle = "#334155";
        ctx.font = `700 ${compact ? 8 : 9.5}px 'Cascadia Code', monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(num, cx + rt * Math.cos(ang), cy + rt * Math.sin(ang));
      }
    }

    // Title placed neatly above bezel when compact, or inside top face when large
    if (titleText) {
      ctx.fillStyle = compact ? "#0f172a" : "#475569";
      ctx.font = `700 ${compact ? 8.5 : 9}px 'Segoe UI', sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(titleText, cx, compact ? cy - radius - 10 : cy - radius * 0.28);
    }

    // Digital readout window
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 ${compact ? 9 : 10.5}px 'Cascadia Code', monospace`;
    ctx.textAlign = "center";
    ctx.fillText(`${value.toFixed(digits)} ${unitLabel}`, cx, cy + (compact ? radius * 0.38 : radius * 0.42));

    // Needle
    let frac;
    if (clampNeedle) {
      frac = Math.max(0, Math.min(0.999, value / maxPerRev));
    } else {
      frac = (((value % maxPerRev) + maxPerRev) % maxPerRev) / maxPerRev;
    }
    const needleAng = -Math.PI / 2 + frac * Math.PI * 2;
    ctx.strokeStyle = "#e11d48";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 7 * Math.cos(needleAng), cy - 7 * Math.sin(needleAng));
    ctx.lineTo(cx + (radius - (compact ? 6 : 8)) * Math.cos(needleAng), cy + (radius - (compact ? 6 : 8)) * Math.sin(needleAng));
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // XY Graph Panel helper
  function drawXYChart(ctx, box, cfg) {
    const { x, y, w, h } = box;
    const padL = 50;
    const padR = 16;
    const padT = 28;
    const padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    ctx.save();
    // Card background
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    // Title
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(cfg.title || "", x + 12, y + 17);

    const xMin = cfg.xMin ?? 0;
    const rawXMax = cfg.xMax ?? 1;
    const xMax = rawXMax === xMin ? xMin + 1 : rawXMax;
    const yMin = cfg.yMin ?? 0;
    const rawYMax = cfg.yMax ?? 1;
    const yMax = rawYMax === yMin ? yMin + 1 : rawYMax;

    const mapX = (vx) => x + padL + ((vx - xMin) / (xMax - xMin)) * pw;
    const mapY = (vy) => y + padT + ph - ((vy - yMin) / (yMax - yMin)) * ph;

    // Grid lines
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const gx = x + padL + (i / ticks) * pw;
      const gy = y + padT + (i / ticks) * ph;
      ctx.beginPath();
      ctx.moveTo(gx, y + padT);
      ctx.lineTo(gx, y + padT + ph);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + padL, gy);
      ctx.lineTo(x + padL + pw, gy);
      ctx.stroke();

      // Axis numbers
      ctx.fillStyle = "#64748b";
      ctx.font = "600 9.5px 'Cascadia Code', monospace";
      const xv = xMin + (i / ticks) * (xMax - xMin);
      ctx.textAlign = "center";
      ctx.fillText(xv.toFixed(cfg.xDigits ?? 1), gx, y + padT + ph + 13);

      const yv = yMax - (i / ticks) * (yMax - yMin);
      ctx.textAlign = "right";
      ctx.fillText(yv.toFixed(cfg.yDigits ?? 0), x + padL - 6, gy + 3);
    }

    // Axes
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + padL, y + padT);
    ctx.lineTo(x + padL, y + padT + ph);
    ctx.lineTo(x + padL + pw, y + padT + ph);
    ctx.stroke();

    // Axis labels
    ctx.fillStyle = "#334155";
    ctx.font = "600 10.5px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cfg.xLabel || "", x + padL + pw / 2, y + h - 6);

    ctx.save();
    ctx.translate(x + 14, y + padT + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(cfg.yLabel || "", 0, 0);
    ctx.restore();

    // Clip plot area
    ctx.beginPath();
    ctx.rect(x + padL, y + padT, pw, ph);
    ctx.clip();

    // Reference ghost curve (optional)
    if (cfg.ghostPoints && cfg.ghostPoints.length > 1) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      cfg.ghostPoints.forEach((pt, idx) => {
        const px = mapX(pt[0]);
        const py = mapY(pt[1]);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Active curve
    if (cfg.points && cfg.points.length > 1) {
      ctx.strokeStyle = cfg.color || "#0284c7";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      cfg.points.forEach((pt, idx) => {
        const px = mapX(pt[0]);
        const py = mapY(pt[1]);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Current marker
    if (cfg.marker) {
      const mx = mapX(cfg.marker[0]);
      const my = mapY(cfg.marker[1]);
      ctx.fillStyle = cfg.markerColor || "#e11d48";
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Extra annotations
    if (typeof cfg.afterPlot === "function") {
      cfg.afterPlot(ctx, mapX, mapY);
    }

    ctx.restore();
  }

  function exportCSV(filename, headers, rows) {
    const escapeCell = (val) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const keep = headers.map((h) => !isCalcColumn(h));
    const pick = (arr) => arr.filter((_, i) => keep[i]);
    const lines = [];
    if (student.name || student.roll) {
      lines.push(escapeCell(`Student: ${student.name || "-"} | Roll No: ${student.roll || "-"} | Exported: ${new Date().toLocaleString()}`));
    }
    lines.push(pick(headers).map(escapeCell).join(","));
    rows.forEach((r) => lines.push(pick(r).map(escapeCell).join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function renderObservationTable(container, columns, rows, emptyText) {
    if (!rows.length) {
      container.innerHTML = `<table class="obs-table">
        <thead><tr>${columns.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
        <tbody><tr><td colspan="${columns.length}" class="empty-table-msg">${emptyText || "No readings recorded yet. Conduct the experiment and click Record Reading."}</td></tr></tbody>
      </table>`;
      return;
    }

    const hide = columns.map((c) => isCalcColumn(c));
    container.innerHTML = `<table class="obs-table">
      <thead><tr>${columns.map((c, i) => `<th${hide[i] ? ' class="calc-col"' : ""}>${c}</th>`).join("")}</tr></thead>
      <tbody>
        ${rows.map((r) => `<tr>${r.map((cell, i) => `<td${hide[i] ? ' class="calc-col"' : ""}>${hide[i] ? "(calculate)" : cell}</td>`).join("")}</tr>`).join("")}
      </tbody>
    </table>`;
  }

  const vivaAnswerCache = new Map();

  function renderStudentGuide(container, cfg) {
    if (!container) return;
    const badgeText = cfg.isRecorded
      ? `Using Recorded ${cfg.trialLabel || "Latest Trial"}`
      : "Live Preview (Record a reading to lock trial data)";
    const badgeClass = cfg.isRecorded ? "ok" : "warn";

    let vivaHTML = "";
    if (cfg.viva) {
      const savedIdx = vivaAnswerCache.has(cfg.viva.question) ? vivaAnswerCache.get(cfg.viva.question) : null;
      vivaHTML = `
        <div class="viva-card" data-ans="${cfg.viva.correctIndex}">
          <div class="viva-q">🧠 Concept Check (Viva): ${cfg.viva.question}</div>
          <div class="viva-opts">
            ${cfg.viva.options
              .map((opt, idx) => {
                const cls = savedIdx === idx ? (idx === cfg.viva.correctIndex ? "correct" : "wrong") : "";
                return `<button class="viva-opt ${cls}" data-idx="${idx}">${opt}</button>`;
              })
              .join("")}
          </div>
          <div class="viva-feedback" ${savedIdx === null ? "hidden" : ""}></div>
        </div>`;
    }

    container.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h3>📋 Student Experimental Guide &amp; Step-by-Step Calculations</h3>
          <span class="exp-badge">${cfg.isRecorded ? "Recorded Trial Worked Out" : "Formula & Data Guide"}</span>
        </div>
        <div class="panel-body">
          <div class="guide-grid">
            <div>
              <div class="guide-subhead">1. Readings You Must Collect (Measured)</div>
              <div class="var-pills">
                ${(cfg.measured || []).map((m) => `<span class="pill-measured">📏 ${m}</span>`).join("")}
              </div>

              <div class="guide-subhead">2. Quantities You Will Calculate</div>
              <div class="var-pills">
                ${(cfg.calculated || []).map((c) => `<span class="pill-calc">🧮 ${c}</span>`).join("")}
              </div>

              <div class="guide-subhead">3. Step-by-Step Lab Procedure</div>
              <ol class="guide-steps">
                ${(cfg.steps || []).map((s) => `<li>${s}</li>`).join("")}
              </ol>
              ${vivaHTML}
            </div>

            <div>
              <div class="status-banner ${badgeClass}" style="margin-bottom:10px;">
                ${badgeText}
              </div>
              <div class="calc-step-list">
                ${(cfg.calcSteps || [])
                  .map(
                    (st) => `
                  <div class="calc-step">
                    <div class="calc-step-title">${st.title}</div>
                    <div class="calc-formula">Formula: ${st.formula}</div>
                    <div class="calc-subst">${maskResults(st.subst)}</div>
                  </div>`
                  )
                  .join("")}
              </div>
              ${cfg.summaryNote && !student.studentMode ? `<div class="status-banner ok" style="margin-top:10px;">${cfg.summaryNote}</div>` : ""}
              ${student.studentMode ? `<div class="status-banner warn" style="margin-top:10px;">Student mode: final answers are hidden (____). Work them out from your readings. When you have finished, your teacher can give an answer-release code (sidebar) so you can check your results.</div>` : ""}
            </div>
          </div>
        </div>
      </div>
    `;

    if (cfg.viva) {
      const card = container.querySelector(".viva-card");
      const fb = card.querySelector(".viva-feedback");
      const applyVivaChoice = (idx) => {
        vivaAnswerCache.set(cfg.viva.question, idx);
        const ok = idx === cfg.viva.correctIndex;
        card.querySelectorAll(".viva-opt").forEach((b) => b.classList.remove("correct", "wrong"));
        const target = card.querySelector(`.viva-opt[data-idx="${idx}"]`);
        if (target) target.classList.add(ok ? "correct" : "wrong");
        fb.hidden = false;
        fb.style.color = ok ? "#065f46" : "#9f1239";
        fb.textContent = ok
          ? `✓ Correct! ${cfg.viva.explanation}`
          : `✕ Not quite — try again. Hint: ${cfg.viva.hint || "Check the governing equation above."}`;
      };
      if (vivaAnswerCache.has(cfg.viva.question)) {
        applyVivaChoice(vivaAnswerCache.get(cfg.viva.question));
      }
      card.querySelectorAll(".viva-opt").forEach((btn) => {
        btn.addEventListener("click", () => applyVivaChoice(Number(btn.dataset.idx)));
      });
    }
  }

  function degToRad(d) {
    return (d * Math.PI) / 180;
  }

  function radToDeg(r) {
    return (r * 180) / Math.PI;
  }

  function fmt(num, digits = 2) {
    if (!Number.isFinite(num)) return "—";
    return Number(num).toFixed(digits);
  }

  window.SOMLab = {
    G,
    experiments: [],
    student,
    saveStudent,
    keyState,
    dayStamp,
    releaseCode,
    teacherCode,
    releaseSeedLabel,
    releaseValid,
    tryRelease,
    enforceStudentMode,
    specimenSeedKey,
    vary,
    scatter,
    roundTo,
    studentize,
    loadRecords,
    saveRecords,
    clearStudentCache() { studentCache.clear(); lastSaved.clear(); },
    registerExperiment(exp) {
      this.experiments.push(exp);
    },
    utils: {
      setupCanvas,
      clearCanvas,
      drawArrow,
      drawDimensionLine,
      drawBadge,
      drawPinSupport,
      drawRollerSupport,
      drawFixedWall,
      drawDialGauge,
      drawXYChart,
      exportCSV,
      renderObservationTable,
      renderStudentGuide,
      degToRad,
      radToDeg,
      fmt,
      maskResults
    }
  };
})();
