const state = {
  totalDays: 100,
  startDate: null,
  viewedDay: 1,
  authenticated: false,
  username: null,
  displayName: "",
  goal: "",
  reminderEnabled: false,
  reminderTime: "20:00",
};

function post(path, body) {
  return api(path, { method: "POST", body: body && JSON.stringify(body) });
}

function taskLabel(task) {
  return task[`title_${currentLang}`] || task.title_en || task.title_ar;
}

function stageOf(dayNumber) {
  return Math.ceil(dayNumber / 10);
}

function setStageClass(el, stage) {
  el.classList.remove(...[...el.classList].filter((c) => /^stage\d+$/.test(c)));
  el.classList.add(`stage${stage}`);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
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

function currentView() {
  const visible = document.querySelector(".view:not(.hidden)");
  return visible ? visible.id.replace("view-", "") : null;
}

function showView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.getElementById(`view-${name}`).classList.remove("hidden");
  document.querySelectorAll(".navBtn").forEach((b) => {
    const active = b.dataset.view === name;
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
  refreshView();
}

// (re)draws whatever screen is visible, e.g. after a language change
function refreshView() {
  const name = currentView();
  if (name === "welcome") {
    renderHero();
    applyLoginMode();
  }
  if (name === "setup") renderSetup();
  if (name === "today") loadDay(state.viewedDay);
  if (name === "calendar") loadCalendar();
  if (name === "stats") loadStats();
}

// ---------- 10 x 10 map (landing, side panel, stages screen) ----------

// options: numbers, today (day number), onSelect(day)
function renderMap(container, rates, options = {}) {
  container.innerHTML = "";
  for (let stage = 1; stage <= 10; stage++) {
    const row = el("div", `mapRow stage${stage}`);
    const label = el("div", "mapLabel");
    label.append(el("b", "", t(`stage_${stage}`)));
    if (options.stageRates) label.append(" ", el("span", "", `${options.stageRates[stage - 1]}%`));
    const cells = el("div", "mapCells");
    for (let day = stage * 10 - 9; day <= stage * 10; day++) {
      const rate = rates[day - 1] || 0;
      const cell = el(options.onSelect ? "button" : "div", "cell");
      cell.style.setProperty("--o", rate === 100 ? 1 : rate ? 0.12 + rate * 0.0045 : 0);
      cell.style.setProperty("--i", day);
      cell.classList.toggle("done", rate === 100);
      cell.classList.toggle("today", day === options.today);
      if (options.numbers) cell.append(el("span", "", day));
      if (options.onSelect) {
        cell.setAttribute("aria-label", `${t("day_label")} ${day}, ${rate}%`);
        cell.addEventListener("click", () => options.onSelect(day));
      }
      cells.append(cell);
    }
    row.append(label, cells);
    container.append(row);
  }
}

// example shown on the landing page: 63 days in, a few of them only partly done
function renderHero() {
  const partial = { 4: 60, 5: 40, 9: 80, 13: 60, 18: 20, 22: 80, 34: 60, 41: 80, 47: 40, 52: 80, 63: 60 };
  const rates = Array.from({ length: 100 }, (_, i) => (i < 63 ? partial[i + 1] || 100 : 0));
  renderMap(document.getElementById("heroMap"), rates);
}

// ---------- Setup ----------

// Rows filled from a template keep all translations until the user edits the text.
function addTaskRow(titles) {
  const row = el("div", "taskRow");
  const input = el("input");
  input.type = "text";
  if (titles) {
    row.titles = titles;
    input.value = titles[`title_${currentLang}`];
  }
  input.addEventListener("input", () => (row.titles = null));
  const remove = el("button", "secondaryBtn removeRowBtn");
  remove.type = "button";
  remove.addEventListener("click", () => row.remove());
  row.append(input, remove);
  document.getElementById("recurringTasksList").append(row);
  labelTaskRow(row);
  return input;
}

function labelTaskRow(row) {
  const input = row.querySelector("input");
  input.placeholder = t("setup_task_ph");
  input.setAttribute("aria-label", t("setup_task_ph"));
  row.querySelector("button").textContent = t("setup_remove");
  if (row.titles) input.value = row.titles[`title_${currentLang}`];
}

let activeTemplate = null;

function renderSetup() {
  const list = document.getElementById("templateList");
  list.innerHTML = "";
  const goalInput = document.getElementById("goalInput");
  if (activeTemplate && Object.values(activeTemplate.goal).includes(goalInput.value)) {
    goalInput.value = activeTemplate.goal[currentLang];
  }
  for (const template of PLAN_TEMPLATES) {
    const btn = el("button", "", template.name[currentLang]);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(template === activeTemplate));
    btn.addEventListener("click", () => {
      const index = PLAN_TEMPLATES.indexOf(template);
      activeTemplate = template;
      goalInput.value = template.goal[currentLang];
      document.getElementById("recurringTasksList").innerHTML = "";
      template.tasks.forEach((task) => addTaskRow(task));
      renderSetup();
      document.querySelectorAll("#templateList button")[index].focus();
    });
    list.append(btn);
  }
  document.querySelectorAll("#recurringTasksList .taskRow").forEach(labelTaskRow);
}

function wireSetupView() {
  document.getElementById("addTaskRowBtn").addEventListener("click", () => addTaskRow().focus());
  document.getElementById("submitSetupBtn").addEventListener("click", async () => {
    const errEl = document.getElementById("setupError");
    errEl.textContent = "";
    const startDate = document.getElementById("startDateInput").value;
    if (!startDate) {
      errEl.textContent = t("setup_error_need_date");
      return;
    }
    const recurringTasks = [...document.querySelectorAll("#recurringTasksList .taskRow")]
      .map((row) => row.titles || { title: row.querySelector("input").value.trim() })
      .filter((task) => task.title !== "");
    if (recurringTasks.length === 0) {
      errEl.textContent = t("setup_error_need_task");
      return;
    }

    try {
      await post("/api/setup", { startDate, recurringTasks });
      await post("/api/settings", { key: "goal", value: document.getElementById("goalInput").value });
      await bootstrap();
    } catch (e) {
      errEl.textContent = e.message;
    }
  });

  for (let i = 0; i < 3; i++) addTaskRow();
  document.getElementById("startDateInput").value = localDateStr();
}

// ---------- Today / Day view ----------

function todayNumber() {
  return computeTodayDayNumber(state.startDate, state.totalDays);
}

// the day marked as "today" on the maps; none before the start or after day 100
function markedDay() {
  const day = todayNumber();
  const start = new Date(state.startDate + "T00:00:00");
  start.setDate(start.getDate() + day - 1);
  return localDateStr(start) === localDateStr() ? day : null;
}

async function loadDay(dayNumber) {
  state.viewedDay = dayNumber;
  const [{ day, tasks }, stats] = await Promise.all([api(`/api/days/${dayNumber}`), api("/api/stats")]);
  const stage = stageOf(day.day_number);
  setStageClass(document.querySelector(".todayMain"), stage);

  document.getElementById("dayDate").textContent = formatDate(day.date);
  const title = document.getElementById("dayTitle");
  title.textContent = `${t("day_label")} ${day.day_number} `;
  title.append(el("small", "", `/ ${state.totalDays}`));
  document.getElementById("goalText").textContent = state.goal;
  document.getElementById("segmentBadge").textContent = `${t("stage_label")} ${stage}: ${t(`stage_${stage}`)}`;

  const listEl = document.getElementById("taskList");
  const focusedId = listEl.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  listEl.innerHTML = "";
  for (const task of tasks) {
    const li = el("li", "taskItem" + (task.completed ? " completed" : ""));
    const label = el("label");
    const box = el("input");
    box.type = "checkbox";
    box.checked = !!task.completed;
    box.dataset.id = task.id;
    box.addEventListener("change", async () => {
      await post(`/api/tasks/${task.id}/toggle`);
      loadDay(dayNumber);
    });
    label.append(box, el("span", "", taskLabel(task)));
    li.append(label);
    listEl.append(li);
    if (String(task.id) === focusedId) box.focus();
  }

  const done = tasks.filter((task) => task.completed).length;
  const complete = tasks.length > 0 && done === tasks.length;
  document.querySelector("#dayProgressBar .progressFill").style.width =
    (tasks.length ? Math.round((done / tasks.length) * 100) : 0) + "%";
  const progressText = document.getElementById("dayProgressText");
  progressText.textContent = complete ? t("day_complete") : t("tasks_progress", { done, total: tasks.length });
  progressText.classList.toggle("complete", complete);

  document.getElementById("prevDayBtn").disabled = dayNumber <= 1;
  document.getElementById("nextDayBtn").disabled = dayNumber >= state.totalDays;
  document.getElementById("todayBtn").classList.toggle("hidden", dayNumber === todayNumber());

  renderMap(document.getElementById("miniMap"), stats.dailyCompletion.map((d) => d.rate), {
    today: dayNumber,
    onSelect: loadDay,
  });
  document.getElementById("sideOverall").textContent = stats.overallRate + "%";
  document.getElementById("sideDaysLeft").textContent = state.totalDays - todayNumber();
  document.getElementById("sideStreak").textContent = stats.longestStreak;
}

function wireTodayView() {
  document.getElementById("customTaskForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const input = document.getElementById("customTask");
    const title = input.value.trim();
    if (!title) return;
    await post("/api/tasks", { dayNumber: state.viewedDay, title });
    input.value = "";
    loadDay(state.viewedDay);
  });

  document.getElementById("prevDayBtn").addEventListener("click", () => {
    if (state.viewedDay > 1) loadDay(state.viewedDay - 1);
  });
  document.getElementById("nextDayBtn").addEventListener("click", () => {
    if (state.viewedDay < state.totalDays) loadDay(state.viewedDay + 1);
  });
  document.getElementById("todayBtn").addEventListener("click", () => loadDay(todayNumber()));

  let pendingTitle = null;
  const scopeModal = document.getElementById("recurringScopeModal");
  const recurringInput = document.getElementById("newRecurring");

  document.getElementById("recurringForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    pendingTitle = recurringInput.value.trim();
    if (pendingTitle) scopeModal.classList.remove("hidden");
  });
  document.getElementById("scopeCancelBtn").addEventListener("click", () => {
    pendingTitle = null;
    scopeModal.classList.add("hidden");
  });
  document.getElementById("scopeConfirmBtn").addEventListener("click", async () => {
    if (!pendingTitle) return;
    const fromDay = state.viewedDay;
    let toDay = state.totalDays;
    if (document.querySelector('input[name="scopeType"]:checked').value === "n") {
      const n = Math.max(1, parseInt(document.getElementById("scopeDaysCount").value, 10) || 1);
      toDay = Math.min(fromDay + n - 1, state.totalDays);
    }
    await post("/api/recurring-tasks", { title: pendingTitle, fromDay, toDay });
    recurringInput.value = "";
    pendingTitle = null;
    scopeModal.classList.add("hidden");
    loadDay(state.viewedDay);
  });
}

// ---------- Stages view ----------

async function loadCalendar() {
  const stats = await api("/api/stats");
  renderMap(document.getElementById("stageMap"), stats.dailyCompletion.map((d) => d.rate), {
    numbers: true,
    today: markedDay(),
    stageRates: stats.segmentCompletion.map((s) => s.rate),
    onSelect: (day) => {
      state.viewedDay = day;
      showView("today");
    },
  });
}

// ---------- Stats view ----------

async function loadStats() {
  // charts are drawn on canvas, so the font has to be there first
  const [stats] = await Promise.all([api("/api/stats"), document.fonts.ready]);
  document.getElementById("overallRateText").textContent = stats.overallRate + "%";
  document.getElementById("currentStreakText").textContent = stats.currentStreak;
  document.getElementById("longestStreakText").textContent = stats.longestStreak;

  // current challenge week + current calendar month
  const currentWeek = stats.weeklyCompletion.find((w) => w.week === Math.ceil(todayNumber() / 7));
  document.getElementById("thisWeekRateText").textContent = (currentWeek ? currentWeek.rate : 0) + "%";
  const thisMonth = stats.monthlyCompletion.find((m) => m.month === localDateStr().slice(0, 7));
  document.getElementById("thisMonthRateText").textContent = (thisMonth ? thisMonth.rate : 0) + "%";

  renderCharts(stats);

  const bars = document.getElementById("stageBars");
  bars.innerHTML = "";
  stats.segmentCompletion.forEach(({ rate }, i) => {
    const li = el("li", `stage${i + 1}`);
    const track = el("div", "track");
    const fill = el("div", "fill");
    fill.style.width = rate + "%";
    track.append(fill);
    li.append(el("span", "", `${i + 1}. ${t(`stage_${i + 1}`)}`), track, el("span", "value", rate + "%"));
    bars.append(li);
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
  document.getElementById("authForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    submit();
  });
}

// ---------- Account modal ----------

async function openAccountModal() {
  const msgEl = document.getElementById("accountMsg");
  msgEl.textContent = "";
  msgEl.className = "errorText";
  const shortDate = (d) => formatDate(d, { day: "numeric", month: "long", year: "numeric" });
  try {
    const info = await api("/api/account");
    document.getElementById("accUsername").textContent = info.username;
    document.getElementById("accCreated").textContent = info.createdAt ? shortDate(info.createdAt.slice(0, 10)) : "—";
    document.getElementById("accStartDate").textContent = info.startDate ? shortDate(info.startDate) : "—";
    document.getElementById("accGoal").value = state.goal;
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

  document.getElementById("profileForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const goal = document.getElementById("accGoal").value.trim();
    const displayName = document.getElementById("accDisplayName").value.trim();
    try {
      await api("/api/account/profile", { method: "POST", body: JSON.stringify({ displayName }) });
      await post("/api/settings", { key: "goal", value: goal });
      state.displayName = displayName;
      state.goal = goal;
      document.getElementById("goalText").textContent = goal;
      renderAccountButton();
      showMsg(t("saved_msg"), true);
    } catch (e) {
      showMsg(errText(e), false);
    }
  });

  document.getElementById("passwordForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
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

  document.getElementById("recoveryForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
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

function renderAccountButton() {
  const name = state.displayName || state.username || "";
  document.getElementById("accountBtnName").textContent = name;
  document.getElementById("accountInitial").textContent = name.slice(0, 1).toUpperCase();
}

function setChromeVisibility({ nav, account }) {
  document.getElementById("mainNav").classList.toggle("hidden", !nav);
  document.getElementById("accountBtn").classList.toggle("hidden", !account);
  renderAccountButton();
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

// ?view=stats or ?view=calendar opens that screen first (links from a CV or README)
let startView = new URLSearchParams(location.search).get("view");

async function bootstrap() {
  const st = await api("/api/state");
  state.totalDays = st.totalDays;
  state.authenticated = !!st.authenticated;

  if (!st.authenticated) {
    state.username = null;
    setChromeVisibility({ nav: false, account: false });
    showView("welcome");
    return;
  }

  state.username = st.username;
  state.displayName = st.displayName || "";
  state.goal = st.goal || "";
  state.startDate = st.startDate;
  state.reminderEnabled = !!st.reminderEnabled;
  state.reminderTime = st.reminderTime || "20:00";
  document.getElementById("reminderEnabled").checked = state.reminderEnabled;
  document.getElementById("reminderTime").value = state.reminderTime;

  if (!st.setupDone) {
    setChromeVisibility({ nav: false, account: false });
    showView("setup");
    return;
  }

  setChromeVisibility({ nav: true, account: true });
  state.viewedDay = todayNumber();
  showView(["stats", "calendar"].includes(startView) ? startView : "today");
  startView = null;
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

  document.querySelectorAll("[data-lang]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setLang(btn.dataset.lang);
      refreshView();
    });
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
    btn.addEventListener("click", () => {
      // "Today" always returns to the current day
      if (btn.dataset.view === "today") state.viewedDay = todayNumber();
      showView(btn.dataset.view);
    });
  });

  // chart colours come from the light/dark theme
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (currentView() === "stats") loadStats();
  });

  document.getElementById("exportPdfBtn").addEventListener("click", exportStatsToPdf);

  document.getElementById("resetBtn").addEventListener("click", async () => {
    if (!confirm(t("reset_confirm"))) return;
    await api("/api/reset", { method: "POST" });
    location.reload();
  });

  setLang(detectLang());
  bootstrap();
});
