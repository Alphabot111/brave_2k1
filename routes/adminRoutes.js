const express = require('express');
const bcrypt = require('bcrypt');
const { body, validationResult } = require('express-validator');
const db = require('../db/init');
const { requireAuth, requireRole } = require('../middleware/auth');
const { QUESTIONS } = require('../utils/questions');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

function getUsersOverview() {
  return db.prepare(`
    SELECT id, username, role, questions_completed, letter_submitted, last_login, created_at,
           is_online, session_id, last_activity
    FROM users ORDER BY role DESC, username ASC
  `).all();
}

function getRegularUsers() {
  return getUsersOverview().filter((u) => u.role === 'user');
}

// Looks up a specific regular ("User" role) account by id. Returns undefined
// if the id doesn't exist or belongs to the Admin - callers should treat that
// as "not found" so one user can never be substituted for another by guessing ids.
function getRegularUserById(userId) {
  return getRegularUsers().find((u) => u.id === userId);
}

function answeredCountFor(userId) {
  return db.prepare("SELECT COUNT(*) AS c FROM questionnaire_answers WHERE user_id = ? AND TRIM(IFNULL(answer_text,'')) != ''").get(userId).c;
}

// ---------- Dashboard / Overview ----------
router.get('/', (req, res) => {
  const users = getUsersOverview();
  const regularUsers = getRegularUsers().map((u) => ({
    ...u,
    answeredCount: answeredCountFor(u.id),
  }));

  res.render('admin/dashboard', {
    title: 'Admin Dashboard',
    users,
    regularUsers,
    totalQuestions: QUESTIONS.length,
  });
});

// ---------- Questionnaire Answers ----------
router.get('/answers', (req, res) => {
  const regularUsers = getRegularUsers().map((u) => ({
    ...u,
    answeredCount: answeredCountFor(u.id),
  }));
  res.render('admin/answersList', { title: 'Answers', regularUsers, totalQuestions: QUESTIONS.length });
});

router.get('/answers/:userId', (req, res) => {
  const targetUser = getRegularUserById(parseInt(req.params.userId, 10));
  if (!targetUser) {
    return res.status(404).render('error/404', { title: 'Not Found' });
  }

  const rows = db.prepare('SELECT question_id, answer_text, updated_at FROM questionnaire_answers WHERE user_id = ?').all(targetUser.id);
  const map = {};
  rows.forEach((r) => { map[r.question_id] = r; });
  let answers = QUESTIONS.map((q) => ({
    id: q.id,
    section: q.section,
    prompt: q.prompt,
    answer: map[q.id] ? map[q.id].answer_text : '',
    updated_at: map[q.id] ? map[q.id].updated_at : null,
  }));

  const search = (req.query.q || '').toLowerCase().trim();
  const filtered = search
    ? answers.filter((a) => a.prompt.toLowerCase().includes(search) || (a.answer || '').toLowerCase().includes(search))
    : answers;

  res.render('admin/answers', { title: `${targetUser.username}'s Answers`, answers: filtered, search: req.query.q || '', her: targetUser });
});

router.get('/answers/:userId/export.json', (req, res) => {
  const targetUser = getRegularUserById(parseInt(req.params.userId, 10));
  if (!targetUser) return res.status(404).json({ error: 'Not found' });

  const rows = db.prepare('SELECT question_id, answer_text, updated_at FROM questionnaire_answers WHERE user_id = ?').all(targetUser.id);
  const map = {};
  rows.forEach((r) => { map[r.question_id] = r; });
  const data = QUESTIONS.map((q) => ({
    section: q.section,
    question: q.prompt,
    answer: map[q.id] ? map[q.id].answer_text : '',
  }));
  res.setHeader('Content-Disposition', `attachment; filename="${targetUser.username}-answers.json"`);
  res.json(data);
});

// ---------- Letters ----------
router.get('/letter', (req, res) => {
  const regularUsers = getRegularUsers();
  res.render('admin/letterList', { title: 'Letters', regularUsers });
});

router.get('/letter/:userId', (req, res) => {
  const targetUser = getRegularUserById(parseInt(req.params.userId, 10));
  if (!targetUser) {
    return res.status(404).render('error/404', { title: 'Not Found' });
  }
  const letter = db.prepare('SELECT * FROM user_letters WHERE user_id = ?').get(targetUser.id);
  res.render('admin/letter', { title: `${targetUser.username}'s Letter`, letter, her: targetUser });
});

router.post('/letter/:userId/update', [body('content').trim().isLength({ max: 20000 })], (req, res) => {
  const targetUser = getRegularUserById(parseInt(req.params.userId, 10));
  if (!targetUser) return res.status(404).json({ ok: false, error: 'Not found' });
  db.prepare(`UPDATE user_letters SET content = ?, updated_at = datetime('now') WHERE user_id = ?`).run(req.body.content, targetUser.id);
  res.json({ ok: true });
});

router.post('/letter/:userId/delete', (req, res) => {
  const targetUser = getRegularUserById(parseInt(req.params.userId, 10));
  if (!targetUser) return res.status(404).json({ ok: false, error: 'Not found' });
  db.prepare(`UPDATE user_letters SET content = NULL, submitted_at = NULL, updated_at = datetime('now') WHERE user_id = ?`).run(targetUser.id);
  db.prepare(`UPDATE users SET letter_submitted = 0 WHERE id = ?`).run(targetUser.id);
  res.json({ ok: true });
});

// ---------- Users ----------
router.get('/users', (req, res) => {
  const users = getUsersOverview();
  const withHistory = users.map((u) => {
    const history = db.prepare('SELECT ip, user_agent, created_at FROM login_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(u.id);
    return { ...u, history };
  });
  res.render('admin/users', { title: 'Users', users: withHistory });
});

// ---------- Settings ----------
router.get('/settings', (req, res) => {
  const inviteRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'invite_code'`).get();
  const currentLetter = db.prepare('SELECT * FROM love_letters ORDER BY id DESC LIMIT 1').get();
  res.render('admin/settings', {
    title: 'Settings',
    inviteCode: inviteRow ? inviteRow.value : '',
    currentLetter,
    error: null,
    success: null,
  });
});

router.post('/settings/invite-code', [body('inviteCode').trim().isLength({ min: 6, max: 40 })], (req, res) => {
  const errors = validationResult(req);
  const inviteRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'invite_code'`).get();
  const currentLetter = db.prepare('SELECT * FROM love_letters ORDER BY id DESC LIMIT 1').get();
  if (!errors.isEmpty()) {
    return res.render('admin/settings', {
      title: 'Settings', inviteCode: inviteRow ? inviteRow.value : '', currentLetter, error: 'Invite code must be 6-40 characters.', success: null,
    });
  }
  db.prepare(`UPDATE app_settings SET value = ? WHERE key = 'invite_code'`).run(req.body.inviteCode);
  res.render('admin/settings', { title: 'Settings', inviteCode: req.body.inviteCode, currentLetter, error: null, success: 'Invitation code updated.' });
});

router.post('/settings/password', [
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters.'),
], (req, res) => {
  const inviteRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'invite_code'`).get();
  const currentLetter = db.prepare('SELECT * FROM love_letters ORDER BY id DESC LIMIT 1').get();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.render('admin/settings', { title: 'Settings', inviteCode: inviteRow.value, currentLetter, error: errors.array()[0].msg, success: null });
  }
  if (!bcrypt.compareSync(req.body.currentPassword, user.password_hash)) {
    return res.render('admin/settings', { title: 'Settings', inviteCode: inviteRow.value, currentLetter, error: 'Current password is incorrect.', success: null });
  }
  const hash = bcrypt.hashSync(req.body.newPassword, 12);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
  res.render('admin/settings', { title: 'Settings', inviteCode: inviteRow.value, currentLetter, error: null, success: 'Password updated successfully.' });
});

router.post('/settings/love-letter', [body('title').trim().isLength({ min: 1, max: 200 }), body('body').trim().isLength({ min: 1, max: 20000 })], (req, res) => {
  const errors = validationResult(req);
  const inviteRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'invite_code'`).get();
  if (!errors.isEmpty()) {
    const currentLetter = db.prepare('SELECT * FROM love_letters ORDER BY id DESC LIMIT 1').get();
    return res.render('admin/settings', { title: 'Settings', inviteCode: inviteRow.value, currentLetter, error: 'Letter title and body are required.', success: null });
  }
  db.prepare(`UPDATE love_letters SET title = ?, body = ?, updated_at = datetime('now') WHERE id = (SELECT id FROM love_letters ORDER BY id DESC LIMIT 1)`).run(req.body.title, req.body.body);
  const currentLetter = db.prepare('SELECT * FROM love_letters ORDER BY id DESC LIMIT 1').get();
  res.render('admin/settings', { title: 'Settings', inviteCode: inviteRow.value, currentLetter, error: null, success: 'Love letter updated.' });
});

// ---------- Active Session Management ----------
// Only the Admin can reach this (router-level requireRole('admin') above).
router.post('/sessions/force-logout', (req, res) => {
  const userId = parseInt(req.body.userId, 10);
  const targetUser = getRegularUserById(userId);
  if (!targetUser) return res.status(404).json({ ok: false, error: 'No such user account.' });

  if (!targetUser.is_online || !targetUser.session_id) {
    return res.status(400).json({ ok: false, error: 'That user is not currently online.' });
  }

  const sessionIdToDestroy = targetUser.session_id;

  // Mark offline / clear the tracked session immediately, regardless of what
  // happens with the underlying store cleanup below.
  db.prepare('UPDATE users SET is_online = 0, session_id = NULL WHERE id = ?').run(targetUser.id);

  req.sessionStore.destroy(sessionIdToDestroy, (err) => {
    if (err) {
      // The DB-side flag is already cleared, so requireAuth's cross-check will
      // still catch and invalidate this session on the user's very next request
      // even if the store cleanup itself had an issue.
      console.error('Error destroying session from store:', err);
    }
    return res.json({ ok: true });
  });
});

module.exports = router;
