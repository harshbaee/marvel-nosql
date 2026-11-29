/* The ledger: which MCU films paid off, and what goes with it. Headlines are computed from the same rows the charts draw. */
(() => {
  const { api, signed, nf, reduce, plural } = MB;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const D = (sec) => (reduce ? 0.001 : sec);
  const M = (v) => `$${nf.format(v)}M`;
  const sum = (list, f) => list.reduce((t, m) => t + (f(m) || 0), 0);
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const names = (xs) => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
  const cssVar = (name) => getComputedStyle($('ledger')).getPropertyValue(name).trim();
  const words = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const count = (n) => words[n] || nf.format(n);

  async function load() {
    try {
      const [stats, films] = await Promise.all([api('/api/stats'), api('/api/movies')]);
      render(stats, films);
    } catch (err) {
      console.error(err);
      $('finding').textContent = 'The ledger could not be loaded. Refresh the page to try again.';
    }
  }

  function render(stats, films) {
    const years = films.map((m) => m.year);
    const both = films.filter((m) => m.boxOffice && m.budget);
    const top = [...films].filter((m) => m.boxOffice).sort((a, b) => b.boxOffice - a.boxOffice)[0];
    const under = both.filter((m) => m.boxOffice < m.budget);
    if (!films.length) { $('finding').textContent = 'The shelf is empty, so there is nothing to add up yet.'; return; }

    // ── hero ───────────────────────────────────────────────────
    $('l-span').textContent = `The ledger · ${Math.min(...years)}–${Math.max(...years)}`;
    const box = { v: 0 };
    gsap.to(box, { v: stats.totalBoxOffice, duration: D(1.8), ease: 'power3.out', onUpdate: () => { $('k-box').innerHTML = `$${nf.format(Math.round(box.v))}<small>M</small>`; } });
    $('finding').textContent = !top ? 'No box office figures on file yet.'
      : `Worldwide box office for all ${plural(films.length, 'film')}. ${top.title} took the most, ${M(top.boxOffice)}` +
        (under.length === 0 ? ', and every film earned back its budget.' : under.length === 1 ? `; ${under[0].title} is the only one that earned less than it cost.` : `; ${names(under.map((m) => m.title))} earned less than they cost.`);
    $('k-films').textContent = nf.format(stats.totalMovies);
    $('k-budget').innerHTML = `$${nf.format(stats.totalBudget)}<small>M</small>`;
    $('k-mult').innerHTML = both.length ? `$${(sum(both, (m) => m.boxOffice) / sum(both, (m) => m.budget)).toFixed(2)}` : '—';
    const votes = sum(films, (m) => m.ratings.length);
    $('k-rating').innerHTML = stats.overallAvgRating ? `${stats.overallAvgRating.toFixed(1)}<small>/5 · ${nf.format(votes)} votes</small>` : '—';

    // ── hits and misses ────────────────────────────────────────
    const profit = both.map((m) => m.boxOffice - m.budget);
    const hits = profit.filter((v) => v > 0).length;
    $('h-profit').textContent = `${count(hits)} films grossed more than they cost. ${under.length ? `${count(under.length)} did not.` : 'None fell short.'}`;
    const best = profit.indexOf(Math.max(...profit));
    const short = (t) => (t.length > 16 ? t.slice(0, 14).trimEnd() + '…' : t);
    $('c-profit').style.setProperty('--chart-muted', cssVar('--red'));
    const res = Charts.diverging($('c-profit'), {
      labels: both.map((m) => `Phase ${m.phase}`),
      values: profit,
      tips: both.map((m, i) => `${m.title} (${m.year}): ${signed(profit[i], M)}`),
      above: 'Grossed more than it cost', below: 'Grossed less than it cost',
      xAt: [...new Set(both.map((m) => m.phase))].map((p) => both.findIndex((m) => m.phase === p)),
      format: M, height: 300,
      annotations: [best, ...under.map((m) => both.indexOf(m))].map((i) => ({ at: i, label: `${both[i].title} ${signed(profit[i], M)}`, short: short(both[i].title) })),
    });
    $('profit-legend').replaceChildren(res.legend);

    // ── year by year ───────────────────────────────────────────
    const y0 = Math.min(...years), y1 = Math.max(...years);
    const yearLabels = Array.from({ length: y1 - y0 + 1 }, (_, i) => String(y0 + i));
    const perYear = yearLabels.map((y) => sum(films.filter((m) => String(m.year) === y), (m) => m.boxOffice));
    let run = 0;
    const cumulative = perYear.map((v) => (run += v));
    const bestYear = perYear.indexOf(Math.max(...perYear));
    $('h-years').textContent = `${yearLabels[bestYear]} was the biggest year: ${M(perYear[bestYear])}.`;
    Charts.bars($('c-years'), { labels: yearLabels, values: perYear, highlight: bestYear, colour: cssVar('--red'), mutedColour: cssVar('--ink'), format: M, height: 240 });
    Charts.line($('c-cumulative'), { labels: yearLabels, series: [{ name: 'Running total', values: cumulative }], format: M, height: 240, endLabel: true });

    // ── leaderboards ───────────────────────────────────────────
    const board = (id, rows, f, none) => (rows.length
      ? Charts.barList($(id), rows.slice(0, 5).map((r) => ({ label: r.title, value: r.value })), { format: f, thin: true })
      : ($(id).innerHTML = `<p class="empty-note">${none}</p>`));
    board('lb-rated', stats.topRated, (v) => v.toFixed(1), 'No film has a vote yet.');
    board('lb-grossing', stats.highestGrossing, M, 'No box office figures yet.');
    board('lb-roi', stats.bestROI, (v) => `${signed(v)}%`, 'No film has both a budget and a box office yet.');
    board('lb-viewed', stats.mostViewed.filter((r) => r.value > 0), nf.format, 'Nobody has opened a film yet. Open one from the shelf.');

    // ── quality and money ──────────────────────────────────────
    const rated = films.filter((m) => m.ratings.length && m.boxOffice);
    if (rated.length > 2) {
      const r = pearson(rated.map((m) => m.averageRating), rated.map((m) => m.boxOffice));
      $('corr').textContent = `Each dot is a film · r = ${r.toFixed(2)} across ${rated.length} rated films`;
      $('h-corr').textContent = r >= 0.5 ? 'Better-rated films do tend to earn more.' : r >= 0.2 ? 'A better rating helps, but only a little.' : 'Ratings barely move the box office.';
    }
    const dirs = Object.entries(stats.directorCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    $('dir-meta').textContent = `Directors with the most films · top 6 of ${dirs.length}`;
    Charts.barList($('c-directors'), dirs.slice(0, 6).map(([label, value]) => ({ label, value })));
    drawOnResize($('c-scatter'), (el) => scatter(el, rated));

    // ── phase by phase ─────────────────────────────────────────
    const grossed = films.filter((m) => m.boxOffice);
    const byPhase = [...new Set(grossed.map((m) => m.phase))].map((p) => [p, median(grossed.filter((m) => m.phase === p).map((m) => m.boxOffice))]);
    const lead = byPhase.sort((a, b) => b[1] - a[1])[0];
    if (lead) $('h-phases').textContent = `Phase ${lead[0]} has the biggest median film: ${M(Math.round(lead[1]))}.`;
    drawOnResize($('c-phases'), (el) => phaseStrip(el, grossed));

    reveal();
  }

  // ── motion: the hero rises on load, each chapter as it scrolls in ──
  function reveal() {
    if (reduce) return;
    gsap.from('.l-hero .m > *', { yPercent: 110, duration: 0.9, ease: 'power3.out', stagger: 0.08 });
    if (!window.ScrollTrigger) return;
    gsap.registerPlugin(ScrollTrigger);
    document.querySelectorAll('.chapter').forEach((ch) => {
      gsap.from(ch.querySelectorAll('.c-head > *'), { y: 32, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1, scrollTrigger: { trigger: ch, start: 'top 80%', once: true } });
      gsap.from(ch.querySelectorAll('.reveal'), { clipPath: 'inset(0% 100% 0% 0%)', duration: 1.2, ease: 'power3.inOut', stagger: 0.12, clearProps: 'clipPath', scrollTrigger: { trigger: ch, start: 'top 70%', once: true } });
    });
  }

  function pearson(xs, ys) {
    const n = xs.length, mx = sum(xs, (v) => v) / n, my = sum(ys, (v) => v) / n;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
    return dx && dy ? num / Math.sqrt(dx * dy) : 0;
  }

  // ── two small SVG charts drawn to the same rules as charts.js ──
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent?.appendChild(n); return n; };
  const txt = (parent, s, attrs) => { const t = el('text', attrs, parent); t.textContent = s; return t; };
  function drawOnResize(host, draw) {
    let w = -99;
    const go = () => { if (Math.abs(host.clientWidth - w) > 4) { w = host.clientWidth; draw(host); } };
    go();
    new ResizeObserver(go).observe(host);
    document.fonts?.ready.then(() => draw(host));
  }
  function frame(host, h, label) {
    host.innerHTML = '';
    const w = Math.max(280, host.clientWidth);
    const s = el('svg', { viewBox: `0 0 ${w} ${h}`, width: '100%', height: h, role: 'img', 'aria-label': label, class: 'dot-chart', style: 'display:block;overflow:visible;font-variant-numeric:tabular-nums' }, host);
    return { s, w };
  }

  function scatter(host, rows) {
    if (!rows.length) { host.innerHTML = '<p class="empty-note">No rated film has a box office figure yet.</p>'; return; }
    const h = 320, padB = 44, padT = 8;
    const { s, w } = frame(host, h, `Fan rating against box office for ${rows.length} films`);
    const yt = Charts.ticks(0, Math.max(...rows.map((m) => m.boxOffice)), 4);
    const padL = 12 + Math.max(...yt.map((v) => M(v).length)) * 7;
    const xt = Charts.ticks(Math.floor(Math.min(...rows.map((m) => m.averageRating)) * 2) / 2, 5, 4).filter((v) => v <= 5);
    const x = (v) => padL + ((w - padL - 8) * (v - xt[0])) / (xt.at(-1) - xt[0]);
    const y = (v) => padT + (h - padT - padB) * (1 - v / yt.at(-1));
    const grid = cssVar('--grid'), ink = cssVar('--ink'), red = cssVar('--red');
    for (const v of yt) {
      el('line', { x1: padL, x2: w, y1: y(v), y2: y(v), stroke: grid, 'shape-rendering': 'crispEdges' }, s);
      txt(s, M(v), { x: padL - 8, y: y(v) + 4, 'text-anchor': 'end' });
    }
    xt.forEach((v, i) => txt(s, v.toFixed(1), { x: x(v), y: h - padB + 18, 'text-anchor': i === 0 ? 'start' : i === xt.length - 1 ? 'end' : 'middle' }));
    txt(s, 'Fan rating out of 5', { x: padL, y: h - 4 });
    // least-squares trend, as a dashed red rule
    const n = rows.length, mx = sum(rows, (m) => m.averageRating) / n, my = sum(rows, (m) => m.boxOffice) / n;
    const den = sum(rows, (m) => (m.averageRating - mx) ** 2);
    if (den) {
      const b = sum(rows, (m) => (m.averageRating - mx) * (m.boxOffice - my)) / den, a = my - b * mx;
      const clampY = (v) => Math.max(0, Math.min(yt.at(-1), v));
      el('line', { x1: x(xt[0]), y1: y(clampY(a + b * xt[0])), x2: x(xt.at(-1)), y2: y(clampY(a + b * xt.at(-1))), stroke: red, 'stroke-dasharray': '5 4', 'stroke-width': 1.5 }, s);
    }
    for (const m of rows) {
      const c = el('circle', { cx: x(m.averageRating), cy: y(m.boxOffice), r: 5, fill: ink, 'fill-opacity': 0.8 }, s);
      el('title', {}, c).textContent = `${m.title}: ${m.averageRating.toFixed(1)}/5, ${M(m.boxOffice)}`;
    }
    // name the top grosser and the best-rated film beside their dots
    const named = new Set([rows.reduce((a, b) => (b.boxOffice > a.boxOffice ? b : a)), rows.reduce((a, b) => (b.averageRating > a.averageRating ? b : a))]);
    for (const m of named) {
      const cx = x(m.averageRating), right = cx < w - 200;
      txt(s, m.title, { x: right ? cx + 10 : cx - 10, y: y(m.boxOffice) + 4, 'text-anchor': right ? 'start' : 'end', class: 'ink' });
    }
  }

  function phaseStrip(host, rows) {
    if (!rows.length) { host.innerHTML = '<p class="empty-note">No box office figures yet.</p>'; return; }
    const phases = [...new Set(rows.map((m) => m.phase))].sort();
    const band = 48, padT = 4, padB = 26, h = padT + phases.length * band + padB;
    const { s, w } = frame(host, h, 'Box office of each film, grouped by phase');
    const padL = 72, padR = 132;
    const xt = Charts.ticks(0, Math.max(...rows.map((m) => m.boxOffice)), 5);
    const x = (v) => padL + ((w - padL - padR) * v) / xt.at(-1);
    const grid = cssVar('--grid'), ink = cssVar('--ink'), red = cssVar('--red'), bottom = padT + phases.length * band;
    xt.forEach((v, i) => {
      el('line', { x1: x(v), x2: x(v), y1: padT, y2: bottom, stroke: grid, 'shape-rendering': 'crispEdges' }, s);
      txt(s, M(v), { x: x(v), y: bottom + 18, 'text-anchor': i === 0 ? 'start' : i === xt.length - 1 ? 'end' : 'middle' });
    });
    phases.forEach((p, i) => {
      const cy = padT + i * band + band / 2, list = rows.filter((m) => m.phase === p), med = median(list.map((m) => m.boxOffice));
      txt(s, `Phase ${p}`, { x: 0, y: cy + 4, class: 'ink' });
      for (const m of list) el('title', {}, el('circle', { cx: x(m.boxOffice), cy, r: 6, fill: ink, 'fill-opacity': 0.35 }, s)).textContent = `${m.title}: ${M(m.boxOffice)}`;
      el('line', { x1: x(med), x2: x(med), y1: cy - 13, y2: cy + 13, stroke: red, 'stroke-width': 3 }, s);
      txt(s, `median ${M(Math.round(med))}`, { x: w, y: cy + 4, 'text-anchor': 'end' });
    });
  }

  load();
})();
