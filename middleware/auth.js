const db = require('../db/init');

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) return res.redirect('/login');

  // Cross-check against the DB session record. If an admin has force-logged-out
  // this user, session_id will no longer match (or will be null) even in the
  // rare case the session store row hasn't been fully purged yet.
  const user = db.prepare('SELECT id, role, session_id FROM users WHERE id = ?').get(req.session.userId);
  if (!user) {
    return req.session.destroy(() => res.redirect('/login'));
  }
  if (user.role === 'user' && user.session_id && user.session_id !== req.sessionID) {
    return req.session.destroy(() => res.redirect('/login?ended=1'));
  }

  // Keep "online" status + last activity current for session-management visibility.
  db.prepare("UPDATE users SET is_online = 1, last_activity = datetime('now'), session_id = ? WHERE id = ?")
    .run(req.sessionID, user.id);

  return next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session || !req.session.userId) return res.redirect('/login');
    if (req.session.role !== role) {
      return res.status(403).render('error/403', {
        title: 'Forbidden',
        message: 'You do not have permission to view this page.',
      });
    }
    return next();
  };
}

function redirectIfAuthed(req, res, next) {
  if (req.session && req.session.userId) {
    if (req.session.role === 'admin') return res.redirect('/admin');
    return res.redirect('/dashboard');
  }
  return next();
}

module.exports = { requireAuth, requireRole, redirectIfAuthed };
