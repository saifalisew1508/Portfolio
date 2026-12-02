(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var authView = $('user-auth-view');
  var dashView = $('user-dashboard-view');
  var headerActions = $('user-header-actions');
  var tabLogin = $('tab-login');
  var tabRegister = $('tab-register');
  var loginForm = $('user-login-form');
  var registerForm = $('user-register-form');
  var loginStatus = $('login-status');
  var registerStatus = $('register-status');
  var itemForm = $('new-item-form');
  var itemStatus = $('item-status');
  var itemsList = $('user-items-list');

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

  function showDashboard(user, items) {
    authView.classList.add('hidden');
    dashView.classList.remove('hidden');
    headerActions.classList.remove('hidden');
    $('profile-name').textContent = user.name || 'User';
    $('profile-email').textContent = user.email || '';
    $('stat-total-items').textContent = String(items.length);
    renderItems(items);
  }

  function renderItems(items) {
    itemsList.replaceChildren();
    if (!items.length) {
      var empty = document.createElement('p');
      empty.className = 'portal-status';
      empty.textContent = 'No private items yet. Add your first note, task, or bookmark above.';
      itemsList.appendChild(empty);
      return;
    }

    items.forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'item-row' + (item.done ? ' done' : '');

      var info = document.createElement('div');
      var h4 = document.createElement('h4');
      h4.textContent = item.title;
      info.appendChild(h4);

      if (item.content) {
        var p = document.createElement('p');
        p.textContent = item.content;
        info.appendChild(p);
      }

      var meta = document.createElement('span');
      meta.className = 'item-meta';
      var dateStr = item.createdAt ? new Date(item.createdAt).toLocaleString() : '';
      meta.textContent = String(item.category || 'note').toUpperCase() + (dateStr ? ' · ' + dateStr : '');
      info.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'item-actions';

      var toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'portal-btn secondary small';
      toggleBtn.textContent = item.done ? 'Undo' : 'Done';
      toggleBtn.addEventListener('click', function () {
        toggleItem(item.id, !item.done);
      });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'portal-btn danger small';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', function () {
        deleteItem(item.id);
      });

      actions.append(toggleBtn, delBtn);
      row.append(info, actions);
      itemsList.appendChild(row);
    });
  }

  async function loadUserData() {
    try {
      var data = await api('/api/user', { method: 'GET' });
      showDashboard(data.user, data.items || []);
    } catch (_) {
      showAuth();
    }
  }

  async function toggleItem(id, done) {
    try {
      await api('/api/user', {
        method: 'PATCH',
        body: JSON.stringify({ id: id, done: done })
      });
      await loadUserData();
    } catch (err) {
      setStatus(itemStatus, err.message, 'error');
    }
  }

  async function deleteItem(id) {
    try {
      await api('/api/user', {
        method: 'DELETE',
        body: JSON.stringify({ id: id })
      });
      await loadUserData();
    } catch (err) {
      setStatus(itemStatus, err.message, 'error');
    }
  }

  tabLogin.addEventListener('click', function () {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    tabLogin.setAttribute('aria-selected', 'true');
    tabRegister.setAttribute('aria-selected', 'false');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  });

  tabRegister.addEventListener('click', function () {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    tabRegister.setAttribute('aria-selected', 'true');
    tabLogin.setAttribute('aria-selected', 'false');
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
  });

  loginForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    setStatus(loginStatus, 'Signing in…');
    try {
      var fd = new FormData(loginForm);
      await api('/api/auth', {
        method: 'POST',
        body: JSON.stringify({
          action: 'login',
          scope: 'user',
          email: fd.get('email'),
          password: fd.get('password')
        })
      });
      loginForm.reset();
      setStatus(loginStatus, '');
      await loadUserData();
    } catch (err) {
      setStatus(loginStatus, err.message, 'error');
    }
  });

  registerForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    setStatus(registerStatus, 'Creating account…');
    try {
      var fd = new FormData(registerForm);
      await api('/api/auth', {
        method: 'POST',
        body: JSON.stringify({
          action: 'register',
          name: fd.get('name'),
          email: fd.get('email'),
          password: fd.get('password')
        })
      });
      registerForm.reset();
      setStatus(registerStatus, '');
      await loadUserData();
    } catch (err) {
      setStatus(registerStatus, err.message, 'error');
    }
  });

  itemForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    setStatus(itemStatus, 'Saving…');
    try {
      var fd = new FormData(itemForm);
      await api('/api/user', {
        method: 'POST',
        body: JSON.stringify({
          title: fd.get('title'),
          category: fd.get('category'),
          content: fd.get('content')
        })
      });
      itemForm.reset();
      setStatus(itemStatus, 'Saved to your private space.', 'ok');
      await loadUserData();
    } catch (err) {
      setStatus(itemStatus, err.message, 'error');
    }
  });

  $('refresh-items-btn').addEventListener('click', loadUserData);

  $('user-logout-btn').addEventListener('click', async function () {
    try {
      await api('/api/auth', { method: 'POST', body: JSON.stringify({ action: 'logout' }) });
    } catch (_) {}
    showAuth();
  });

  loadUserData();
})();
