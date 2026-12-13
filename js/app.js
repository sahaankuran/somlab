(function () {
  const Lab = window.SOMLab;

  const navList = document.getElementById("navList");
  const workspace = document.getElementById("workspace");
  const expKicker = document.getElementById("expKicker");
  const expTitle = document.getElementById("expTitle");
  const btnTheory = document.getElementById("btnTheory");
  const btnReset = document.getElementById("btnReset");
  const btnPrint = document.getElementById("btnPrint");
  const theoryModal = document.getElementById("theoryModal");
  const modalKicker = document.getElementById("modalKicker");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const closeModalBtn = document.getElementById("closeModalBtn");
  const sidebar = document.getElementById("sidebar");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");

  let activeId = "home";
  let currentCleanup = null;
  let currentReset = null;
  let currentExperiment = null;
  let homeCategory = "All";

  function renderSidebar() {
    const items = [
      { id: "home", code: "LAB", title: "Lab Overview", category: `All ${Lab.experiments.length} Experiments` },
      ...Lab.experiments.map((e, idx) => ({
        id: e.id,
        code: idx < 9 ? `E0${idx + 1}` : `E${idx + 1}`,
        title: e.shortTitle || e.title,
        category: e.category
      }))
    ];

    navList.innerHTML = items
      .map(
        (item) => `
      <button class="nav-btn ${activeId === item.id ? "active" : ""}" data-id="${item.id}">
        <span class="nav-num">${item.code}</span>
        <span class="nav-text">
          <strong>${item.title}</strong>
          <span>${item.category}</span>
        </span>
      </button>`
      )
      .join("");

    navList.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        openView(btn.dataset.id);
        sidebar.classList.remove("open");
      });
    });
  }

  function renderHome() {
    expKicker.textContent = "VIRTUAL LABORATORY • STRENGTH OF MATERIALS";
    expTitle.textContent = "Strength of Materials Interactive Virtual Lab";
    btnTheory.hidden = true;
    btnReset.hidden = true;
    btnPrint.hidden = true;
    currentExperiment = null;

    const categories = ["All", ...new Set(Lab.experiments.map((e) => e.category))];
    const filtered =
      homeCategory === "All"
        ? Lab.experiments
        : Lab.experiments.filter((e) => e.category === homeCategory);

    workspace.innerHTML = `
      <section class="hero-card">
        <div>
          <h3>Hands-On Material Testing &amp; Structural Mechanics Simulator</h3>
          <p>
            Operate virtual lab machines—Universal Testing Machine (UTM), Torsion Rig, Charpy/Izod Impact Pendulum,
            Brinell &amp; Rockwell Hardness Testers, Dial-Gauge Beam Rigs, Column Buckling, Helical Springs, and Mohr's Circle.
            Conduct real test sequences, watch live deformation and stress plots, check concepts with Viva questions, and export CSV lab sheets.
          </p>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <strong>${Lab.experiments.length}</strong>
            <span>SOM Labs</span>
          </div>
          <div class="hero-stat">
            <strong>Live</strong>
            <span>Curves &amp; Gauges</span>
          </div>
          <div class="hero-stat">
            <strong>CSV</strong>
            <span>Lab Export</span>
          </div>
        </div>
      </section>

      <div class="filter-bar">
        ${categories
          .map(
            (cat) =>
              `<button class="filter-pill ${homeCategory === cat ? "active" : ""}" data-cat="${cat}">${cat}</button>`
          )
          .join("")}
      </div>

      <section class="exp-grid">
        ${filtered
          .map((exp) => {
            const num = Lab.experiments.indexOf(exp) + 1;
            return `
          <article class="exp-card">
            <div class="exp-card-top">
              <span class="exp-badge">Experiment ${num}</span>
              <span class="exp-tag">${exp.category}</span>
            </div>
            <h4>${exp.title}</h4>
            <p>${exp.summary}</p>
            <button class="btn btn-primary open-exp-btn" data-id="${exp.id}">Conduct Experiment →</button>
          </article>`;
          })
          .join("")}
      </section>
    `;

    workspace.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        homeCategory = btn.dataset.cat;
        renderHome();
      });
    });

    workspace.querySelectorAll(".open-exp-btn").forEach((btn) => {
      btn.addEventListener("click", () => openView(btn.dataset.id));
    });
  }

  function openView(id) {
    if (typeof currentCleanup === "function") {
      currentCleanup();
      currentCleanup = null;
    }
    currentReset = null;
    activeId = id;
    renderSidebar();

    if (id === "home") {
      renderHome();
      return;
    }

    const idx = Lab.experiments.findIndex((e) => e.id === id);
    const exp = Lab.experiments[idx];
    if (!exp) {
      renderHome();
      return;
    }

    currentExperiment = exp;
    expKicker.textContent = `EXPERIMENT ${idx + 1} • ${exp.category.toUpperCase()}`;
    expTitle.textContent = exp.title;
    btnTheory.hidden = false;
    btnReset.hidden = false;
    btnPrint.hidden = false;

    workspace.innerHTML = "";
    const lifecycle = exp.mount(workspace) || {};
    currentCleanup = lifecycle.cleanup || null;
    currentReset = lifecycle.reset || null;
  }

  btnTheory.addEventListener("click", () => {
    if (!currentExperiment) return;
    modalKicker.textContent = currentExperiment.category.toUpperCase();
    modalTitle.textContent = currentExperiment.title;
    modalBody.innerHTML = currentExperiment.theoryHTML;
    theoryModal.hidden = false;
  });

  closeModalBtn.addEventListener("click", () => {
    theoryModal.hidden = true;
  });

  theoryModal.addEventListener("click", (e) => {
    if (e.target === theoryModal) theoryModal.hidden = true;
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !theoryModal.hidden) {
      theoryModal.hidden = true;
    }
  });

  btnReset.addEventListener("click", () => {
    if (typeof currentReset === "function") {
      currentReset();
    } else if (currentExperiment) {
      openView(currentExperiment.id);
    }
  });

  btnPrint.addEventListener("click", () => {
    window.print();
  });

  mobileMenuBtn.addEventListener("click", () => {
    sidebar.classList.toggle("open");
  });

  // ---------- Student details panel ----------
  const stuName = document.getElementById("stuName");
  const stuRoll = document.getElementById("stuRoll");
  const stuDataMode = document.getElementById("stuDataMode");
  const stuBatch = document.getElementById("stuBatch");
  const stuMode = document.getElementById("stuMode");
  const stuNote = document.getElementById("stuNote");
  const releaseRow = document.getElementById("releaseRow");
  const stuRelease = document.getElementById("stuRelease");
  const btnRelease = document.getElementById("btnRelease");
  const releaseNote = document.getElementById("releaseNote");
  let releaseMsg = "";

  function refreshStudentUI() {
    const st = Lab.student;
    stuName.value = st.name || "";
    stuRoll.value = st.roll || "";
    const mode = st.dataMode || (st.sharedData ? ((st.batchCode || "").trim() ? "group" : "standard") : "individual");
    st.dataMode = mode;
    stuDataMode.value = mode;
    stuBatch.hidden = mode !== "group";
    stuBatch.value = st.batchCode || "";
    // Student mode stays locked ON unless the teacher's answer-release code is in force for this data today
    Lab.enforceStudentMode();
    const released = Lab.releaseValid();
    stuMode.checked = Boolean(st.studentMode);
    stuMode.disabled = !released;
    releaseRow.hidden = released;
    releaseNote.textContent = releaseMsg || (released
      ? "Answers unlocked by your teacher for today. Untick Student mode to check your results."
      : "Student mode is locked. When you have finished your calculations, your teacher can give you an answer-release code to check them.");
    releaseNote.style.color = released ? "#86efac" : "";
    releaseMsg = "";

    if (mode === "standard") {
      stuNote.textContent = "Same standard textbook specimen for the entire class.";
    } else if (mode === "group") {
      const code = (st.batchCode || "").trim().toUpperCase();
      stuNote.textContent = code
        ? `Everyone using Group Code "${code}" gets the exact same specimen.`
        : "Enter the Group / Class Code given by your teacher above.";
    } else {
      stuNote.textContent = st.roll
        ? `Unique specimen data seeded for roll no. ${st.roll}.`
        : "Enter your roll no. for unique data (or pick Standard Textbook).";
    }

    document.getElementById("phName").textContent = st.name || "________________";
    const batchSuffix = mode === "group" && st.batchCode
      ? ` (Group: ${st.batchCode.trim().toUpperCase()})`
      : mode === "standard"
      ? " (Class Textbook Set)"
      : "";
    document.getElementById("phRoll").textContent = (st.roll || "__________") + batchSuffix;
    document.getElementById("phDate").textContent = new Date().toLocaleDateString("en-IN");
    document.body.classList.toggle("student-mode", Boolean(st.studentMode));
  }

  let rerenderTimer = null;
  function applyStudentChange() {
    Lab.saveStudent();
    Lab.clearStudentCache();
    refreshStudentUI();
    // Deferred so a click on the sidebar that caused the input to blur is not swallowed by a re-render
    clearTimeout(rerenderTimer);
    rerenderTimer = setTimeout(() => openView(activeId), 250);
  }

  stuName.addEventListener("change", () => { Lab.student.name = stuName.value.trim(); Lab.saveStudent(); refreshStudentUI(); });
  stuRoll.addEventListener("change", () => {
    const roll = stuRoll.value.trim().toUpperCase();
    if (roll === (Lab.student.roll || "")) { stuRoll.value = roll; return; }
    Lab.student.roll = roll;
    applyStudentChange();
  });
  stuDataMode.addEventListener("change", () => {
    const m = stuDataMode.value;
    Lab.student.dataMode = m;
    Lab.student.sharedData = m !== "individual";
    applyStudentChange();
  });
  stuBatch.addEventListener("input", () => {
    const code = stuBatch.value.trim().toUpperCase();
    Lab.student.batchCode = code;
    applyStudentChange();
  });
  stuBatch.addEventListener("change", () => {
    const code = stuBatch.value.trim().toUpperCase();
    if (code === (Lab.student.batchCode || "")) { stuBatch.value = code; return; }
    Lab.student.batchCode = code;
    applyStudentChange();
  });
  stuMode.addEventListener("change", () => {
    if (!Lab.releaseValid()) {
      stuMode.checked = true; // locked until the teacher releases the answers
      return;
    }
    Lab.student.studentMode = stuMode.checked;
    applyStudentChange();
  });
  function submitRelease() {
    const result = Lab.tryRelease(stuRelease.value);
    if (result) {
      stuRelease.value = "";
      releaseMsg = result === "teacher"
        ? "Teacher code accepted: answers unlocked for any data today."
        : "Code accepted: answers unlocked for your data today. Untick Student mode to check your results.";
      refreshStudentUI();
    } else {
      releaseNote.textContent = "This code is not valid for your data today. Check your roll no. / group code and the data option above.";
      releaseNote.style.color = "#fca5a5";
    }
  }
  btnRelease.addEventListener("click", submitRelease);
  stuRelease.addEventListener("keydown", (e) => { if (e.key === "Enter") submitRelease(); });
  window.addEventListener("beforeprint", refreshStudentUI);
  refreshStudentUI();

  Lab.experiments.sort((a, b) => (a.order || 99) - (b.order || 99));
  renderSidebar();
  renderHome();
})();
