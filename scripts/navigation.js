(function () {
  'use strict';
  if (document.querySelector('.global-glass-nav')) return;

  var rawPath = location.pathname.replace(/\/+$/, '') || '/';
  var path = rawPath.split('/').pop() || 'index.html';
  var isHome = rawPath === '/' || path === 'index.html';

  var navItems = [
    ['home', 'Home', '/'],
    ['about', 'About', '/'],
    ['resume', 'Resume', '/'],
    ['projects', 'Projects', '/'],
    ['contact', 'Contact', '/']
  ];

  var icons = {
    home: '<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1V10Z"/></svg>',
    about: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    resume: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v5h5M9 13h6m-6 4h6"/></svg>',
    projects: '<svg viewBox="0 0 24 24"><path d="M4 7h16v13H4zM8 7V4h8v3M4 11h16"/></svg>',
    contact: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>'
  };

  var nav = document.createElement('nav');
  nav.className = 'global-glass-nav glass-card';
  nav.setAttribute('aria-label', 'Primary navigation');

  function renderLinks(cls) {
    return (
      '<div class="global-nav-links ' + cls + '">' +
      navItems.map(function (a) {
        return (
          '<a class="global-nav-item" data-nav="' + a[0] +
          '" data-scroll-target="' + a[0] + '" href="' + a[2] + '">' +
          icons[a[0]] + '<span>' + a[1] + '</span></a>'
        );
      }).join('') +
      '</div>'
    );
  }

  nav.innerHTML =
    '<span class="global-nav-lens" aria-hidden="true"></span>' +
    renderLinks('desktop-nav-links') +
    renderLinks('mobile-nav-links') +
    '<div class="global-nav-more">' +
      '<button class="global-nav-item global-more-toggle" type="button" data-nav="more" aria-label="More options" aria-expanded="false" aria-haspopup="true">' +
        icons.more +
      '</button>' +
      '<div class="global-more-menu global-more-menu-glass" aria-label="More pages and appearance">' +
        '<p class="global-menu-heading">EXPLORE</p>' +
        '<a href="/music">Music</a>' +
        '<a href="/game">Game</a>' +
        '<a href="/calculator">Calculator</a>' +
        '<a href="/learn">Let&#39;s Learn</a>' +
        '<a href="/owner">Owner Studio</a>' + '<div class="global-menu-divider"></div>' +
        '<p class="global-menu-heading">APPEARANCE</p>' +
        '<div class="global-theme-options" role="group" aria-label="Appearance options"></div>' +
      '</div>' +
    '</div>';

  (document.getElementById('site-glass-scene') || document.body).appendChild(nav);

  // Local studio is an opt-in personal preview, never server authorization.
  var studioScript=document.createElement('script');studioScript.src='/scripts/owner-studio.js';document.head.appendChild(studioScript);
  var lens = nav.querySelector('.global-nav-lens');
  var items = Array.from(nav.querySelectorAll('.global-nav-item'));
  var more = nav.querySelector('.global-nav-more');
  var toggle = nav.querySelector('.global-more-toggle');
  var menu = nav.querySelector('.global-more-menu');
  var themeOptions = nav.querySelector('.global-theme-options');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var desktopQuery = window.matchMedia('(min-width: 761px)');

  function currentKey() {
    if (!isHome) return 'more';
    var h = location.hash.slice(1);
    return h === 'about' || h === 'resume' || h === 'projects' || h === 'contact' ? h : 'home';
  }

  var activeKey;

  function alignLens() {
    var active = items.find(function (item) {
      return item.dataset.nav === activeKey && item.getClientRects().length;
    });
    if (!active) return;
    var itemBox = active.getBoundingClientRect();
    var navBox = nav.getBoundingClientRect();
    lens.style.setProperty('--lens-x', (itemBox.left - navBox.left - nav.clientLeft) + 'px');
    lens.style.setProperty('--lens-y', (itemBox.top - navBox.top - nav.clientTop) + 'px');
    lens.style.setProperty('--lens-width', itemBox.width + 'px');
    lens.style.setProperty('--lens-height', itemBox.height + 'px');
    nav.classList.add('has-lens');
  }

  function setActive(key) {
    if (activeKey === key) return;
    activeKey = key;
    items.forEach(function (item) {
      var active = item.dataset.nav === key;
      item.classList.toggle('active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    alignLens();
  }

  function closeMenu() {
    more.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }

  function refreshThemeOptions() {
    var mode = window.SiteTheme ? window.SiteTheme.getMode() : 'auto';
    var hour = new Date().getHours();
    var night = hour >= 19 || hour < 7;
    var forced = night ? 'day' : 'night';
    var label = night ? 'Force day mode' : 'Force night mode';
    var symbol = night ? '☀' : '☾';
    themeOptions.innerHTML =
      '<button type="button" data-theme-mode="auto" class="' + (mode === 'auto' ? 'selected' : '') + '" aria-pressed="' + (mode === 'auto' ? 'true' : 'false') + '"><span>◐</span> Auto</button>' +
      '<button type="button" data-theme-mode="' + forced + '" class="' + (mode === forced ? 'selected' : '') + '" aria-pressed="' + (mode === forced ? 'true' : 'false') + '"><span>' + symbol + '</span> ' + label + '</button>';
  }

  function openMenu() {
    more.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
    refreshThemeOptions();
    menu.scrollTop = 0;
  }

  function scrollToSection(key) {
    if (!isHome) {
      try { sessionStorage.setItem('saif-scroll-target', key); } catch (e) {}
      location.href = '/';
      return;
    }
    var section = document.getElementById(key);
    if (!section) return;
    history.replaceState(null, '', '/');
    section.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    setActive(key);
    closeMenu();
  }

  toggle.addEventListener('click', function () {
    if (more.classList.contains('open')) closeMenu();
    else openMenu();
  });

  themeOptions.addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-mode]');
    if (!b) return;
    if (window.SiteTheme) window.SiteTheme.setMode(b.dataset.themeMode);
    refreshThemeOptions();
    closeMenu();
  });

  menu.querySelectorAll('a[href]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var dest = a.href;
      closeMenu();
      document.body.classList.add('global-page-leaving');
      window.setTimeout(function () { location.href = dest; }, 180);
    });
  });

  nav.addEventListener('click', function (e) {
    var a = e.target.closest('.global-nav-item[href]');
    if (!a) return;
    if (a.dataset.scrollTarget) {
      e.preventDefault();
      scrollToSection(a.dataset.scrollTarget);
      return;
    }
    setActive(a.dataset.nav);
    closeMenu();
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.global-nav-more')) closeMenu();
    var scrollLink = e.target.closest('a[data-scroll-target]');
    if (scrollLink && !nav.contains(scrollLink)) {
      e.preventDefault();
      scrollToSection(scrollLink.dataset.scrollTarget);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && more.classList.contains('open')) {
      closeMenu();
      toggle.focus();
    }
  });

  window.addEventListener('site-theme-change', refreshThemeOptions);

  try {
    var pending = sessionStorage.getItem('saif-scroll-target');
    if (pending) {
      sessionStorage.removeItem('saif-scroll-target');
      window.addEventListener('load', function () {
        var target = document.getElementById(pending);
        if (target) {
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
          setActive(pending);
        }
      }, { once: true });
    }
  } catch (e) {}

  setActive(currentKey());
  refreshThemeOptions();

  var header = document.querySelector('.site-header');
  var cta = header && header.querySelector('.header-cta');
  function place() {
    var dock = desktopQuery.matches && header && cta;
    if (dock) {
      if (nav.parentNode !== header) header.insertBefore(nav, cta);
      nav.classList.add('in-header');
      header.classList.add('has-nav');
    } else {
      if (nav.parentNode !== document.body) document.body.appendChild(nav);
      nav.classList.remove('in-header');
      if (header) header.classList.remove('has-nav');
    }
    closeMenu();
    alignLens();
  }
  place();
  var navSize = new ResizeObserver(alignLens);
  navSize.observe(nav);
  items.forEach(function (item) { navSize.observe(item); });
  if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', place);
  else desktopQuery.addListener(place);

  if (isHome) {
    var ids = ['home', 'about', 'resume', 'projects', 'contact']
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);
    var queued = false;
    function updateScroll() {
      var marker = window.scrollY + Math.min(window.innerHeight * 0.36, 260);
      var cur = ids[0];
      ids.forEach(function (s) {
        if (s.offsetTop <= marker) cur = s;
      });
      if (cur) setActive(cur.id);
    }
    window.addEventListener('scroll', function () {
      if (!queued) {
        queued = true;
        requestAnimationFrame(function () {
          updateScroll();
          queued = false;
        });
      }
    }, { passive: true });
    window.addEventListener('load', updateScroll, { once: true });
    updateScroll();
  }
})();