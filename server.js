const path = require('node:path');
const express = require('express');
const {
  getDb,
  getUserSetting,
  setUserSetting,
  isSetupDone,
  runSetup,
  resetAll,
  addRecurringTask,
  createUser,
  verifyUser,
  changePassword,
  generateRecoveryCode,
  resetPasswordWithRecovery,
  getAccountInfo,
  verifyPasswordById,
  createSession,
  getSession,
  deleteSession,
  TOTAL_DAYS,
} = require('./db/init');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// serve vendored front-end libs directly from node_modules (no CDN needed)
const VENDOR_FILES = {
  '/vendor/chart.js': 'node_modules/chart.js/dist/chart.umd.js',
  '/vendor/jspdf.js': 'node_modules/jspdf/dist/jspdf.umd.min.js',
  '/vendor/html2canvas.js': 'node_modules/html2canvas/dist/html2canvas.min.js',
};
for (const [route, rel] of Object.entries(VENDOR_FILES)) {
  app.get(route, (req, res) => res.sendFile(path.join(__dirname, rel)));
}

function todayStr() {
  const d = new Date();
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function currentSession(req) {
  return getSession(parseCookies(req).sid);
}

function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}`);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
}

// ---------- auth routes (public) ----------

app.post('/api/auth/register', (req, res) => {
  try {
    const { username, password } = req.body;
    const userId = createUser(username, password);
    const recoveryCode = generateRecoveryCode(userId);
    const token = createSession(userId);
    setSessionCookie(res, token);
    res.json({ ok: true, username: username.trim(), recoveryCode });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/forgot', (req, res) => {
  try {
    const { username, recoveryCode, newPassword } = req.body;
    resetPasswordWithRecovery(username, recoveryCode, newPassword);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const userId = verifyUser(username, password);
  if (!userId) return res.status(401).json({ error: 'invalid_credentials' });
  const token = createSession(userId);
  setSessionCookie(res, token);
  res.json({ ok: true, username: (username || '').trim() });
});

app.post('/api/auth/logout', (req, res) => {
  deleteSession(parseCookies(req).sid);
  clearSessionCookie(res);
  res.json({ ok: true });
});

// /api/state works logged-out too (frontend uses it to decide which screen to show)
app.get('/api/state', (req, res) => {
  getDb();
  const session = currentSession(req);
  if (!session) {
    return res.json({ authenticated: false, totalDays: TOTAL_DAYS });
  }
  const userId = session.user_id;
  res.json({
    authenticated: true,
    username: session.username,
    displayName: getUserSetting(userId, 'display_name') || '',
    setupDone: isSetupDone(userId),
    startDate: getUserSetting(userId, 'start_date'),
    language: getUserSetting(userId, 'language') || 'ar',
    reminderEnabled: getUserSetting(userId, 'reminder_enabled') === '1',
    reminderTime: getUserSetting(userId, 'reminder_time') || '20:00',
    taskLang: getUserSetting(userId, 'task_lang') || 'both',
    totalDays: TOTAL_DAYS,
  });
});

// everything below requires a valid session
app.use('/api', (req, res, next) => {
  const session = currentSession(req);
  if (!session) return res.status(401).json({ error: 'unauthorized' });
  req.userId = session.user_id;
  next();
});

app.get('/api/account', (req, res) => {
  const info = getAccountInfo(req.userId);
  if (!info) return res.status(404).json({ error: 'user_not_found' });
  res.json(info);
});

app.post('/api/account/password', (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    changePassword(req.userId, currentPassword, newPassword);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/account/recovery-code', (req, res) => {
  const { password } = req.body;
  if (!verifyPasswordById(req.userId, password)) {
    return res.status(400).json({ error: 'wrong_current_password' });
  }
  res.json({ recoveryCode: generateRecoveryCode(req.userId) });
});

app.post('/api/account/profile', (req, res) => {
  const { displayName } = req.body;
  setUserSetting(req.userId, 'display_name', (displayName || '').trim());
  res.json({ ok: true });
});

app.post('/api/setup', (req, res) => {
  try {
    const { startDate, recurringTasks } = req.body;
    runSetup({ userId: req.userId, startDate, recurringTasks });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/settings', (req, res) => {
  const { key, value } = req.body;
  const ALLOWED = new Set(['language', 'reminder_enabled', 'reminder_time', 'task_lang']);
  if (!key || !ALLOWED.has(key)) return res.status(400).json({ error: 'invalid key' });
  setUserSetting(req.userId, key, value);
  res.json({ ok: true });
});

app.post('/api/recurring-tasks', (req, res) => {
  const { title_ar, title_en, fromDay, toDay } = req.body;
  if (!title_ar || !title_en || !fromDay || !toDay) {
    return res.status(400).json({ error: 'title_ar, title_en, fromDay, toDay are required' });
  }
  try {
    const result = addRecurringTask({
      userId: req.userId,
      title_ar,
      title_en,
      fromDay: Number(fromDay),
      toDay: Number(toDay),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/reset', (req, res) => {
  try {
    resetAll(req.userId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/days/:dayNumber', (req, res) => {
  const dayNumber = Number(req.params.dayNumber);
  const db = getDb();
  const day = db
    .prepare(
      `SELECT d.id, d.day_number, d.date, s.id AS segment_id, s.seg_index, s.title_ar AS segment_title_ar, s.title_en AS segment_title_en
       FROM days d JOIN segments s ON s.id = d.segment_id
       WHERE d.user_id = ? AND d.day_number = ?`
    )
    .get(req.userId, dayNumber);
  if (!day) return res.status(404).json({ error: 'Day not found' });

  const tasks = db
    .prepare('SELECT id, title_ar, title_en, completed, completed_at FROM tasks WHERE day_id = ? ORDER BY id')
    .all(day.id);

  res.json({ day, tasks });
});

app.post('/api/tasks', (req, res) => {
  const { dayNumber, title_ar, title_en } = req.body;
  if (!dayNumber || !title_ar || !title_en) {
    return res.status(400).json({ error: 'dayNumber, title_ar, title_en are required' });
  }
  const db = getDb();
  const day = db
    .prepare('SELECT id FROM days WHERE user_id = ? AND day_number = ?')
    .get(req.userId, Number(dayNumber));
  if (!day) return res.status(404).json({ error: 'Day not found' });

  const info = db
    .prepare('INSERT INTO tasks (day_id, template_id, title_ar, title_en, user_id) VALUES (?, NULL, ?, ?, ?)')
    .run(day.id, title_ar, title_en, req.userId);

  res.json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/tasks/:id/toggle', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const task = db.prepare('SELECT id, completed FROM tasks WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const newCompleted = task.completed ? 0 : 1;
  const completedAt = newCompleted ? new Date().toISOString() : null;
  db.prepare('UPDATE tasks SET completed = ?, completed_at = ? WHERE id = ?').run(newCompleted, completedAt, id);
  res.json({ id, completed: !!newCompleted, completed_at: completedAt });
});

app.get('/api/stats', (req, res) => {
  const db = getDb();
  const userId = req.userId;

  const totals = db
    .prepare('SELECT COUNT(*) AS total, SUM(completed) AS done FROM tasks WHERE user_id = ?')
    .get(userId);
  const totalTasks = totals.total || 0;
  const doneTasks = totals.done || 0;

  const dayRows = db
    .prepare(
      `SELECT d.day_number AS day_number, d.date AS date, d.segment_id AS segment_id,
              COUNT(t.id) AS total, SUM(t.completed) AS done
       FROM days d LEFT JOIN tasks t ON t.day_id = d.id
       WHERE d.user_id = ?
       GROUP BY d.id ORDER BY d.day_number`
    )
    .all(userId);

  const dailyCompletion = dayRows.map((r) => ({
    day: r.day_number,
    date: r.date,
    rate: r.total > 0 ? Math.round((r.done / r.total) * 100) : 0,
  }));

  const segRows = db
    .prepare(
      `SELECT s.seg_index AS seg_index, s.title_ar AS title_ar, s.title_en AS title_en,
              COUNT(t.id) AS total, SUM(t.completed) AS done
       FROM segments s
       LEFT JOIN days d ON d.segment_id = s.id
       LEFT JOIN tasks t ON t.day_id = d.id
       WHERE s.user_id = ?
       GROUP BY s.id ORDER BY s.seg_index`
    )
    .all(userId);

  const segmentCompletion = segRows.map((r) => ({
    seg_index: r.seg_index,
    title_ar: r.title_ar,
    title_en: r.title_en,
    rate: r.total > 0 ? Math.round((r.done / r.total) * 100) : 0,
  }));

  // streak: only consider days up to today, "complete" day = all tasks done
  const today = todayStr();
  const eligible = dayRows.filter((r) => r.date <= today && r.total > 0);
  let longestStreak = 0;
  let running = 0;
  let currentStreak = 0;
  for (const r of eligible) {
    if (r.done === r.total) {
      running += 1;
      longestStreak = Math.max(longestStreak, running);
    } else {
      running = 0;
    }
  }
  for (let i = eligible.length - 1; i >= 0; i--) {
    if (eligible[i].done === eligible[i].total) currentStreak += 1;
    else break;
  }

  // weekly buckets: challenge weeks (days 1-7, 8-14, ...)
  const weeklyCompletion = [];
  for (let w = 0; w * 7 < TOTAL_DAYS; w++) {
    const daysInWeek = dayRows.filter((r) => r.day_number > w * 7 && r.day_number <= (w + 1) * 7);
    const total = daysInWeek.reduce((s, r) => s + r.total, 0);
    const done = daysInWeek.reduce((s, r) => s + (r.done || 0), 0);
    weeklyCompletion.push({
      week: w + 1,
      done,
      total,
      rate: total > 0 ? Math.round((done / total) * 100) : 0,
    });
  }

  // monthly buckets: calendar months of the challenge dates
  const monthlyMap = new Map();
  for (const r of dayRows) {
    const m = r.date.slice(0, 7);
    const cur = monthlyMap.get(m) || { month: m, done: 0, total: 0 };
    cur.total += r.total;
    cur.done += r.done || 0;
    monthlyMap.set(m, cur);
  }
  const monthlyCompletion = [...monthlyMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({ ...m, rate: m.total > 0 ? Math.round((m.done / m.total) * 100) : 0 }));

  res.json({
    totalTasks,
    doneTasks,
    overallRate: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
    dailyCompletion,
    segmentCompletion,
    weeklyCompletion,
    monthlyCompletion,
    currentStreak,
    longestStreak,
  });
});

const server = app.listen(PORT, () => {
  console.log(`Progress tracker running at http://localhost:${PORT}`);
});

function shutdown() {
  server.close(() => {
    getDb().close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
