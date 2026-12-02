const crypto = require('crypto');
const {
  getDb,
  reply,
  parseBody,
  cleanText,
  verifyOrigin,
  getSession
} = require('./_lib/security');

const MAX_ITEMS_PER_USER = 100;
const ALLOWED_CATEGORIES = new Set(['note', 'task', 'bookmark']);

// Strictly scoped to the authenticated session's own userId — never trusts client userId
const userItemsKey = (userId) => `user:items:${userId}`;

async function loadUserItems(db, userId) {
  const raw = await db.get(userItemsKey(userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Defense-in-depth: double-check ownerId on every item
    return parsed.filter((item) => item && item.ownerId === userId);
  } catch (_) {
    return [];
  }
}

async function saveUserItems(db, userId, items) {
  await db.set(userItemsKey(userId), JSON.stringify(items));
}

module.exports = async function handler(req, res) {
  if (!verifyOrigin(req)) {
    return reply(res, 403, { error: 'Blocked cross-origin request.' });
  }

  try {
    const db = await getDb();
    const session = await getSession(req, db);
    if (!session) {
      return reply(res, 401, { error: 'Please sign in to access your private data.' });
    }

    // Isolate strictly to the authenticated user's own namespace
    const ownerId = session.userId;

    if (req.method === 'GET') {
      const items = await loadUserItems(db, ownerId);
      return reply(res, 200, {
        user: {
          id: session.userId,
          name: session.name,
          email: session.email,
          role: session.role
        },
        items
      });
    }

    const contentType = String((req.headers && req.headers['content-type']) || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return reply(res, 415, { error: 'Content-Type must be application/json.' });
    }

    const body = parseBody(req);
    if (!body) return reply(res, 400, { error: 'Invalid JSON body.' });

    if (req.method === 'POST') {
      const title = cleanText(body.title, 100);
      const content = cleanText(body.content, 1000);
      const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : 'note';

      if (title.length < 1) {
        return reply(res, 400, { error: 'Title is required.' });
      }

      const items = await loadUserItems(db, ownerId);
      if (items.length >= MAX_ITEMS_PER_USER) {
        return reply(res, 400, { error: `Maximum ${MAX_ITEMS_PER_USER} saved items reached.` });
      }

      const now = Date.now();
      const newItem = {
        id: 'itm_' + crypto.randomBytes(10).toString('hex'),
        ownerId,
        title,
        content,
        category,
        done: false,
        createdAt: now,
        updatedAt: now
      };

      items.unshift(newItem);
      await saveUserItems(db, ownerId, items);
      return reply(res, 201, { item: newItem });
    }

    if (req.method === 'PATCH') {
      // Allow updating own display name
      if (body.action === 'updateProfile') {
        const nextName = cleanText(body.name, 60);
        if (nextName.length < 2) return reply(res, 400, { error: 'Name must be at least 2 characters.' });
        if (session.role !== 'admin') {
          const rawUser = await db.get(`auth:user:${ownerId}`);
          if (rawUser) {
            const user = JSON.parse(rawUser);
            user.name = nextName;
            await db.set(`auth:user:${ownerId}`, JSON.stringify(user));
          }
        }
        return reply(res, 200, { ok: true, name: nextName });
      }

      const itemId = cleanText(body.id, 40);
      if (!itemId) return reply(res, 400, { error: 'Item ID is required.' });

      const items = await loadUserItems(db, ownerId);
      const target = items.find((item) => item.id === itemId && item.ownerId === ownerId);
      if (!target) {
        // Returns 404 even if item ID exists in another user's namespace (prevents IDOR probing)
        return reply(res, 404, { error: 'Item not found.' });
      }

      if (typeof body.done === 'boolean') target.done = body.done;
      if (typeof body.title === 'string') {
        const t = cleanText(body.title, 100);
        if (t) target.title = t;
      }
      if (typeof body.content === 'string') {
        target.content = cleanText(body.content, 1000);
      }
      target.updatedAt = Date.now();

      await saveUserItems(db, ownerId, items);
      return reply(res, 200, { item: target });
    }

    if (req.method === 'DELETE') {
      const itemId = cleanText(body.id, 40);
      if (!itemId) return reply(res, 400, { error: 'Item ID is required.' });

      const items = await loadUserItems(db, ownerId);
      const nextItems = items.filter((item) => !(item.id === itemId && item.ownerId === ownerId));
      if (nextItems.length === items.length) {
        return reply(res, 404, { error: 'Item not found.' });
      }

      await saveUserItems(db, ownerId, nextItems);
      return reply(res, 200, { ok: true, deletedId: itemId });
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return reply(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    console.error('User API error:', err.message);
    return reply(res, 500, { error: 'User data service is temporarily unavailable.' });
  }
};
