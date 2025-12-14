const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { db, runAsync, allAsync, getUserByEmail, createUser, setResetToken, findUserByResetToken, updateUserPassword } = require('./database');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const passport = require('passport');
const session = require('express-session');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const GitHubStrategy = require('passport-github2').Strategy;
// Apple OAuth often requires additional setup (private keys). Keep as optional placeholder.
let AppleStrategy;
try { AppleStrategy = require('passport-apple'); } catch (e) { /* optional */ }

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('.'));

// session (required by passport strategies)
// trust proxy if instructed (useful when behind a proxy like nginx)
if (process.env.TRUST_PROXY === '1' || process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// session (required by passport strategies)
app.use(session({
  name: process.env.SESSION_NAME || 'sid',
  secret: process.env.SESSION_SECRET || 'dev-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false, // set true if using https
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  }
}));
app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const rows = await allAsync('SELECT * FROM users WHERE id = ?', [id]);
    done(null, rows[0] || null);
  } catch (e) {
    done(e);
  }
});

// Passport strategies (Google)
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || '/auth/google/callback'
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      console.log('GoogleStrategy verify called for profile:', (profile && profile.emails && profile.emails[0] && profile.emails[0].value) || profile.id);
      const email = profile.emails && profile.emails[0] && profile.emails[0].value;
      if (!email) return done(new Error('No email from provider'));
      let user = await getUserByEmail(email);
      if (!user) {
        const id = await createUser(email, null, profile.displayName || null);
        user = { id, email, name: profile.displayName };
      }
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }));
}

// GitHub strategy
if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  passport.use(new GitHubStrategy({
    clientID: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
    callbackURL: process.env.GITHUB_CALLBACK_URL || '/auth/github/callback',
    scope: [ 'user:email' ]
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      console.log('GitHubStrategy verify called for profile id:', profile && profile.id);
      let email = null;
      if (profile.emails && profile.emails.length) email = profile.emails[0].value;
      if (!email && profile._json && profile._json.email) email = profile._json.email;
      if (!email) return done(new Error('No email from GitHub'));
      let user = await getUserByEmail(email);
      if (!user) {
        const id = await createUser(email, null, profile.displayName || profile.username || null);
        user = { id, email, name: profile.displayName || profile.username };
      }
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }));
}

// Apple strategy is advanced (requires private key/keys). If configured, you can add it similarly.

// JWT auth middleware
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Unauthorized' });
  const token = auth.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret');
    req.user = payload;
    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Add new expense (protected)
app.post('/api/add-expense', requireAuth, async (req, res) => {
  const { amount, category, description, date } = req.body;
  const userId = req.user && req.user.id;

  if (!amount || !category || !description || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const result = await runAsync(
      'INSERT INTO expenses (amount, category, description, date, user_id) VALUES (?, ?, ?, ?, ?)',
      [amount, category, description, date, userId]
    );
    res.json({ id: result.lastID, success: true });
  } catch (error) {
    console.error('Error adding expense:', error);
    res.status(500).json({ error: 'Failed to add expense' });
  }
});

// Local signup has been disabled in favor of OAuth-only authentication.
app.post('/api/signup', (req, res) => {
  res.status(410).json({ error: 'Local signup disabled. Use OAuth providers via /oauth.html' });
});

// Local login disabled
app.post('/api/login', (req, res) => {
  res.status(410).json({ error: 'Local login disabled. Use OAuth providers via /oauth.html' });
});

// Password reset disabled (local auth removed)
app.post('/api/request-reset', (req, res) => {
  res.status(410).json({ error: 'Password reset disabled. Local authentication is not supported.' });
});

// Reset password endpoint removed
app.post('/api/reset-password', (req, res) => {
  res.status(410).json({ error: 'Reset password disabled. Local authentication is not supported.' });
});

// OAuth placeholders (real OAuth requires provider keys & redirects)
// Google OAuth (register routes only when client id/secret present)
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  app.get('/auth/google/callback', passport.authenticate('google', { failureRedirect: '/oauth.html' }), (req, res) => {
    console.log('Google callback reached; sessionID=', req.sessionID, 'user=', req.user && req.user.email);
    const token = jwt.sign({ id: req.user.id, email: req.user.email }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: '7d' });
    res.redirect(`/oauth-success.html?token=${token}`);
  });
} else {
  console.warn('Google OAuth not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable.');
}

// GitHub OAuth (register routes only when client id/secret present)
if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  app.get('/auth/github', passport.authenticate('github', { scope: ['user:email'] }));
  app.get('/auth/github/callback', passport.authenticate('github', { failureRedirect: '/oauth.html' }), (req, res) => {
    console.log('GitHub callback reached; sessionID=', req.sessionID, 'user=', req.user && req.user.email);
    const token = jwt.sign({ id: req.user.id, email: req.user.email }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: '7d' });
    res.redirect(`/oauth-success.html?token=${token}`);
  });
} else {
  console.warn('GitHub OAuth not configured. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to enable.');
}

// Note: Apple OAuth requires additional configuration (service keys). Add when available.

// Return enabled OAuth providers to help the frontend render correct buttons
app.get('/auth/providers', (req, res) => {
  res.json({
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    apple: Boolean(false), // not implemented by default
    dev: Boolean(process.env.DEV_OAUTH === 'true' || process.env.NODE_ENV !== 'production')
  });
});

// Dev-only OAuth shortcut: create/lookup a test user and issue a JWT.
// Enabled when DEV_OAUTH=true OR NODE_ENV != 'production'. This is only
// intended for local development and testing of the OAuth flow.
if (process.env.DEV_OAUTH === 'true' || process.env.NODE_ENV !== 'production') {
  app.get('/auth/dev', async (req, res) => {
    try {
      // use a well-known dev email; create user if missing
      const devEmail = process.env.DEV_OAUTH_EMAIL || 'dev@example.com';
      let user = await getUserByEmail(devEmail);
      if (!user) {
        const id = await createUser(devEmail, null, 'Dev User');
        user = { id, email: devEmail, name: 'Dev User' };
      }
      const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: '7d' });
      return res.redirect(`/oauth-success.html?token=${token}`);
    } catch (err) {
      console.error('Dev auth error', err);
      return res.redirect('/login.html');
    }
  });
  console.log('Dev OAuth route /auth/dev enabled.');
}

// Get all expenses with optional filter
app.get('/api/expenses', requireAuth, async (req, res) => {
  const { category, startDate, endDate } = req.query;
  const userId = req.user && req.user.id;

  try {
    let query = 'SELECT id, amount, category, description, date FROM expenses WHERE user_id = ?';
    const params = [userId];

    if (category) {
      query += ' AND category = ?';
      params.push(category);
    }

    if (startDate) {
      query += ' AND date >= ?';
      params.push(startDate);
    }

    if (endDate) {
      query += ' AND date <= ?';
      params.push(endDate);
    }

    query += ' ORDER BY date DESC';

    const expenses = await allAsync(query, params);
    res.json(expenses);
  } catch (error) {
    console.error('Error fetching expenses:', error);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

// Get summary data (total, by category)
app.get('/api/summary', requireAuth, async (req, res) => {
  const { startDate, endDate } = req.query;

  try {
    let dateFilter = '';
    const params = [];


    const userId = req.user && req.user.id;
    if (startDate && endDate) {
      dateFilter = ' AND date BETWEEN ? AND ?';
      params.push(startDate, endDate);
    }

    // Total expenses (for this user)
    const totalResult = await allAsync(
      `SELECT SUM(amount) as total FROM expenses WHERE user_id = ? ${dateFilter}`,
      [userId].concat(params)
    );

    // By category (for this user)
    const byCategoryResult = await allAsync(
      `SELECT category, SUM(amount) as total FROM expenses WHERE user_id = ? ${dateFilter} GROUP BY category`,
      [userId].concat(params)
    );

    res.json({
      total: totalResult[0]?.total || 0,
      byCategory: byCategoryResult
    });
  } catch (error) {
    console.error('Error fetching summary:', error);
    res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

// Get weekly spending
app.get('/api/weekly-spending', requireAuth, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    let query = `
      SELECT 
        strftime('%W', date) as week,
        strftime('%Y', date) as year,
        SUM(amount) as total
      FROM expenses
    `;
    const params = [];

    const userId = req.user && req.user.id;
    if (startDate && endDate) {
      query += ' WHERE user_id = ? AND date BETWEEN ? AND ?';
      params.push(userId, startDate, endDate);
    } else {
      query += " WHERE user_id = ? AND date >= date('now', '-12 weeks')";
      params.push(userId);
    }

    query += " GROUP BY strftime('%Y-%W', date) ORDER BY year, week";

    const weeklyData = await allAsync(query, params);
    res.json(weeklyData);
  } catch (error) {
    console.error('Error fetching weekly spending:', error);
    res.status(500).json({ error: 'Failed to fetch weekly spending' });
  }
});

// Get monthly spending
app.get('/api/monthly-spending', requireAuth, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    let query = `
      SELECT 
        strftime('%m', date) as month,
        strftime('%Y', date) as year,
        SUM(amount) as total
      FROM expenses
    `;
    const params = [];

    const userId = req.user && req.user.id;
    if (startDate && endDate) {
      query += ' WHERE user_id = ? AND date BETWEEN ? AND ?';
      params.push(userId, startDate, endDate);
    } else {
      query += " WHERE user_id = ? AND date >= date('now', '-12 months')";
      params.push(userId);
    }

    query += " GROUP BY strftime('%Y-%m', date) ORDER BY year, month";

    const monthlyData = await allAsync(query, params);
    res.json(monthlyData);
  } catch (error) {
    console.error('Error fetching monthly spending:', error);
    res.status(500).json({ error: 'Failed to fetch monthly spending' });
  }
});

// Delete expense
app.delete('/api/expense/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const userId = req.user && req.user.id;

  try {
    const result = await runAsync('DELETE FROM expenses WHERE id = ? AND user_id = ?', [id, userId]);
    if (result.changes && result.changes > 0) res.json({ success: true });
    else res.status(404).json({ error: 'Not found or not authorized' });
  } catch (error) {
    console.error('Error deleting expense:', error);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

// Update expense
app.put('/api/expense/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const { amount, category, description, date } = req.body;
  const userId = req.user && req.user.id;

  if (!amount || !category || !description || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const result = await runAsync(
      'UPDATE expenses SET amount = ?, category = ?, description = ?, date = ? WHERE id = ? AND user_id = ?',
      [amount, category, description, date, id, userId]
    );
    if (result.changes && result.changes > 0) res.json({ success: true });
    else res.status(404).json({ error: 'Not found or not authorized' });
  } catch (error) {
    console.error('Error updating expense:', error);
    res.status(500).json({ error: 'Failed to update expense' });
  }
});

// Delete all expenses
app.delete('/api/all-expenses', requireAuth, async (req, res) => {
  const userId = req.user && req.user.id;
  try {
    await runAsync('DELETE FROM expenses WHERE user_id = ?', [userId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting all expenses:', error);
    res.status(500).json({ error: 'Failed to delete all expenses' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`📝 Open: http://localhost:${PORT}/expense-calc-db.html`);
});
