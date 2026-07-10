const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'foryou.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','user')),
  questions_completed INTEGER NOT NULL DEFAULT 0,
  love_letter_seen INTEGER NOT NULL DEFAULT 0,
  appreciation_seen INTEGER NOT NULL DEFAULT 0,
  letter_submitted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login TEXT
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY,
  display_name TEXT,
  bio TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS questionnaire_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  answer_text TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, question_id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS love_letters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_letters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  content TEXT,
  submitted_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS login_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`);

// Seed default invite code + default love letter + default appreciation letter if not present
const inviteRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'invite_code'`).get();
if (!inviteRow) {
  db.prepare(`INSERT INTO app_settings (key, value) VALUES ('invite_code', ?)`)
    .run(process.env.INVITE_CODE || 'FOREVER2026');
}

const loveLetterRow = db.prepare(`SELECT * FROM love_letters LIMIT 1`).get();
if (!loveLetterRow) {
  db.prepare(`INSERT INTO love_letters (title, body) VALUES (?, ?)`).run(
    'For You',
    `There are things I have wanted to say for a while, and I've never quite found the right moment, so I'm putting them here instead.

Knowing you has been one of the genuinely good parts of my life. The way you think about things, the way you care for the people around you, the way you laugh at the things that actually deserve laughing at - I notice all of it, more than you probably realize.

I want to be honest with you: I like you. Not in a small way. In the way where your name shows up in my thoughts uninvited, and I don't mind.

I'm not telling you this to put you on the spot, or because I expect anything back. You don't owe me a particular answer, or any answer at all right away. I just didn't want to keep it to myself anymore, and I wanted you to hear it from me, plainly, without games.

Whatever you decide, and whatever happens next, I'm grateful you're in my life at all.

With all my honesty,
Me`
  );
}

const appreciationRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'appreciation_body'`).get();
if (!appreciationRow) {
  db.prepare(`INSERT INTO app_settings (key, value) VALUES ('appreciation_body', ?)`).run(
    `Thank you for taking the time to answer every question honestly and thoughtfully - it means more to me than you know.

Thank you for your friendship, which I never take for granted.

Thank you for your kindness, which shows up in small ways that most people never notice, but I do.

Thank you for your smile, which has a way of making an ordinary day feel like a good one.

And thank you, simply, for being part of my life. Whatever this becomes, I'm glad you're in it.`
  );
}

// --- Session-management migration (additive only, does not alter existing columns) ---
const userColumns = db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name);
if (!userColumns.includes('is_online')) {
  db.exec(`ALTER TABLE users ADD COLUMN is_online INTEGER NOT NULL DEFAULT 0`);
}
if (!userColumns.includes('session_id')) {
  db.exec(`ALTER TABLE users ADD COLUMN session_id TEXT`);
}
if (!userColumns.includes('last_activity')) {
  db.exec(`ALTER TABLE users ADD COLUMN last_activity TEXT`);
}

module.exports = db;
