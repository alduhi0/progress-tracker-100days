const state = {
  totalDays: 100,
  startDate: null,
  viewedDay: 1,
  authenticated: false,
  username: null,
  displayName: "",
  reminderEnabled: false,
  reminderTime: "20:00",
  taskLang: "both",
};

// resolve a task pair {title_ar, title_en} from single-language input
function taskTitlesFrom(arValue, enValue) {
  if (state.taskLang === "ar") return { title_ar: arValue, title_en: arValue };
  if (state.taskLang === "en") return { title_ar: enValue, title_en: enValue };
  return { title_ar: arValue, title_en: enValue };
}

function taskLabel(task) {
  if (state.taskLang === "ar") return task.title_ar;
  if (state.taskLang === "en") return task.title_en;
  return currentLang === "ar" ? task.title_ar : task.title_en;
}

async function api(path, opts) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function localDateStr(date = new Date()) {
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function computeTodayDayNumber(startDate, totalDays) {
  const start = new Date(startDate + "T00:00:00");
  const today = new Date(localDateStr() + "T00:00:00");
  const diffDays = Math.floor((today - start) / 86400000) + 1;
  return Math.min(Math.max(diffDays, 1), totalDays);
}

function showView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.getElementById(`view-${name}`).classList.remove("hidden");
  document.querySelectorAll(".navBtn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === name);
  });
  if (name === "calendar") loadCalendar();
  if (name === "stats") loadStats();
}

// ---------- Setup ----------

function setupTaskLang() {
  const checked = document.querySelector('input[name="taskLang"]:checked');
  return checked ? checked.value : "both";
}

function addTaskRow(ar = "", en = "") {
  const list = document.getElementById("recurringTasksList");
  const mode = setupTaskLang();
  const row = document.createElement("div");
  row.className = "taskRow";
  const arInput = mode !== "en"
    ? `<input type="text" class="taskArInput" placeholder="${mode === "both" ? t("setup_task_ar_ph") : t("single_task_ph")}" />`
    : "";
  const enInput = mode !== "ar"
    ? `<input type="text" class="taskEnInput" placeholder="${mode === "both" ? t("setup_task_en_ph") : t("single_task_ph")}" />`
    : "";
  row.innerHTML = `
    ${arInput}
    ${enInput}
    <button type="button" class="secondaryBtn removeRowBtn">${t("setup_remove")}</button>
  `;
  // set values as text, never as markup: task names are user input
  if (mode !== "en") row.querySelector(".taskArInput").value = ar;
  if (mode !== "ar") row.querySelector(".taskEnInput").value = en;
  row.querySelector(".removeRowBtn").addEventListener("click", () => row.remove());
  list.appendChild(row);
}

function rerenderTaskRows() {
  const rows = [...document.querySelectorAll("#recurringTasksList .taskRow")];
  const values = rows.map((r) => ({
    ar: r.querySelector(".taskArInput")?.value || "",
    en: r.querySelector(".taskEnInput")?.value || "",
  }));
  document.getElementById("recurringTasksList").innerHTML = "";
  const seed = values.length ? values : [{}, {}, {}];
  seed.forEach((v) => addTaskRow(v.ar || "", v.en || ""));
}

function wireSetupView() {
  document.getElementById("addTaskRowBtn").addEventListener("click", () => addTaskRow());
  document.getElementById("submitSetupBtn").addEventListener("click", async () => {
    const errEl = document.getElementById("setupError");
    errEl.textContent = "";
    const startDate = document.getElementById("startDateInput").value;
    if (!startDate) {
      errEl.textContent = t("setup_error_need_date");
      return;
    }
    const mode = setupTaskLang();
    const rows = [...document.querySelectorAll("#recurringTasksList .taskRow")];
    const recurringTasks = rows
      .map((r) => {
        const ar = r.querySelector(".taskArInput")?.value.trim() || "";
        const en = r.querySelector(".taskEnInput")?.value.trim() || "";
        if (mode === "ar") return { title_ar: ar, title_en: ar };
        if (mode === "en") return { title_ar: en, title_en: en };
        return { title_ar: ar, title_en: en };
      })
      .filter((task) => task.title_ar && task.title_en);

    if (recurringTasks.length === 0) {
      errEl.textContent = t("setup_error_need_task");
      return;
    }

    try {
      await api("/api/settings", { method: "POST", body: JSON.stringify({ key: "task_lang", value: mode }) });
      state.taskLang = mode;
      await api("/api/setup", { method: "POST", body: JSON.stringify({ startDate, recurringTasks }) });
      await bootstrap();
    } catch (e) {
      errEl.textContent = e.message;
    }
  });

  document.querySelectorAll('input[name="taskLang"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      // picking a single task language also switches the whole UI to it
      if (radio.value !== "both" && radio.value !== currentLang) setLang(radio.value);
      rerenderTaskRows();
    });
  });

  // seed 3 empty rows to start
  addTaskRow();
  addTaskRow();
  addTaskRow();
  document.getElementById("startDateInput").value = localDateStr();
}

// ---------- Today / Day view ----------

async function loadDay(dayNumber) {
  state.viewedDay = dayNumber;
  const { day, tasks } = await api(`/api/days/${dayNumber}`);

  const segTitle = currentLang === "ar" ? day.segment_title_ar : day.segment_title_en;
  document.getElementById("dayTitle").textContent = `${t("day_label")} ${day.day_number} — ${day.date}`;
  document.getElementById("segmentBadge").textContent = segTitle;

  const listEl = document.getElementById("taskList");
  listEl.innerHTML = "";
  let done = 0;
  tasks.forEach((task) => {
    if (task.completed) done++;
    const li = document.createElement("li");
    li.className = "taskItem" + (task.completed ? " completed" : "");
    const label = taskLabel(task);
    li.innerHTML = `<input type="checkbox" ${task.completed ? "checked" : ""} /> <span></span>`;
    li.querySelector("span").textContent = label;
    li.querySelector("input").addEventListener("change", async () => {
      await api(`/api/tasks/${task.id}/toggle`, { method: "POST" });
      loadDay(dayNumber);
    });
    listEl.appendChild(li);
  });

  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  document.querySelector("#dayProgressBar .progressFill").style.width = pct + "%";

  document.getElementById("prevDayBtn").disabled = dayNumber <= 1;
  document.getElementById("nextDayBtn").disabled = dayNumber >= state.totalDays;
}

// hide the irrelevant input on single-language accounts and fix placeholders
function applyTaskLangToForms() {
  const mode = state.taskLang;
  const pairs = [
    { ar: "customTaskAr", en: "customTaskEn", ph: "single_custom_task_ph" },
    { ar: "newRecurringAr", en: "newRecurringEn", ph: "single_recurring_task_ph" },
  ];
  for (const p of pairs) {
    const arEl = document.getElementById(p.ar);
    const enEl = document.getElementById(p.en);
    arEl.classList.toggle("hidden", mode === "en");
    enEl.classList.toggle("hidden", mode === "ar");
    if (mode === "ar") arEl.placeholder = t(p.ph);
    else if (mode === "en") enEl.placeholder = t(p.ph);
    else {
      arEl.placeholder = t("task_ar_placeholder");
      enEl.placeholder = t("task_en_placeholder");
    }
  }
}

function wireTodayView() {
  document.getElementById("addCustomTaskBtn").addEventListener("click", async () => {
    const arInput = document.getElementById("customTaskAr");
    const enInput = document.getElementById("customTaskEn");
    const { title_ar, title_en } = taskTitlesFrom(arInput.value.trim(), enInput.value.trim());
    if (!title_ar || !title_en) return;
    await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({ dayNumber: state.viewedDay, title_ar, title_en }),
    });
    arInput.value = "";
    enInput.value = "";
    loadDay(state.viewedDay);
  });

  document.getElementById("prevDayBtn").addEventListener("click", () => {
    if (state.viewedDay > 1) loadDay(state.viewedDay - 1);
  });
  document.getElementById("nextDayBtn").addEventListener("click", () => {
    if (state.viewedDay < state.totalDays) loadDay(state.viewedDay + 1);
  });

  let pendingRecurringTask = null;
  const scopeModal = document.getElementById("recurringScopeModal");

  document.getElementById("addRecurringBtn").addEventListener("click", () => {
    const arInput = document.getElementById("newRecurringAr");
    const enInput = document.getElementById("newRecurringEn");
    const { title_ar, title_en } = taskTitlesFrom(arInput.value.trim(), enInput.value.trim());
    if (!title_ar || !title_en) return;
    pendingRecurringTask = { title_ar, title_en };
    scopeModal.classList.remove("hidden");
  });

  document.getElementById("scopeCancelBtn").addEventListener("click", () => {
    pendingRecurringTask = null;
    scopeModal.classList.add("hidden");
  });

  document.getElementById("scopeConfirmBtn").addEventListener("click", async () => {
    if (!pendingRecurringTask) return;
    const scopeType = document.querySelector('input[name="scopeType"]:checked').value;
    const fromDay = state.viewedDay;
    let toDay;
    if (scopeType === "all") {
      toDay = state.totalDays;
    } else {
      const n = Math.max(1, parseInt(document.getElementById("scopeDaysCount").value, 10) || 1);
      toDay = Math.min(fromDay + n - 1, state.totalDays);
    }

    await api("/api/recurring-tasks", {
      method: "POST",
      body: JSON.stringify({ ...pendingRecurringTask, fromDay, toDay }),
    });

    document.getElementById("newRecurringAr").value = "";
    document.getElementById("newRecurringEn").value = "";
    pendingRecurringTask = null;
    scopeModal.classList.add("hidden");
    loadDay(state.viewedDay);
  });
}

// ---------- Calendar / Segments view ----------

async function loadCalendar() {
  const stats = await api("/api/stats");
  const rateByDay = {};
  stats.dailyCompletion.forEach((d) => (rateByDay[d.day] = d.rate));

  const grid = document.getElementById("segmentsGrid");
  grid.innerHTML = "";

  stats.segmentCompletion.forEach((seg) => {
    const block = document.createElement("div");
    block.className = "segmentBlock";
    const title = currentLang === "ar" ? seg.title_ar : seg.title_en;
    block.innerHTML = `<h3>${title} — ${seg.rate}%</h3>`;
    const row = document.createElement("div");
    row.className = "daysRow";

    const startDay = (seg.seg_index - 1) * 10 + 1;
    for (let d = startDay; d < startDay + 10; d++) {
      const rate = rateByDay[d] ?? 0;
      const cell = document.createElement("div");
      cell.className =
        "dayCell " + (rate === 0 ? "rate-0" : rate === 100 ? "rate-full" : "rate-partial");
      cell.textContent = d;
      cell.addEventListener("click", () => {
        showView("today");
        loadDay(d);
      });
      row.appendChild(cell);
    }
    block.appendChild(row);
    grid.appendChild(block);
  });
}

// ---------- Stats view ----------

async function loadStats() {
  const stats = await api("/api/stats");
  document.getElementById("overallRateText").textContent = stats.overallRate + "%";
  document.getElementById("currentStreakText").textContent = stats.currentStreak;
  document.getElementById("longestStreakText").textContent = stats.longestStreak;

  // current challenge week + current calendar month cards
  const todayDay = state.startDate ? computeTodayDayNumber(state.startDate, state.totalDays) : 0;
  const currentWeek = stats.weeklyCompletion.find((w) => w.week === Math.ceil(todayDay / 7));
  document.getElementById("thisWeekRateText").textContent = (currentWeek ? currentWeek.rate : 0) + "%";
  const thisMonth = stats.monthlyCompletion.find((m) => m.month === localDateStr().slice(0, 7));
  document.getElementById("thisMonthRateText").textContent = (thisMonth ? thisMonth.rate : 0) + "%";

  renderPieChart(stats);
  renderLineChart(stats);
  renderWeeklyChart(stats);
  renderMonthlyChart(stats);

  const tbody = document.querySelector("#segmentTable tbody");
  tbody.innerHTML = "";
  stats.segmentCompletion.forEach((seg) => {
    const title = currentLang === "ar" ? seg.title_ar : seg.title_en;
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${title}</td><td>${seg.rate}%</td>`;
    tbody.appendChild(tr);
  });
}

// ---------- Login ----------

let loginMode = "login"; // "login" | "register" | "forgot"

function errText(e) {
  const key = "err_" + e.message;
  return t(key) !== key ? t(key) : e.message;
}

function applyLoginMode() {
  const titles = { login: "login_title", register: "register_title", forgot: "forgot_title" };
  const submits = { login: "login_btn", register: "register_btn", forgot: "forgot_btn" };
  document.getElementById("loginTitle").textContent = t(titles[loginMode]);
  document.getElementById("loginSubmitBtn").textContent = t(submits[loginMode]);
  document.getElementById("loginModeToggle").textContent =
    loginMode === "login" ? t("login_to_register") : t("register_to_login");
  document.getElementById("forgotToggle").textContent =
    loginMode === "forgot" ? t("forgot_back") : t("forgot_link");
  document.getElementById("loginPasswordWrap").classList.toggle("hidden", loginMode === "forgot");
  document.getElementById("forgotFields").classList.toggle("hidden", loginMode !== "forgot");
  document.getElementById("loginModeToggle").classList.toggle("hidden", loginMode === "forgot");
  const errEl = document.getElementById("loginError");
  errEl.textContent = "";
  errEl.className = "errorText";
}

// shows a one-time recovery code; runs onDone after the user confirms saving it
let recoveryDoneCallback = null;
function showRecoveryCode(code, onDone) {
  recoveryDoneCallback = onDone || null;
  document.getElementById("recoveryCodeBox").textContent = code;
  const copyBtn = document.getElementById("recoveryCopyBtn");
  copyBtn.textContent = t("copy_btn");
  document.getElementById("recoveryModal").classList.remove("hidden");
}

function wireRecoveryModal() {
  document.getElementById("recoveryCopyBtn").addEventListener("click", async () => {
    const code = document.getElementById("recoveryCodeBox").textContent;
    try {
      await navigator.clipboard.writeText(code);
      document.getElementById("recoveryCopyBtn").textContent = t("copied_btn");
    } catch {
      // clipboard unavailable: the code box is select-all, user can copy manually
    }
  });
  document.getElementById("recoveryCloseBtn").addEventListener("click", () => {
    document.getElementById("recoveryModal").classList.add("hidden");
    document.getElementById("recoveryCodeBox").textContent = "";
    if (recoveryDoneCallback) {
      const cb = recoveryDoneCallback;
      recoveryDoneCallback = null;
      cb();
    }
  });
}

function wireLoginView() {
  document.getElementById("loginModeToggle").addEventListener("click", () => {
    loginMode = loginMode === "login" ? "register" : "login";
    applyLoginMode();
  });
  document.getElementById("forgotToggle").addEventListener("click", () => {
    loginMode = loginMode === "forgot" ? "login" : "forgot";
    applyLoginMode();
  });

  const submit = async () => {
    const errEl = document.getElementById("loginError");
    errEl.textContent = "";
    errEl.className = "errorText";
    const username = document.getElementById("loginUsername").value.trim();
    if (!username) return;

    try {
      if (loginMode === "forgot") {
        const recoveryCode = document.getElementById("forgotCode").value.trim();
        const newPassword = document.getElementById("forgotNewPassword").value;
        if (!recoveryCode || !newPassword) return;
        await api("/api/auth/forgot", {
          method: "POST",
          body: JSON.stringify({ username, recoveryCode, newPassword }),
        });
        document.getElementById("forgotCode").value = "";
        document.getElementById("forgotNewPassword").value = "";
        loginMode = "login";
        applyLoginMode();
        errEl.textContent = t("forgot_success");
        errEl.className = "successText";
        return;
      }

      const password = document.getElementById("loginPassword").value;
      if (!password) return;
      const endpoint = loginMode === "login" ? "/api/auth/login" : "/api/auth/register";
      const data = await api(endpoint, { method: "POST", body: JSON.stringify({ username, password }) });
      document.getElementById("loginPassword").value = "";
      if (loginMode === "register" && data.recoveryCode) {
        showRecoveryCode(data.recoveryCode, () => bootstrap());
      } else {
        await bootstrap();
      }
    } catch (e) {
      errEl.textContent = errText(e);
    }
  };
  document.getElementById("loginSubmitBtn").addEventListener("click", submit);
  for (const id of ["loginPassword", "forgotNewPassword"]) {
    document.getElementById(id).addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") submit();
    });
  }
}

// ---------- Account modal ----------

async function openAccountModal() {
  const msgEl = document.getElementById("accountMsg");
  msgEl.textContent = "";
  msgEl.className = "errorText";
  try {
    const info = await api("/api/account");
    document.getElementById("accUsername").textContent = info.username;
    document.getElementById("accCreated").textContent = (info.createdAt || "").slice(0, 10);
    document.getElementById("accStartDate").textContent = info.startDate || "—";
    document.getElementById("accDisplayName").value = info.displayName || "";
  } catch {
    return;
  }
  document.getElementById("accountModal").classList.remove("hidden");
}

function wireAccountModal() {
  document.getElementById("accountBtn").addEventListener("click", openAccountModal);
  document.getElementById("accountCloseBtn").addEventListener("click", () => {
    document.getElementById("accountModal").classList.add("hidden");
    for (const id of ["accCurrentPw", "accNewPw", "accRecoveryPw"]) {
      document.getElementById(id).value = "";
    }
  });

  const msgEl = document.getElementById("accountMsg");
  const showMsg = (text, ok) => {
    msgEl.textContent = text;
    msgEl.className = ok ? "successText" : "errorText";
  };

  document.getElementById("accSaveProfileBtn").addEventListener("click", async () => {
    const displayName = document.getElementById("accDisplayName").value.trim();
    try {
      await api("/api/account/profile", { method: "POST", body: JSON.stringify({ displayName }) });
      state.displayName = displayName;
      document.getElementById("accountBtnName").textContent = displayName || state.username;
      showMsg(t("saved_msg"), true);
    } catch (e) {
      showMsg(errText(e), false);
    }
  });

  document.getElementById("accChangePwBtn").addEventListener("click", async () => {
    const currentPassword = document.getElementById("accCurrentPw").value;
    const newPassword = document.getElementById("accNewPw").value;
    if (!currentPassword || !newPassword) return;
    try {
      await api("/api/account/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      document.getElementById("accCurrentPw").value = "";
      document.getElementById("accNewPw").value = "";
      showMsg(t("password_changed_msg"), true);
    } catch (e) {
      showMsg(errText(e), false);
    }
  });

  document.getElementById("accGenRecoveryBtn").addEventListener("click", async () => {
    const password = document.getElementById("accRecoveryPw").value;
    if (!password) return;
    try {
      const data = await api("/api/account/recovery-code", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      document.getElementById("accRecoveryPw").value = "";
      showMsg("", true);
      showRecoveryCode(data.recoveryCode);
    } catch (e) {
      showMsg(errText(e), false);
    }
  });
}

// ---------- misc UI ----------

function wireEyeButtons() {
  document.querySelectorAll(".eyeBtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.eye);
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.classList.toggle("active", show);
    });
  });
}

function setChromeVisibility({ nav, reset, logout }) {
  document.getElementById("mainNav").classList.toggle("hidden", !nav);
  document.getElementById("resetBtn").classList.toggle("hidden", !reset);
  document.getElementById("logoutBtn").classList.toggle("hidden", !logout);
  const accountBtn = document.getElementById("accountBtn");
  accountBtn.classList.toggle("hidden", !logout || !state.username);
  document.getElementById("accountBtnName").textContent = state.displayName || state.username || "";
}

// ---------- Daily reminder ----------

let reminderTimer = null;

function reminderTodayKey() {
  return "tracker_reminded_" + localDateStr();
}

async function checkReminder() {
  if (!state.authenticated || !state.reminderEnabled || !state.startDate) return;
  if (localStorage.getItem(reminderTodayKey())) return;

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  if (hhmm < state.reminderTime) return;

  const todayDay = computeTodayDayNumber(state.startDate, state.totalDays);
  let remaining = 0;
  try {
    const { tasks } = await api(`/api/days/${todayDay}`);
    remaining = tasks.filter((task) => !task.completed).length;
  } catch {
    return;
  }
  localStorage.setItem(reminderTodayKey(), "1");
  if (remaining === 0) return;

  const msg = `${t("reminder_msg_prefix")} ${remaining} ${t("reminder_msg_suffix")}`;
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(t("reminder_notif_title"), { body: msg });
  }
  const banner = document.getElementById("reminderBanner");
  document.getElementById("reminderBannerText").textContent = msg;
  banner.classList.remove("hidden");
}

function startReminderLoop() {
  if (reminderTimer) clearInterval(reminderTimer);
  reminderTimer = setInterval(checkReminder, 30000);
  checkReminder();
}

function wireReminderControls() {
  const enabledEl = document.getElementById("reminderEnabled");
  const timeEl = document.getElementById("reminderTime");

  enabledEl.addEventListener("change", async () => {
    state.reminderEnabled = enabledEl.checked;
    if (enabledEl.checked && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
    localStorage.removeItem(reminderTodayKey());
    await api("/api/settings", {
      method: "POST",
      body: JSON.stringify({ key: "reminder_enabled", value: enabledEl.checked ? "1" : "0" }),
    });
  });

  timeEl.addEventListener("change", async () => {
    state.reminderTime = timeEl.value || "20:00";
    localStorage.removeItem(reminderTodayKey());
    await api("/api/settings", {
      method: "POST",
      body: JSON.stringify({ key: "reminder_time", value: state.reminderTime }),
    });
  });

  document.getElementById("reminderBannerClose").addEventListener("click", () => {
    document.getElementById("reminderBanner").classList.add("hidden");
  });
}

// ---------- Bootstrap ----------

async function bootstrap() {
  const savedLang = localStorage.getItem("tracker_lang");
  const st = await api("/api/state");
  state.totalDays = st.totalDays;
  state.authenticated = !!st.authenticated;

  if (!st.authenticated) {
    state.username = null;
    setLang(savedLang || "ar");
    setChromeVisibility({ nav: false, reset: false, logout: false });
    // welcome screen (language pick) always comes before the login form
    showView("welcome");
    return;
  }

  state.username = st.username;
  state.displayName = st.displayName || "";
  state.startDate = st.startDate;
  state.reminderEnabled = !!st.reminderEnabled;
  state.reminderTime = st.reminderTime || "20:00";
  state.taskLang = st.taskLang || "both";
  setLang(savedLang || st.language || "ar");
  document.getElementById("reminderEnabled").checked = state.reminderEnabled;
  document.getElementById("reminderTime").value = state.reminderTime;
  applyTaskLangToForms();

  if (!st.setupDone) {
    setChromeVisibility({ nav: false, reset: false, logout: true });
    const defaultLang = currentLang === "en" ? "en" : "ar";
    const radio = document.querySelector(`input[name="taskLang"][value="${defaultLang}"]`);
    if (radio && !document.querySelector('input[name="taskLang"]:checked')) {
      radio.checked = true;
      rerenderTaskRows();
    }
    showView("setup");
    return;
  }

  setChromeVisibility({ nav: true, reset: true, logout: true });
  const todayDay = computeTodayDayNumber(st.startDate, st.totalDays);
  showView("today");
  await loadDay(todayDay);
  startReminderLoop();
}

document.addEventListener("DOMContentLoaded", () => {
  wireSetupView();
  wireTodayView();
  wireLoginView();
  wireRecoveryModal();
  wireAccountModal();
  wireEyeButtons();
  wireReminderControls();

  const enterFromWelcome = (lang) => {
    setLang(lang);
    showView("login");
    applyLoginMode();
  };
  document.getElementById("welcomeAr").addEventListener("click", () => enterFromWelcome("ar"));
  document.getElementById("welcomeEn").addEventListener("click", () => enterFromWelcome("en"));

  // back: login → welcome (language pick)
  document.getElementById("backToWelcomeBtn").addEventListener("click", () => {
    document.getElementById("loginError").textContent = "";
    showView("welcome");
  });

  // back from setup: signs out and returns to the welcome screen
  document.getElementById("setupBackBtn").addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" });
    location.reload();
  });

  document.getElementById("logoutBtn").addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" });
    if (reminderTimer) clearInterval(reminderTimer);
    location.reload();
  });

  document.querySelectorAll(".navBtn").forEach((btn) => {
    btn.addEventListener("click", () => showView(btn.dataset.view));
  });

  document.getElementById("langToggle").addEventListener("click", () => {
    setLang(currentLang === "ar" ? "en" : "ar");
    if (state.authenticated) applyTaskLangToForms();
    // refresh currently visible view content in new language
    const visible = [...document.querySelectorAll(".view")].find((v) => !v.classList.contains("hidden"));
    if (visible) {
      const name = visible.id.replace("view-", "");
      if (name === "today") loadDay(state.viewedDay);
      else if (name === "calendar") loadCalendar();
      else if (name === "stats") loadStats();
      else if (name === "login") applyLoginMode();
    }
  });

  document.getElementById("exportPdfBtn").addEventListener("click", exportStatsToPdf);

  document.getElementById("resetBtn").addEventListener("click", async () => {
    if (!confirm(t("reset_confirm"))) return;
    await api("/api/reset", { method: "POST" });
    location.reload();
  });

  bootstrap();
});
