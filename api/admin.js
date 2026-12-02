const {
  getDb,
  reply,
  parseBody,
  cleanText,
  verifyOrigin,
  getSession,
  revokeAllUserSessions,
  appendAuditLog
} = require('./_lib/security');

async function countUserItems(db, userId) {
  const raw = await db.get(`user:items:${userId}`);
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch (_) {
    return 0;
  }
}

module.exports = async function handler(req, res) {
  if (!verifyOrigin(req)) {
    return reply(res, 403, { error: 'Blocked cross-origin request.' });
  }

  try {
    const db = await getDb();
    const session = await getSession(req, db);
    if (!session) {
      return reply(res, 401, { error: 'Admin authentication required.' });
    }
    if (session.role !== 'admin') {
      await appendAuditLog(db, {
        type: 'admin_access_denied',
        actor: session.email,
        detail: `Non-admin user attempted ${req.method} /api/admin`
      });
      return reply(res, 403, { error: 'Forbidden: Admin privileges required.' });
    }

    if (req.method === 'GET') {
      const userIds = await db.sMembers('auth:users');
      const users = [];
      let activeUsers = 0;
      let suspendedUsers = 0;

      for (const uid of userIds) {
        const raw = await db.get(`auth:user:${uid}`);
        if (!raw) continue;
        try {
          const u = JSON.parse(raw);
          const status = u.status === 'suspended' ? 'suspended' : 'active';
          if (status === 'suspended') suspendedUsers++;
          else activeUsers++;
          const itemCount = await countUserItems(db, u.id);
          // Never return passwordHash or private note contents
          users.push({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role || 'user',
            status,
            itemCount,
            createdAt: u.createdAt || 0
          });
        } catch (_) {}
      }

      users.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

      let activeArcadeRooms = 0;
      try {
        if (typeof db.keys === 'function') {
          const roomKeys = await db.keys('arcade:room:*');
          activeArcadeRooms = Array.isArray(roomKeys) ? roomKeys.length : 0;
        }
      } catch (_) {}

      let auditLogs = [];
      try {
        const rawLogs = await db.lRange('auth:audit_log', 0, 29);
        auditLogs = rawLogs
          .map((item) => {
            try { return JSON.parse(item); } catch (_) { return null; }
          })
          .filter(Boolean);
      } catch (_) {}

      return reply(res, 200, {
        admin: { id: session.userId, name: session.name, email: session.email, role: 'admin' },
        stats: {
          totalUsers: users.length,
          activeUsers,
          suspendedUsers,
          activeArcadeRooms
        },
        users,
        auditLogs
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
    const targetUserId = cleanText(body.userId, 60);
    if (!targetUserId || targetUserId === 'admin_root') {
      return reply(res, 400, { error: 'Valid target userId is required.' });
    }

    const rawTarget = await db.get(`auth:user:${targetUserId}`);
    if (!rawTarget) return reply(res, 404, { error: 'User not found.' });
    const targetUser = JSON.parse(rawTarget);

    if (action === 'setStatus') {
      const nextStatus = body.status === 'suspended' ? 'suspended' : 'active';
      targetUser.status = nextStatus;
      await db.set(`auth:user:${targetUserId}`, JSON.stringify(targetUser));
      if (nextStatus === 'suspended') {
        await revokeAllUserSessions(db, targetUserId);
      }
      await appendAuditLog(db, {
        type: 'admin_set_status',
        actor: session.email,
        detail: `${targetUser.email} -> ${nextStatus}`
      });
      return reply(res, 200, { ok: true, userId: targetUserId, status: nextStatus });
    }

    if (action === 'revokeSessions') {
      await revokeAllUserSessions(db, targetUserId);
      await appendAuditLog(db, {
        type: 'admin_revoke_sessions',
        actor: session.email,
        detail: `Revoked sessions for ${targetUser.email}`
      });
      return reply(res, 200, { ok: true, userId: targetUserId });
    }

    if (action === 'deleteUser') {
      await revokeAllUserSessions(db, targetUserId);
      await db.del(`auth:user:${targetUserId}`);
      await db.del(`auth:email:${targetUser.email}`);
      await db.del(`user:items:${targetUserId}`);
      await db.sRem('auth:users', targetUserId);
      await appendAuditLog(db, {
        type: 'admin_delete_user',
        actor: session.email,
        detail: `Deleted user ${targetUser.email}`
      });
      return reply(res, 200, { ok: true, deletedUserId: targetUserId });
    }

    return reply(res, 400, { error: 'Unknown admin action.' });
  } catch (err) {
    console.error('Admin API error:', err.message);
    return reply(res, 500, { error: 'Admin service is temporarily unavailable.' });
  }
};
