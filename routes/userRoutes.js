const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../db/init');
const { requireAuth } = require('../middleware/auth');
const { QUESTIONS, getSections } = require('../utils/questions');

const router = express.Router();

// Everything here requires login
router.use(requireAuth);

function getUser(req) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
}

// Smart landing route: sends the person to the correct step of their journey
router.get('/dashboard', (req, res) => {
  const user = getUser(req);
  if (user.role === 'admin') return res.redirect('/admin');

  if (!user.questions_completed) return res.redirect('/questions');
  if (!user.love_letter_seen) return res.redirect('/love-letter');
  if (!user.appreciation_seen) return res.redirect('/appreciation');
  if (!user.letter_submitted) return res.redirect('/write-letter');
  return res.redirect('/my-letters');
});

// ---------- Questionnaire ----------
router.get('/questions', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user') return res.redirect('/admin');
  if (user.questions_completed) return res.redirect('/dashboard');

  const answered = db.prepare('SELECT question_id, answer_text FROM questionnaire_answers WHERE user_id = ?').all(user.id);
  const answersMap = {};
  answered.forEach((a) => { answersMap[a.question_id] = a.answer_text; });

  res.render('questions', {
    questions: QUESTIONS,
    sections: getSections(),
    answersMap,
    title: 'A Few Questions',
  });
});

// Autosave a single answer (AJAX)
router.post('/questions/answer', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user' || user.questions_completed) {
    return res.status(400).json({ ok: false, error: 'Not available.' });
  }
  const { questionId, answer } = req.body;
  const valid = QUESTIONS.find((q) => q.id === questionId);
  if (!valid) return res.status(400).json({ ok: false, error: 'Unknown question.' });

  db.prepare(`
    INSERT INTO questionnaire_answers (user_id, question_id, answer_text, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, question_id) DO UPDATE SET answer_text = excluded.answer_text, updated_at = datetime('now')
  `).run(user.id, questionId, (answer || '').toString().slice(0, 5000));

  res.json({ ok: true });
});

// Mark questionnaire complete
router.post('/questions/complete', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user' || user.questions_completed) {
    return res.status(400).json({ ok: false });
  }
  const answered = db.prepare("SELECT COUNT(*) AS c FROM questionnaire_answers WHERE user_id = ? AND TRIM(IFNULL(answer_text, '')) != ''").get(user.id).c;
  if (answered < QUESTIONS.length) {
    return res.status(400).json({ ok: false, error: 'Please answer every question first.' });
  }
  db.prepare('UPDATE users SET questions_completed = 1 WHERE id = ?').run(user.id);
  res.json({ ok: true, redirect: '/love-letter' });
});

// ---------- Love Letter ----------
router.get('/love-letter', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user' || !user.questions_completed) return res.redirect('/dashboard');
  const letter = db.prepare('SELECT * FROM love_letters ORDER BY id DESC LIMIT 1').get();

  if (!user.love_letter_seen) {
    db.prepare('UPDATE users SET love_letter_seen = 1 WHERE id = ?').run(user.id);
  }

  res.render('loveLetter', { letter, title: 'For You', rereading: !!user.appreciation_seen });
});

// ---------- Appreciation Letter ----------
router.get('/appreciation', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user' || !user.love_letter_seen) return res.redirect('/dashboard');
  const row = db.prepare(`SELECT value FROM app_settings WHERE key = 'appreciation_body'`).get();

  if (!user.appreciation_seen) {
    db.prepare('UPDATE users SET appreciation_seen = 1 WHERE id = ?').run(user.id);
  }

  res.render('appreciation', { body: row ? row.value : '', title: 'Thank You' });
});

// ---------- Write A Letter Back ----------
router.get('/write-letter', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user' || !user.appreciation_seen) return res.redirect('/dashboard');
  const letter = db.prepare('SELECT * FROM user_letters WHERE user_id = ?').get(user.id);
  res.render('writeLetter', { letter, title: 'A Letter From You', justSubmitted: false });
});

router.post('/write-letter/autosave', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user') return res.status(400).json({ ok: false });
  const { content } = req.body;
  db.prepare(`
    UPDATE user_letters SET content = ?, updated_at = datetime('now') WHERE user_id = ?
  `).run((content || '').toString().slice(0, 20000), user.id);
  res.json({ ok: true });
});

router.post('/write-letter/submit', [body('content').trim().isLength({ min: 1, max: 20000 })], (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user') return res.status(400).json({ ok: false });
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: 'Please write something before submitting.' });

  db.prepare(`
    UPDATE user_letters SET content = ?, submitted_at = datetime('now'), updated_at = datetime('now') WHERE user_id = ?
  `).run(req.body.content, user.id);
  db.prepare('UPDATE users SET letter_submitted = 1 WHERE id = ?').run(user.id);

  res.json({ ok: true, redirect: '/thank-you' });
});

// ---------- Thank You (shown once right after submission) ----------
router.get('/thank-you', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user' || !user.letter_submitted) return res.redirect('/dashboard');
  res.render('thankYou', { title: 'Thank You' });
});

// ---------- My Letters (permanent home after everything is done) ----------
router.get('/my-letters', (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user') return res.redirect('/admin');
  if (!user.letter_submitted) return res.redirect('/dashboard');

  const loveLetter = db.prepare('SELECT * FROM love_letters ORDER BY id DESC LIMIT 1').get();
  const appreciation = db.prepare(`SELECT value FROM app_settings WHERE key = 'appreciation_body'`).get();
  const myLetter = db.prepare('SELECT * FROM user_letters WHERE user_id = ?').get(user.id);

  res.render('myLetters', {
    loveLetter,
    appreciationBody: appreciation ? appreciation.value : '',
    myLetter,
    title: 'My Letters',
  });
});

router.post('/my-letters/update', [body('content').trim().isLength({ min: 1, max: 20000 })], (req, res) => {
  const user = getUser(req);
  if (user.role !== 'user' || !user.letter_submitted) return res.status(400).json({ ok: false });
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: 'Letter cannot be empty.' });

  db.prepare(`
    UPDATE user_letters SET content = ?, updated_at = datetime('now') WHERE user_id = ?
  `).run(req.body.content, user.id);

  res.json({ ok: true });
});

module.exports = router;
