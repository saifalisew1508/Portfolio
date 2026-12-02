const crypto = require('crypto');

const SESSION_COOKIE = 'saif_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

let redisClient = null;
let redisPromise = null;
let testStoreOverride = null;

function setTestStore(store) {
  testStoreOverride = store;
}

async function getDb() {
  if (testStoreOverride) return testStoreOverride;
  if (!redisPromise) {
    redisPromise = (async () => {
      const { createClient } = require('redis');
      const host = process.env.REDIS_HOST;
      const port = Number(process.env.REDIS_PORT);
      const username = process.env.REDIS_USERNAME || 'default';
      const password = process.env.REDIS_PASSWORD;
      if (!host || !port || !password) {
        throw new Error('Redis environment variables are incomplete.');
      }
      redisClient = createClient({
        username,
        password,
        socket: {
          host,
          port,
          connectTimeout: 8000,
          reconnectStrategy: (retries) => Math.min(retries * 250, 3000)
        }
      });
      redisClient.on('error', (err) => console.error('Redis error:', err.message));
      await redisClient.connect();
      return redisClient;
    })().catch((err) => {
      redisPromise = null;
      redisClient = null;
      throw err;
    });
  }
  return redisPromise;
}

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 24) {
    throw new Error('SESSION_SECRET environment variable must be set (min 24 characters).');
  }
  return secret;
}

function reply(res, status, body) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  return res.status(status).json(body);
}

function isObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function parseBody(req) {
  if (req.body === undefined || req.body === null) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body || '{}');
    } catch (_) {
      return null;
    }
  }
  return isObject(req.body) ? req.body : null;
}

function cleanText(value, maxLen) {
  return String(value || '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase().slice(0, 120);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
  } catch (_) {
    return false;
  }
}

function safeEqualText(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signSessionId(sid) {
  const hmac = crypto.createHmac('sha256', getSessionSecret()).update(sid).digest('hex');
  return `${sid}.${hmac}`;
}

function verifySignedToken(token) {
  if (typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const sid = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^[a-f0-9]{48}$/.test(sid) || !/^[a-f0-9]{64}$/.test(sig)) return null;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(sid).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return sid;
}

function parseCookies(req) {
  const raw = String((req.headers && req.headers.cookie) || '');
  const out = {};
  raw.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch (_) {
        out[key] = val;
      }
    }
  });
  return out;
}

function isSecureRequest(req) {
  const proto = String((req.headers && req.headers['x-forwarded-proto']) || '').toLowerCase();
  const host = String((req.headers && req.headers.host) || '').toLowerCase();
  if (proto === 'https') return true;
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false;
  return true;
}

function setSessionCookie(req, res, sid) {
  const value = signSessionId(sid);
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SEC}`
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyOrigin(req) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const host = String((req.headers && req.headers.host) || '').toLowerCase();
  if (!host) return true;
  const origin = String((req.headers && req.headers.origin) || '');
  const referer = String((req.headers && req.headers.referer) || '');
  const check = origin || referer;
  if (!check) return true;
  try {
    const parsed = new URL(check);
    return parsed.host.toLowerCase() === host;
  } catch (_) {
    return false;
  }
}

function getClientIp(req) {
  const fwd = String((req.headers && req.headers['x-forwarded-for']) || '');
  const first = fwd.split(',')[0].trim();
  return first || (req.socket && req.socket.remoteAddress) || 'unknown';
}

async function checkRateLimit(db, bucket, maxHits, windowSec) {
  const key = `auth:rl:${bucket}`;
  const count = await db.incr(key);
  if (count === 1) await db.expire(key, windowSec);
  return count <= maxHits;
}

async function createSession(db, req, res, user) {
  const sid = crypto.randomBytes(24).toString('hex');
  const session = {
    sid,
    userId: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
    createdAt: Date.now()
  };
  await db.set(`auth:session:${sid}`, JSON.stringify(session), { EX: SESSION_TTL_SEC });
  await db.sAdd(`auth:user_sessions:${user.id}`, sid);
  await db.expire(`auth:user_sessions:${user.id}`, SESSION_TTL_SEC);
  setSessionCookie(req, res, sid);
  return session;
}

async function getSession(req, db) {
  const cookies = parseCookies(req);
  const sid = verifySignedToken(cookies[SESSION_COOKIE]);
  if (!sid) return null;
  const raw = await db.get(`auth:session:${sid}`);
  if (!raw) return null;
  let session;
  try {
    session = JSON.parse(raw);
  } catch (_) {
    return null;
  }
  if (!session || !session.userId || !session.role) return null;
  if (session.role !== 'admin') {
    const userRaw = await db.get(`auth:user:${session.userId}`);
    if (!userRaw) return null;
    const user = JSON.parse(userRaw);
    if (user.status === 'suspended') return null;
    session.name = user.name;
    session.email = user.email;
  }
  return session;
}

async function revokeSessionById(db, sid, userId) {
  if (sid) await db.del(`auth:session:${sid}`);
  if (userId && sid) await db.sRem(`auth:user_sessions:${userId}`, sid);
}

async function revokeAllUserSessions(db, userId) {
  const sids = await db.sMembers(`auth:user_sessions:${userId}`);
  for (const sid of sids) {
    await db.del(`auth:session:${sid}`);
  }
  await db.del(`auth:user_sessions:${userId}`);
}

async function appendAuditLog(db, event) {
  try {
    const entry = JSON.stringify({
      at: Date.now(),
      type: cleanText(event.type, 40),
      actor: cleanText(event.actor || 'anonymous', 120),
      detail: cleanText(event.detail || '', 200)
    });
    await db.lPush('auth:audit_log', entry);
    await db.lTrim('auth:audit_log', 0, 99);
  } catch (_) {
    // Audit logging should not break primary flow
  }
}

module.exports = {
  SESSION_COOKIE,
  setTestStore,
  getDb,
  reply,
  isObject,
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
  revokeAllUserSessions,
  appendAuditLog
};
