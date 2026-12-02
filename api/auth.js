const crypto = require('crypto');
const {
  getDb,
  reply,
  parseBody,
  cleanText,
  normalizeEmail,
  isValidEmail,
  hashPassword,
  verifyPassword,
  safeEqualText,
  verifyOrigin,
  getClientIp,
  checkRateLimit,
  createSession,
  getSession,
  clearSessionCookie,
  revokeSessionById,
  appendAuditLog
} = require('./_lib/security');

function verifyAdminCredentials(email, password) {
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || '');
  if (!adminEmail || email !== adminEmail) return false;
  const adminHash = process.env.ADMIN_PASSWORD_HASH || '';
  if (adminHash && verifyPassword(password, adminHash)) return true;
  const adminPlain = process.env.ADMIN_PASSWORD || '';
  if (adminPlain && adminPlain.length >= 10 && safeEqualText(password, adminPlain)) return true;
  return false;
}

module.exports = async function handler(req, res) {
  if (!verifyOrigin(req)) {
    return reply(res, 403, { error: 'Blocked cross-origin request.' });
  }

  try {
    const db = await getDb();

    if (req.method === 'GET') {
      const session = await getSession(req, db);
      if (!session) return reply(res, 401, { authenticated: false, error: 'Not signed in.' });
      return reply(res, 200, {
        authenticated: true,
        user: {
          id: session.userId,
          name: session.name,
          email: session.email,
          role: session.role
        }
      });
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return reply(res, 405, { error: 'Method not allowed.' });
    }

    const contentType = String((req.headers && req.headers['content-type']) || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return reply(res, 415, { error: 'Content-Type must be application/json.' });
    }

    const body = parseBody(req);
    if (!body) return reply(res, 400, { error: 'Invalid JSON body.' });

    const action = String(body.action || '');
    const ip = getClientIp(req);

    if (action === 'logout') {
      const session = await getSession(req, db);
      if (session) {
        await revokeSessionById(db, session.sid, session.userId);
        await appendAuditLog(db, { type: 'logout', actor: session.email, detail: `Role: ${session.role}` });
      }
      clearSessionCookie(req, res);
      return reply(res, 200, { ok: true });
    }

    if (action === 'register') {
      const allowed = await checkRateLimit(db, `register:${ip}`, 10, 900);
      if (!allowed) return reply(res, 429, { error: 'Too many signup attempts. Try again later.' });

      const name = cleanText(body.name, 60);
      const email = normalizeEmail(body.email);
      const password = String(body.password || '');

      if (name.length < 2) return reply(res, 400, { error: 'Name must be at least 2 characters.' });
      if (!isValidEmail(email)) return reply(res, 400, { error: 'Enter a valid email address.' });
      if (password.length < 8 || password.length > 128) {
        return reply(res, 400, { error: 'Password must be between 8 and 128 characters.' });
      }

      const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || '');
      if (adminEmail && email === adminEmail) {
        return reply(res, 409, { error: 'This email is reserved.' });
      }

      const existingId = await db.get(`auth:email:${email}`);
      if (existingId) {
        return reply(res, 409, { error: 'An account with this email already exists.' });
      }

      const userId = 'usr_' + crypto.randomBytes(12).toString('hex');
      const now = Date.now();
      // Role is ALWAYS hardcoded to 'user' on self-registration (prevents privilege escalation)
      const userRecord = {
        id: userId,
        name,
        email,
        role: 'user',
        status: 'active',
        passwordHash: hashPassword(password),
        createdAt: now
      };

      const reserved = await db.set(`auth:email:${email}`, userId, { NX: true });
      if (reserved !== 'OK') {
        return reply(res, 409, { error: 'An account with this email already exists.' });
      }

      await db.set(`auth:user:${userId}`, JSON.stringify(userRecord));
      await db.sAdd('auth:users', userId);
      await createSession(db, req, res, userRecord);
      await appendAuditLog(db, { type: 'register', actor: email, detail: `Created user ${userId}` });

      return reply(res, 201, {
        user: { id: userRecord.id, name: userRecord.name, email: userRecord.email, role: 'user' }
      });
    }

    if (action === 'login') {
      const allowed = await checkRateLimit(db, `login:${ip}`, 15, 900);
      if (!allowed) return reply(res, 429, { error: 'Too many login attempts. Please wait 15 minutes.' });

      const email = normalizeEmail(body.email);
      const password = String(body.password || '');
      const scope = body.scope === 'admin' ? 'admin' : 'user';

      if (!isValidEmail(email) || !password) {
        return reply(res, 400, { error: 'Email and password are required.' });
      }

      // Dedicated Admin Route Login
      if (scope === 'admin') {
        if (!verifyAdminCredentials(email, password)) {
          await appendAuditLog(db, { type: 'admin_login_failed', actor: email, detail: `IP: ${ip}` });
          return reply(res, 401, { error: 'Invalid admin credentials.' });
        }
        const adminUser = {
          id: 'admin_root',
          name: cleanText(process.env.ADMIN_NAME || 'Saif Ali (Admin)', 60),
          email,
          role: 'admin'
        };
        await createSession(db, req, res, adminUser);
        await appendAuditLog(db, { type: 'admin_login', actor: email, detail: 'Signed into Admin Panel' });
        return reply(res, 200, { user: adminUser });
      }

      // Standard User Route Login
      const userId = await db.get(`auth:email:${email}`);
      if (!userId) {
        await appendAuditLog(db, { type: 'login_failed', actor: email, detail: 'Unknown user' });
        return reply(res, 401, { error: 'Invalid email or password.' });
      }

      const rawUser = await db.get(`auth:user:${userId}`);
      if (!rawUser) return reply(res, 401, { error: 'Invalid email or password.' });
      const user = JSON.parse(rawUser);

      if (!verifyPassword(password, user.passwordHash)) {
        await appendAuditLog(db, { type: 'login_failed', actor: email, detail: 'Bad password' });
        return reply(res, 401, { error: 'Invalid email or password.' });
      }

      if (user.status === 'suspended') {
        return reply(res, 403, { error: 'Your account has been suspended by an administrator.' });
      }

      await createSession(db, req, res, user);
      await appendAuditLog(db, { type: 'user_login', actor: email, detail: 'Signed into User Portal' });

      return reply(res, 200, {
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
      });
    }

    return reply(res, 400, { error: 'Unknown auth action.' });
  } catch (err) {
    console.error('Auth API error:', err.message);
    return reply(res, 500, { error: 'Authentication service is unavailable. Check Redis and SESSION_SECRET configuration.' });
  }
};
