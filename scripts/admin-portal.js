(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var authView = $('admin-auth-view');
  var dashView = $('admin-dashboard-view');
  var headerActions = $('admin-header-actions');
  var loginForm = $('admin-login-form');
  var loginStatus = $('admin-login-status');
  var actionStatus = $('admin-action-status');
  var usersTbody = $('admin-users-tbody');
  var auditList = $('admin-audit-list');

  function setStatus(el, text, kind) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'portal-status' + (kind ? ' ' + kind : '');
  }

  async function api(url, opts) {
    var res = await fetch(url, Object.assign({
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }
    }, opts || {}));
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.error || ('Request failed (' + res.status + ')'));
    return data;
  }

  function showAuth() {
    authView.classList.remove('hidden');
    dashView.classList.add('hidden');
    headerActions.classList.add('hidden');
  }

  function renderUsers(users) {
    usersTbody.replaceChildren();
    if (!users.length) {
      var tr = document.createElement('tr');
      var td = document.createElement('td');
      td.colSpan = 5;
      td.textContent = 'No registered users yet.';
      tr.appendChild(td);
      usersTbody.appendChild(tr);
      return;
    }

    users.forEach(function (u) {
      var tr = document.createElement('tr');

      var tdName = document.createElement('td');
      tdName.textContent = u.name;

      var tdEmail = document.createElement('td');
      tdEmail.textContent = u.email;

      var tdItems = document.createElement('td');
      tdItems.textContent = String(u.itemCount || 0);

      var tdStatus = document.createElement('td');
      var pill = document.createElement('span');
      pill.className = 'status-pill ' + (u.status === 'suspended' ? 'suspended' : 'active');
      pill.textContent = u.status;
      tdStatus.appendChild(pill);

      var tdActions = document.createElement('td');
      var wrap = document.createElement('div');
      wrap.className = 'item-actions';

      var toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'portal-btn secondary small';
      toggleBtn.textContent = u.status === 'suspended' ? 'Activate' : 'Suspend';
      toggleBtn.addEventListener('click', function () {
        runAdminAction({
          action: 'setStatus',
          userId: u.id,
          status: u.status === 'suspended' ? 'active' : 'suspended'
        });
      });

      var revokeBtn = document.createElement('button');
      revokeBtn.type = 'button';
      revokeBtn.className = 'portal-btn secondary small';
      revokeBtn.textContent = 'Force Logout';
      revokeBtn.addEventListener('click', function () {
        runAdminAction({ action: 'revokeSessions', userId: u.id });
      });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'portal-btn danger small';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', function () {
        if (window.confirm('Delete user ' + u.email + ' and all their private data?')) {
          runAdminAction({ action: 'deleteUser', userId: u.id });
        }
      });

      wrap.append(toggleBtn, revokeBtn, delBtn);
      tdActions.appendChild(wrap);
      tr.append(tdName, tdEmail, tdItems, tdStatus, tdActions);
      usersTbody.appendChild(tr);
    });
  }

  function renderAuditLogs(logs) {
    auditList.replaceChildren();
    if (!logs.length) {
      var empty = document.createElement('p');
      empty.className = 'portal-status';
      empty.textContent = 'No security events recorded yet.';
      auditList.appendChild(empty);
      return;
    }

    logs.forEach(function (ev) {
      var row = document.createElement('div');
      row.className = 'item-row';
      var box = document.createElement('div');
      var title = document.createElement('h4');
      title.textContent = String(ev.type || 'event').toUpperCase() + ' — ' + String(ev.actor || 'anonymous');
      var detail = document.createElement('p');
      detail.textContent = ev.detail || '';
      var meta = document.createElement('span');
      meta.className = 'item-meta';
      meta.textContent = ev.at ? new Date(ev.at).toLocaleString() : '';
      box.append(title, detail, meta);
      row.appendChild(box);
      auditList.appendChild(row);
    });
  }

  async function loadAdminData() {
    try {
      var data = await api('/api/admin', { method: 'GET' });
      authView.classList.add('hidden');
      dashView.classList.remove('hidden');
      headerActions.classList.remove('hidden');
      $('stat-total-users').textContent = String(data.stats.totalUsers || 0);
      $('stat-active-users').textContent = String(data.stats.activeUsers || 0);
      $('stat-suspended-users').textContent = String(data.stats.suspendedUsers || 0);
      $('stat-arcade-rooms').textContent = String(data.stats.activeArcadeRooms || 0);
      renderUsers(data.users || []);
      renderAuditLogs(data.auditLogs || []);
    } catch (_) {
      showAuth();
    }
  }

  async function runAdminAction(payload) {
    setStatus(actionStatus, 'Applying action…');
    try {
      await api('/api/admin', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setStatus(actionStatus, 'Action completed.', 'ok');
      await loadAdminData();
    } catch (err) {
      setStatus(actionStatus, err.message, 'error');
    }
  }

  loginForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    setStatus(loginStatus, 'Verifying admin credentials…');
    try {
      var fd = new FormData(loginForm);
      await api('/api/auth', {
        method: 'POST',
        body: JSON.stringify({
          action: 'login',
          scope: 'admin',
          email: fd.get('email'),
          password: fd.get('password')
        })
      });
      loginForm.reset();
      setStatus(loginStatus, '');
      await loadAdminData();
    } catch (err) {
      setStatus(loginStatus, err.message, 'error');
    }
  });

  $('admin-refresh-btn').addEventListener('click', loadAdminData);

  $('admin-logout-btn').addEventListener('click', async function () {
    try {
      await api('/api/auth', { method: 'POST', body: JSON.stringify({ action: 'logout' }) });
    } catch (_) {}
    showAuth();
  });

  loadAdminData();
})();
