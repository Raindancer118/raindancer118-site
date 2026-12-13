// Progressive enhancement only: the page is complete without this file.
(() => {
  const root = document.documentElement;

  // theme: stored choice, else the system setting
  const stored = (() => { try { return localStorage.getItem('theme'); } catch { return null; } })();
  const system = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  const apply = t => {
    root.dataset.theme = t;
    const b = document.querySelector('[data-theme-toggle]');
    if (b) b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#101012' : '#fbfbfb');
  };
  apply(stored === 'light' || stored === 'dark' ? stored : system);

  document.addEventListener('DOMContentLoaded', () => {
    apply(root.dataset.theme);
    document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
      const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(t);
      try { localStorage.setItem('theme', t); } catch { /* private mode */ }
    });

    // times in the visitor's own zone
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const fmt = {
      long: new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
      day: new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
      time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }),
    };
    for (const el of document.querySelectorAll('time[data-local]')) {
      const d = new Date(el.getAttribute('datetime'));
      if (isNaN(d)) continue;
      const kind = el.dataset.local;
      el.textContent = kind === 'long' ? `${fmt.long.format(d)}, ${fmt.time.format(d)} your time` : fmt[kind].format(d);
    }
    const note = document.querySelector('[data-tz-note]');
    if (note && zone) note.textContent = `Times in your time zone (${zone.replace(/_/g, ' ')})`;

    // countdown to the next stream
    const cd = document.querySelector('[data-countdown]');
    if (cd) {
      const target = Date.parse(cd.dataset.countdown);
      const pad = n => String(n).padStart(2, '0');
      const tick = () => {
        const s = Math.floor((target - Date.now()) / 1000);
        if (s <= 0) { cd.textContent = 'Starting any minute'; return; }
        const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
        cd.textContent = `${d ? `${d}d ` : ''}${pad(h)}h ${pad(m)}m ${pad(s % 60)}s`;
        setTimeout(tick, 1000 - (Date.now() % 1000));
      };
      tick();
    }

    // calendar links subscribe instead of downloading where a webcal handler exists
    if (!/Android/i.test(navigator.userAgent)) {
      for (const a of document.querySelectorAll('a[data-webcal]')) a.href = `webcal://${location.host}${a.getAttribute('href')}`;
    }

    // on phones the phone steps come first (Among Us page)
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    for (const box of document.querySelectorAll('[data-mobile-first]')) {
      if (mobile) box.prepend(document.getElementById(box.dataset.mobileFirst));
    }

    // copy server address
    for (const b of document.querySelectorAll('[data-copy]')) {
      b.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(b.dataset.copy); } catch { return; }
        const label = b.querySelector('span'), use = b.querySelector('use');
        const before = [label.textContent, use.getAttribute('href')];
        label.textContent = 'Copied';
        use.setAttribute('href', before[1].replace(/#.*/, '#check'));
        clearTimeout(b._t);
        b._t = setTimeout(() => { label.textContent = before[0]; use.setAttribute('href', before[1]); }, 2000);
      });
    }
  });
})();
