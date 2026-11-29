/* MarvelBase — shared helpers: formatting, the API, the toast, dialogs and the ring cursor */
const MB = (() => {
  const nf = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
  const MINUS = '−';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // money is stored in millions of USD
  const money = (m) => (m == null || m === '' ? '—' : `$${nf.format(m)}M`);
  const signed = (v, f = nf.format) => (v > 0 ? '+' : v < 0 ? MINUS : '') + f(Math.abs(v));
  const runtime = (min) => (min ? `${Math.floor(min / 60)} h ${min % 60} min` : '—');
  const rating = (avg) => (avg ? avg.toFixed(1) : '—');
  const plural = (n, word) => `${nf.format(n)} ${word}${n === 1 ? '' : 's'}`;
  // everything typed by a user goes through esc() before it touches innerHTML
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body && JSON.stringify(opts.body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { data });
    return data;
  }

  const toastEl = document.getElementById('toast');
  function toast(msg, type = '') {
    toastEl.textContent = msg;
    toastEl.className = `toast lbl show ${type}`;
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove('show'), 3200);
  }

  // native dialogs sit in the top layer, above the custom cursor, so the real cursor comes back while one is open
  function openDialog(d) {
    document.body.classList.add('dialog-open');
    d.showModal();
  }
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) document.body.classList.remove('dialog-open');
  }));
  document.addEventListener('click', (e) => { const b = e.target.closest('dialog [data-close]'); if (b) b.closest('dialog').close(); });

  // ring cursor: follows the pointer with exponential smoothing; pages may override its state
  const cursor = { x: innerWidth / 2, y: innerHeight / 2, override: null };
  const cur = document.getElementById('cursor');
  if (matchMedia('(pointer: fine)').matches && window.gsap) {
    document.documentElement.classList.add('has-cursor');
    let cx = cursor.x, cy = cursor.y, generic = '';
    addEventListener('pointermove', (e) => { cursor.x = e.clientX; cursor.y = e.clientY; });
    addEventListener('pointerover', (e) => { generic = e.target.closest('a, button, input, select, textarea, [data-cursor="btn"]') ? 'btn' : ''; });
    gsap.ticker.add((t, dms) => {
      const k = reduce ? 1 : 1 - Math.exp(-16 * Math.min(dms, 50) / 1000);
      cx += (cursor.x - cx) * k; cy += (cursor.y - cy) * k;
      cur.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      const state = cursor.override || generic;
      if (cur.dataset.state !== state) { cur.className = `cursor ${state}`; cur.dataset.state = state; }
    });
  }

  return { nf, MINUS, reduce, money, signed, runtime, rating, plural, esc, api, toast, openDialog, cursor };
})();
