/* ==========================================================================
   Study Desk Shell v3 · Theme (Warm Paper / OLED Charcoal), Popover & Resume
   Zero dependencies · 100% offline-capable
   ========================================================================== */
(() => {
  const THEME_KEY = 'study-desk:theme:v3';
  const LAST_KEY = 'study-desk:last-visit:v3';
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function savedTheme() {
    try {
      const value = localStorage.getItem(THEME_KEY);
      if (value === 'light' || value === 'dark' || value === 'system') return value;
    } catch {}
    return 'system';
  }

  function resolvedTheme(mode = savedTheme()) {
    if (mode === 'light' || mode === 'dark') return mode;
    return darkQuery.matches ? 'dark' : 'light';
  }

  function updateThemeMeta(resolved) {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.append(meta);
    }
    meta.content = resolved === 'dark' ? '#1a1816' : '#f5f2eb';
  }

  const SUN_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const MOON_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  function applyTheme(mode) {
    const root = document.documentElement;
    if (mode === 'light' || mode === 'dark') root.dataset.theme = mode;
    else delete root.dataset.theme;
    const resolved = resolvedTheme(mode);
    updateThemeMeta(resolved);

    for (const btn of document.querySelectorAll('[data-desk-theme-toggle]')) {
      const isDark = resolved === 'dark';
      btn.innerHTML = isDark ? SUN_SVG : MOON_SVG;
      btn.setAttribute('aria-label', isDark ? '切换到日间暖纸' : '切换到 OLED 暖炭夜间');
      btn.title = isDark ? '切换到日间暖纸' : '切换到 OLED 暖炭夜间';
    }
    for (const seg of document.querySelectorAll('[data-desk-theme-choice]')) {
      seg.setAttribute('aria-pressed', String(seg.dataset.deskThemeChoice === mode));
    }
  }

  function setTheme(mode) {
    try { localStorage.setItem(THEME_KEY, mode); } catch {}
    applyTheme(mode);
  }

  function toggleTheme() {
    const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }

  // Apply theme immediately to avoid flash
  applyTheme(savedTheme());
  darkQuery.addEventListener?.('change', () => {
    if (savedTheme() === 'system') applyTheme('system');
  });

  function initShell() {
    applyTheme(savedTheme());

    // Record last visited study page (excluding hub)
    const pageId = document.body?.dataset?.deskPage;
    if (pageId && pageId !== 'learn') {
      try {
        const title = document.body.dataset.deskTitle || document.querySelector('h1')?.textContent?.trim() || document.title;
        const subject = document.body.dataset.deskSubject || '';
        const kind = document.body.dataset.deskKind || 'study';
        localStorage.setItem(LAST_KEY, JSON.stringify({
          pageId,
          title,
          subject,
          kind,
          href: location.href,
          pathname: location.pathname,
          at: new Date().toISOString()
        }));
      } catch {}
    }

    // Wire theme toggles
    for (const btn of document.querySelectorAll('[data-desk-theme-toggle]')) {
      btn.addEventListener('click', toggleTheme);
    }
    for (const btn of document.querySelectorAll('[data-desk-theme-choice]')) {
      btn.addEventListener('click', () => setTheme(btn.dataset.deskThemeChoice));
    }

    // Wire minimalist topbar popover (⋯)
    const menuBtn = document.querySelector('[data-desk-menu-toggle]');
    const popover = document.querySelector('[data-desk-popover]');
    if (menuBtn && popover) {
      const setOpen = open => {
        popover.hidden = !open;
        menuBtn.setAttribute('aria-expanded', String(open));
      };
      menuBtn.addEventListener('click', event => {
        event.stopPropagation();
        setOpen(popover.hidden);
      });
      document.addEventListener('click', event => {
        if (!popover.hidden && !popover.contains(event.target) && !menuBtn.contains(event.target)) {
          setOpen(false);
        }
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !popover.hidden) {
          setOpen(false);
          menuBtn.focus();
        }
      });
    }
  }

  window.StudyDeskShell = {
    getTheme: savedTheme,
    getResolvedTheme: resolvedTheme,
    setTheme,
    toggleTheme,
    getLastVisit() {
      try { return JSON.parse(localStorage.getItem(LAST_KEY)); }
      catch { return null; }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShell, { once: true });
  } else {
    initShell();
  }
})();
