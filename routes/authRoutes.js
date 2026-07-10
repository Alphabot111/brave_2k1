const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const db = require('../db/init');
const { redirectIfAuthed } = require('../middleware/auth');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many attempts. Please wait a while before trying again.',
});

const MAX_TOTAL_ACCOUNTS = 4;
const MAX_REGULAR_USERS = 3;

function countUsers() {
  return db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
}

function countRegularUsers() {
  return db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'user'`).get().c;
}

// ---------- Register ----------
router.get('/register', redirectIfAuthed, (req, res) => {
  const userCount = countUsers();
  if (userCount >= MAX_TOTAL_ACCOUNTS) {
    return res.render('register', { error: 'Registration is closed.', closed: true, values: {} });
  }
  res.render('register', { error: null, closed: false, values: {} });
});

router.post(
  '/register',
  redirectIfAuthed,
  loginLimiter,
  [
    body('username').trim().isLength({ min: 2, max: 30 }).matches(/^[A-Za-z0-9_ ]+$/).withMessage('Username must be 2-30 characters (letters, numbers, spaces, underscores).'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
    body('inviteCode').trim().notEmpty().withMessage('Invite code is required.'),
  ],
  (req, res) => {
    const userCount = countUsers();
    if (userCount >= MAX_TOTAL_ACCOUNTS) {
      return res.render('register', { error: 'Registration is closed.', closed: true, values: {} });
    }

    const errors = validationResult(req);
    const { username, password, inviteCode } = req.body;

    if (!errors.isEmpty()) {
      return res.render('register', {
        error: errors.array()[0].msg,
        closed: false,
        values: { username },
      });
    }

    const inviteRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'invite_code'`).get();
    const validInvite = inviteRow && inviteCode === inviteRow.value;
    if (!validInvite) {
      return res.render('register', { error: 'Invalid invitation code.', closed: false, values: { username } });
    }

    const existing = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(username);
    if (existing) {
      return res.render('register', { error: 'That username is already taken.', closed: false, values: { username } });
    }

    // Role assignment: "Linus" is always the one Admin. Everyone else is a regular User.
    const isLinus = username.trim().toLowerCase() === 'linus';
    const role = isLinus ? 'admin' : 'user';

    const adminExists = db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'admin'`).get().c > 0;
    const regularUserCount = countRegularUsers();
    if (role === 'admin' && adminExists) {
      return res.render('register', { error: 'The Admin account already exists.', closed: false, values: { username } });
    }
    if (role === 'user' && regularUserCount >= MAX_REGULAR_USERS) {
      return res.render('register', { error: `All ${MAX_REGULAR_USERS} User slots are already taken.`, closed: false, values: { username } });
    }

    const hash = bcrypt.hashSync(password, 12);
    const info = db.prepare(
      'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)'
    ).run(username.trim(), hash, role);

    db.prepare('INSERT INTO profiles (user_id, display_name) VALUES (?, ?)').run(info.lastInsertRowid, username.trim());
    db.prepare('INSERT INTO user_letters (user_id, content) VALUES (?, NULL)').run(info.lastInsertRowid);

    req.session.regenerate((err) => {
      if (err) return res.redirect('/register');
      req.session.userId = info.lastInsertRowid;
      req.session.role = role;
      req.session.username = username.trim();
      db.prepare("UPDATE users SET is_online = 1, session_id = ?, last_activity = datetime('now') WHERE id = ?")
        .run(req.sessionID, info.lastInsertRowid);
      return res.redirect(role === 'admin' ? '/admin' : '/dashboard');
    });
  }
);

// ---------- Login ----------
router.get('/login', redirectIfAuthed, (req, res) => {
  const sessionEnded = req.query.ended === '1';
  res.render('login', { error: null, values: {}, sessionEnded });
});

router.post(
  '/login',
  redirectIfAuthed,
  loginLimiter,
  [
    body('username').trim().notEmpty().withMessage('Username is required.'),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  (req, res) => {
    const errors = validationResult(req);
    const { username, password } = req.body;
    if (!errors.isEmpty()) {
      return res.render('login', { error: errors.array()[0].msg, values: { username } });
    }

    const user = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(username.trim());
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.render('login', { error: 'Incorrect username or password.', values: { username } });
    }

    db.prepare('UPDATE users SET last_login = datetime(\'now\') WHERE id = ?').run(user.id);
    db.prepare('INSERT INTO login_history (user_id, ip, user_agent) VALUES (?, ?, ?)').run(
      user.id,
      req.ip,
      req.get('User-Agent') || ''
    );

    req.session.regenerate((err) => {
      if (err) return res.redirect('/login');
      req.session.userId = user.id;
      req.session.role = user.role;
      req.session.username = user.username;
      db.prepare("UPDATE users SET is_online = 1, session_id = ?, last_activity = datetime('now') WHERE id = ?")
        .run(req.sessionID, user.id);
      return res.redirect(user.role === 'admin' ? '/admin' : '/dashboard');
    });
  }
);

// ---------- Logout ----------
router.post('/logout', (req, res) => {
  const userId = req.session && req.session.userId;
  if (userId) {
    db.prepare("UPDATE users SET is_online = 0, session_id = NULL WHERE id = ?").run(userId);
  }
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.redirect('/login');
  });
});

// ---------- Session status (used by client-side polling to detect a forced logout) ----------
router.get('/session/status', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ valid: false });
  }
  const user = db.prepare('SELECT id, role, session_id FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.status(401).json({ valid: false });
  if (user.role === 'user' && user.session_id && user.session_id !== req.sessionID) {
    return res.status(401).json({ valid: false });
  }
  return res.json({ valid: true });
});

module.exports = router;
