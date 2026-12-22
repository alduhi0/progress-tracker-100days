const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, '..', 'data', 'tracker.db');
const TOTAL_DAYS = 100;
const SEGMENT_SIZE = 10;
const SESSION_DAYS = 30;

let db;

function getDb() {
  if (db) return db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const conn = new DatabaseSync(DB_PATH);
  try {
    db = conn;
    conn.exec('PRAGMA journal_mode = DELETE;');
    ensureSchema();
    migrateToMultiUser();
  } catch (err) {
    db = undefined;
    conn.close();
    throw err;
  }
  return db;
}

function ensureSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS segments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seg_index INTEGER NOT NULL,
      start_day INTEGER NOT NULL,
      end_day INTEGER NOT NULL,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS days (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day_number INTEGER NOT NULL UNIQUE,
      segment_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      FOREIGN KEY (segment_id) REFERENCES segments(id)
    );
    CREATE TABLE IF NOT EXISTS task_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      is_recurring INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day_id INTEGER NOT NULL,
      template_id INTEGER,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      FOREIGN KEY (day_id) REFERENCES days(id),
      FOREIGN KEY (template_id) REFERENCES task_templates(id)
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id INTEGER NOT NULL,
      key TEXT NOT NULL,
      value TEXT,
      PRIMARY KEY (user_id, key)
    );
  `);
}

function tableHasColumn(table, column) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((c) => c.name === column);
}

// One-time migration: add user_id to data tables. The `days` table needs a
// rebuild because its original UNIQUE(day_number) must become UNIQUE(user_id, day_number).
function migrateToMultiUser() {
  if (!tableHasColumn('users', 'recovery_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN recovery_hash TEXT');
    db.exec('ALTER TABLE users ADD COLUMN recovery_salt TEXT');
  }
  if (!tableHasColumn('segments', 'user_id')) {
    db.exec('ALTER TABLE segments ADD COLUMN user_id INTEGER');
  }
  if (!tableHasColumn('task_templates', 'user_id')) {
    db.exec('ALTER TABLE task_templates ADD COLUMN user_id INTEGER');
  }
  if (!tableHasColumn('tasks', 'user_id')) {
    db.exec('ALTER TABLE tasks ADD COLUMN user_id INTEGER');
  }
  for (const table of ['tasks', 'task_templates']) {
    if (!tableHasColumn(table, 'title_de')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN title_de TEXT`);
    }
  }
  if (!tableHasColumn('days', 'user_id')) {
    // node:sqlite enforces foreign keys by default; the table rebuild
    // (DROP old days while tasks still reference it) requires them off.
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE days_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          day_number INTEGER NOT NULL,
          segment_id INTEGER NOT NULL,
          date TEXT NOT NULL,
          user_id INTEGER,
          UNIQUE (user_id, day_number),
          FOREIGN KEY (segment_id) REFERENCES segments(id)
        );
        INSERT INTO days_new (id, day_number, segment_id, date, user_id)
          SELECT id, day_number, segment_id, date, NULL FROM days;
        DROP TABLE days;
        ALTER TABLE days_new RENAME TO days;
      `);
      db.exec('COMMIT');
      db.exec('PRAGMA foreign_keys = ON;');
    } catch (err) {
      db.exec('ROLLBACK');
      db.exec('PRAGMA foreign_keys = ON;');
      throw err;
    }
  }
}

// ---------- global (legacy/orphan) settings ----------

function getSetting(key) {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setSetting(key, value) {
  getDb()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

// ---------- per-user settings ----------

function getUserSetting(userId, key) {
  const row = getDb()
    .prepare('SELECT value FROM user_settings WHERE user_id = ? AND key = ?')
    .get(userId, key);
  return row ? row.value : null;
}

function setUserSetting(userId, key, value) {
  getDb()
    .prepare(
      'INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value'
    )
    .run(userId, key, String(value));
}

function isSetupDone(userId) {
  return getUserSetting(userId, 'setup_done') === '1';
}

// ---------- auth ----------

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function hasOrphanData() {
  const database = getDb();
  const row = database.prepare('SELECT COUNT(*) AS c FROM days WHERE user_id IS NULL').get();
  return row.c > 0 && getSetting('setup_done') === '1';
}

// Assign pre-auth (orphan) challenge data to the given user.
function adoptOrphanData(userId) {
  const database = getDb();
  database.exec('BEGIN');
  try {
    database.prepare('UPDATE segments SET user_id = ? WHERE user_id IS NULL').run(userId);
    database.prepare('UPDATE days SET user_id = ? WHERE user_id IS NULL').run(userId);
    database.prepare('UPDATE task_templates SET user_id = ? WHERE user_id IS NULL').run(userId);
    database.prepare('UPDATE tasks SET user_id = ? WHERE user_id IS NULL').run(userId);
    for (const key of ['start_date', 'setup_done', 'language']) {
      const val = getSetting(key);
      if (val !== null) setUserSetting(userId, key, val);
    }
    database.exec('COMMIT');
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }
}

function createUser(username, password) {
  const database = getDb();
  if (!username || username.trim().length < 3) throw new Error('username_too_short');
  if (!password || password.length < 6) throw new Error('password_too_short');
  const existing = database.prepare('SELECT id FROM users WHERE username = ?').get(username.trim());
  if (existing) throw new Error('username_taken');

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  const info = database
    .prepare('INSERT INTO users (username, password_hash, salt, created_at) VALUES (?, ?, ?, ?)')
    .run(username.trim(), hash, salt, new Date().toISOString());
  const userId = Number(info.lastInsertRowid);

  const userCount = database.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 1 && hasOrphanData()) {
    adoptOrphanData(userId);
  }
  return userId;
}

function verifyUser(username, password) {
  const database = getDb();
  const user = database
    .prepare('SELECT id, password_hash, salt FROM users WHERE username = ?')
    .get((username || '').trim());
  if (!user) return null;
  const hash = hashPassword(password || '', user.salt);
  const ok = crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.password_hash, 'hex'));
  return ok ? user.id : null;
}

function changePassword(userId, currentPassword, newPassword) {
  const database = getDb();
  if (!newPassword || newPassword.length < 6) throw new Error('password_too_short');
  const user = database.prepare('SELECT password_hash, salt FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('user_not_found');
  const hash = hashPassword(currentPassword || '', user.salt);
  const ok = crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.password_hash, 'hex'));
  if (!ok) throw new Error('wrong_current_password');
  const salt = crypto.randomBytes(16).toString('hex');
  database
    .prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?')
    .run(hashPassword(newPassword, salt), salt, userId);
}

// Generates a new recovery code, stores only its hash, returns plaintext once.
function generateRecoveryCode(userId) {
  const database = getDb();
  const code = crypto.randomBytes(6).toString('hex').toUpperCase(); // 12 chars
  const salt = crypto.randomBytes(16).toString('hex');
  database
    .prepare('UPDATE users SET recovery_hash = ?, recovery_salt = ? WHERE id = ?')
    .run(hashPassword(code, salt), salt, userId);
  return code;
}

// One-time use: on success the code is cleared and all sessions revoked.
function resetPasswordWithRecovery(username, recoveryCode, newPassword) {
  const database = getDb();
  if (!newPassword || newPassword.length < 6) throw new Error('password_too_short');
  const user = database
    .prepare('SELECT id, recovery_hash, recovery_salt FROM users WHERE username = ?')
    .get((username || '').trim());
  if (!user || !user.recovery_hash) throw new Error('invalid_recovery');
  const hash = hashPassword((recoveryCode || '').trim().toUpperCase(), user.recovery_salt);
  const ok = crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.recovery_hash, 'hex'));
  if (!ok) throw new Error('invalid_recovery');
  const salt = crypto.randomBytes(16).toString('hex');
  database
    .prepare('UPDATE users SET password_hash = ?, salt = ?, recovery_hash = NULL, recovery_salt = NULL WHERE id = ?')
    .run(hashPassword(newPassword, salt), salt, user.id);
  database.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
}

function getAccountInfo(userId) {
  const database = getDb();
  const user = database
    .prepare('SELECT username, created_at, recovery_hash FROM users WHERE id = ?')
    .get(userId);
  if (!user) return null;
  return {
    username: user.username,
    createdAt: user.created_at,
    hasRecoveryCode: !!user.recovery_hash,
    displayName: getUserSetting(userId, 'display_name') || '',
    startDate: getUserSetting(userId, 'start_date'),
  };
}

function verifyPasswordById(userId, password) {
  const database = getDb();
  const user = database.prepare('SELECT password_hash, salt FROM users WHERE id = ?').get(userId);
  if (!user) return false;
  const hash = hashPassword(password || '', user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.password_hash, 'hex'));
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  getDb().prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires);
  return token;
}

function getSession(token) {
  if (!token) return null;
  const database = getDb();
  const s = database
    .prepare(
      `SELECT s.token, s.user_id, s.expires_at, u.username
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!s) return null;
  if (s.expires_at < new Date().toISOString()) {
    database.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return s;
}

function deleteSession(token) {
  if (token) getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

// ---------- challenge data ----------

// A task needs one title; translations are optional and fall back to it.
function readTitles(input) {
  const clean = (v) => (typeof v === 'string' ? v.trim() : '');
  const ar = clean(input.title_ar);
  const en = clean(input.title_en);
  const de = clean(input.title_de);
  const any = clean(input.title) || en || de || ar;
  if (!any) return null;
  return { title_ar: ar || any, title_en: en || any, title_de: de || any };
}

function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function runSetup({ userId, startDate, recurringTasks }) {
  const database = getDb();
  if (isSetupDone(userId)) {
    throw new Error('Setup already completed');
  }
  const titles = Array.isArray(recurringTasks) ? recurringTasks.map(readTitles).filter(Boolean) : [];
  if (!startDate || titles.length === 0) {
    throw new Error('startDate and at least one recurring task are required');
  }

  const insertSegment = database.prepare(
    'INSERT INTO segments (seg_index, start_day, end_day, title_ar, title_en, user_id) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const insertDay = database.prepare(
    'INSERT INTO days (day_number, segment_id, date, user_id) VALUES (?, ?, ?, ?)'
  );
  const insertTemplate = database.prepare(
    'INSERT INTO task_templates (title_ar, title_en, title_de, is_recurring, user_id) VALUES (?, ?, ?, 1, ?)'
  );
  const insertTask = database.prepare(
    'INSERT INTO tasks (day_id, template_id, title_ar, title_en, title_de, user_id) VALUES (?, ?, ?, ?, ?, ?)'
  );

  database.exec('BEGIN');
  try {
    const templateIds = titles.map((t) => {
      const info = insertTemplate.run(t.title_ar, t.title_en, t.title_de, userId);
      return { id: Number(info.lastInsertRowid), ...t };
    });

    for (let seg = 1; seg <= TOTAL_DAYS / SEGMENT_SIZE; seg++) {
      const startDay = (seg - 1) * SEGMENT_SIZE + 1;
      const endDay = seg * SEGMENT_SIZE;
      const segInfo = insertSegment.run(seg, startDay, endDay, `المرحلة ${seg}`, `Segment ${seg}`, userId);
      const segmentId = Number(segInfo.lastInsertRowid);

      for (let dayNum = startDay; dayNum <= endDay; dayNum++) {
        const date = addDays(startDate, dayNum - 1);
        const dayInfo = insertDay.run(dayNum, segmentId, date, userId);
        const dayId = Number(dayInfo.lastInsertRowid);
        for (const tpl of templateIds) {
          insertTask.run(dayId, tpl.id, tpl.title_ar, tpl.title_en, tpl.title_de, userId);
        }
      }
    }

    setUserSetting(userId, 'start_date', startDate);
    setUserSetting(userId, 'setup_done', '1');
    database.exec('COMMIT');
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }
}

// Reset only this user's challenge (keeps their account, language, reminder prefs).
function resetAll(userId) {
  const database = getDb();
  database.exec('BEGIN');
  try {
    database.prepare('DELETE FROM tasks WHERE user_id = ?').run(userId);
    database.prepare('DELETE FROM task_templates WHERE user_id = ?').run(userId);
    database.prepare('DELETE FROM days WHERE user_id = ?').run(userId);
    database.prepare('DELETE FROM segments WHERE user_id = ?').run(userId);
    database.prepare("DELETE FROM user_settings WHERE user_id = ? AND key IN ('start_date','setup_done','goal')").run(userId);
    database.exec('COMMIT');
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }
}

function addRecurringTask({ userId, title_ar, title_en, title_de, fromDay, toDay }) {
  const database = getDb();
  const from = Math.max(1, Math.min(fromDay, TOTAL_DAYS));
  const to = Math.max(from, Math.min(toDay, TOTAL_DAYS));

  database.exec('BEGIN');
  try {
    const tplInfo = database
      .prepare('INSERT INTO task_templates (title_ar, title_en, title_de, is_recurring, user_id) VALUES (?, ?, ?, 1, ?)')
      .run(title_ar, title_en, title_de, userId);
    const templateId = Number(tplInfo.lastInsertRowid);

    const dayStmt = database.prepare('SELECT id FROM days WHERE user_id = ? AND day_number = ?');
    const insertTask = database.prepare(
      'INSERT INTO tasks (day_id, template_id, title_ar, title_en, title_de, user_id) VALUES (?, ?, ?, ?, ?, ?)'
    );

    let added = 0;
    for (let d = from; d <= to; d++) {
      const day = dayStmt.get(userId, d);
      if (day) {
        insertTask.run(day.id, templateId, title_ar, title_en, title_de, userId);
        added++;
      }
    }
    database.exec('COMMIT');
    return { templateId, fromDay: from, toDay: to, added };
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }
}

module.exports = {
  getDb,
  getSetting,
  setSetting,
  getUserSetting,
  setUserSetting,
  isSetupDone,
  runSetup,
  resetAll,
  addRecurringTask,
  readTitles,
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
  hasOrphanData,
  TOTAL_DAYS,
  SEGMENT_SIZE,
};
