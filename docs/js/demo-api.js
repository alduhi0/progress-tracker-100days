// Browser-only stand-in for server.js, used by the static demo (GitHub Pages).
// It answers the same /api/* requests with generated sample data, kept in
// sessionStorage: every new visit starts fresh and nothing leaves the browser.
(() => {
  const TOTAL_DAYS = 100;
  const KEY = "tracker_demo_state";
  const DEMO_DAY = 63; // the sample challenge is always on this day "today"

  const TEXT = {
    de: { demo_banner: "Live-Demo mit Beispieldaten. Nichts wird an einen Server gesendet.", demo_open: "Demo ohne Anmeldung öffnen" },
    en: { demo_banner: "Live demo with sample data. Nothing is sent to a server.", demo_open: "Open the demo, no sign-up" },
    ar: { demo_banner: "نسخة عرض ببيانات تجريبية. لا يُرسل أي شيء إلى سيرفر.", demo_open: "افتح العرض بدون تسجيل" },
  };
  for (const lang of Object.keys(TEXT)) Object.assign(I18N[lang], TEXT[lang]);

  const pad = (n) => String(n).padStart(2, "0");
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function addDays(dateStr, n) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return fmt(new Date(y, m - 1, d + n));
  }

  // ---------- state ----------

  let db;

  function buildDays(startDate, titles) {
    db.startDate = startDate;
    db.days = Array.from({ length: TOTAL_DAYS }, (_, i) => ({
      date: addDays(startDate, i),
      tasks: titles.map(newTask),
    }));
  }

  // one title is enough, missing translations fall back to it (like readTitles in db/init.js)
  function newTask({ title, title_ar, title_en, title_de }) {
    const any = title || title_en || title_de || title_ar;
    return {
      id: db.nextId++,
      title_ar: title_ar || any,
      title_en: title_en || any,
      title_de: title_de || any,
      completed: 0,
      completed_at: null,
    };
  }

  function seed() {
    db = { nextId: 1, authenticated: false, username: "demo", createdAt: null, settings: { goal: "Deutsch C1" }, days: [], startDate: null };
    const start = addDays(fmt(new Date()), -(DEMO_DAY - 1));
    db.createdAt = start;
    buildDays(start, PLAN_TEMPLATES[0].tasks);

    // small deterministic generator, so the demo looks the same for everyone
    let s = 7;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let day = 1; day <= DEMO_DAY; day++) {
      const chance = 0.55 + 0.35 * (day / DEMO_DAY);
      const perfect = (day >= 27 && day <= 38) || (day >= DEMO_DAY - 5 && day < DEMO_DAY);
      db.days[day - 1].tasks.forEach((task, i) => {
        const done = day === DEMO_DAY ? i < 2 : perfect || rand() < chance;
        if (done) task.completed = 1;
      });
    }
  }

  function load() {
    try {
      db = JSON.parse(sessionStorage.getItem(KEY));
    } catch {
      db = null;
    }
    if (!db) seed();
  }
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(db));

  // ---------- statistics (same result shape as GET /api/stats) ----------

  const rate = (done, total) => (total > 0 ? Math.round((done / total) * 100) : 0);

  function stats() {
    const rows = db.days.map((d, i) => ({
      day: i + 1,
      date: d.date,
      total: d.tasks.length,
      done: d.tasks.filter((x) => x.completed).length,
    }));
    const sum = (list) => {
      const done = list.reduce((a, r) => a + r.done, 0);
      const total = list.reduce((a, r) => a + r.total, 0);
      return { done, total, rate: rate(done, total) };
    };

    const today = fmt(new Date());
    let running = 0;
    let longestStreak = 0;
    for (const r of rows.filter((x) => x.date <= today && x.total > 0)) {
      running = r.done === r.total ? running + 1 : 0;
      longestStreak = Math.max(longestStreak, running);
    }

    const weeks = Array.from({ length: Math.ceil(TOTAL_DAYS / 7) }, (_, w) => ({
      week: w + 1,
      ...sum(rows.slice(w * 7, (w + 1) * 7)),
    }));
    const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))].map((month) => ({
      month,
      ...sum(rows.filter((r) => r.date.startsWith(month))),
    }));
    const segments = Array.from({ length: TOTAL_DAYS / 10 }, (_, i) => ({
      seg_index: i + 1,
      title_ar: `المرحلة ${i + 1}`,
      title_en: `Segment ${i + 1}`,
      rate: sum(rows.slice(i * 10, (i + 1) * 10)).rate,
    }));
    const all = sum(rows);

    return {
      totalTasks: all.total,
      doneTasks: all.done,
      overallRate: all.rate,
      dailyCompletion: rows.map((r) => ({ day: r.day, date: r.date, rate: rate(r.done, r.total) })),
      segmentCompletion: segments,
      weeklyCompletion: weeks,
      monthlyCompletion: months,
      currentStreak: running,
      longestStreak,
    };
  }

  // ---------- routes ----------

  const fakeCode = () => "DEMO" + Math.random().toString(16).slice(2, 10).toUpperCase().padEnd(8, "0");

  function handle(method, path, body) {
    let m;
    switch (`${method} ${path}`) {
      case "GET /api/state":
        if (!db.authenticated) return { authenticated: false, totalDays: TOTAL_DAYS };
        return {
          authenticated: true,
          username: db.username,
          displayName: db.settings.display_name || "",
          setupDone: !!db.startDate,
          startDate: db.startDate,
          goal: db.settings.goal || "",
          reminderEnabled: db.settings.reminder_enabled === "1",
          reminderTime: db.settings.reminder_time || "20:00",
          totalDays: TOTAL_DAYS,
        };
      case "GET /api/stats":
        return stats();
      case "GET /api/account":
        return {
          username: db.username,
          createdAt: db.createdAt,
          displayName: db.settings.display_name || "",
          startDate: db.startDate,
        };
      // the demo accepts any login and never stores the password
      case "POST /api/auth/login":
        db.authenticated = true;
        return { ok: true, username: db.username };
      case "POST /api/auth/register":
        db.authenticated = true;
        db.username = body.username.trim();
        db.startDate = null;
        db.days = [];
        db.settings = {};
        return { ok: true, username: db.username, recoveryCode: fakeCode() };
      case "POST /api/auth/logout":
        db.authenticated = false;
        return { ok: true };
      case "POST /api/account/recovery-code":
        return { recoveryCode: fakeCode() };
      case "POST /api/auth/forgot":
      case "POST /api/account/password":
        return { ok: true };
      case "POST /api/account/profile":
        db.settings.display_name = (body.displayName || "").trim();
        return { ok: true };
      case "POST /api/settings":
        db.settings[body.key] = body.value;
        return { ok: true };
      case "POST /api/setup":
        buildDays(body.startDate, body.recurringTasks);
        return { ok: true };
      case "POST /api/reset":
        db.startDate = null;
        db.days = [];
        db.settings.goal = "";
        return { ok: true };
      case "POST /api/tasks": {
        const task = newTask(body);
        db.days[body.dayNumber - 1].tasks.push(task);
        return { id: task.id };
      }
      case "POST /api/recurring-tasks":
        for (let d = body.fromDay; d <= body.toDay; d++) {
          db.days[d - 1].tasks.push(newTask(body));
        }
        return { ok: true };
    }
    if (method === "GET" && (m = path.match(/^\/api\/days\/(\d+)$/)) && db.days[m[1] - 1]) {
      const n = Number(m[1]);
      const seg = Math.ceil(n / 10);
      return {
        day: {
          day_number: n,
          date: db.days[n - 1].date,
          seg_index: seg,
          segment_title_ar: `المرحلة ${seg}`,
          segment_title_en: `Segment ${seg}`,
        },
        tasks: db.days[n - 1].tasks,
      };
    }
    if (method === "POST" && (m = path.match(/^\/api\/tasks\/(\d+)\/toggle$/))) {
      const task = db.days.flatMap((d) => d.tasks).find((x) => x.id === Number(m[1]));
      if (task) {
        task.completed = task.completed ? 0 : 1;
        task.completed_at = task.completed ? new Date().toISOString() : null;
        return { id: task.id, completed: !!task.completed };
      }
    }
    return null;
  }

  load();
  // links such as ?view=stats skip the landing page
  if (new URLSearchParams(location.search).has("view")) db.authenticated = true;

  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts = {}) => {
    if (typeof url !== "string" || !url.startsWith("/api/")) return realFetch(url, opts);
    const result = handle(opts.method || "GET", url, opts.body ? JSON.parse(opts.body) : {});
    save();
    return new Response(JSON.stringify(result || { error: "not_found" }), {
      status: result ? 200 : 404,
      headers: { "Content-Type": "application/json" },
    });
  };

  // one-click entry on the landing page
  const open = document.createElement("button");
  open.type = "button";
  open.className = "primaryBtn";
  open.dataset.i18n = "demo_open";
  open.addEventListener("click", async () => {
    await fetch("/api/auth/login", { method: "POST", body: "{}" });
    bootstrap();
  });
  document.getElementById("loginTitle").before(open);
})();
