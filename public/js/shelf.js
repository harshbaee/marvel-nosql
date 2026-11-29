/* The shelf: every film as a boxed case on an endless shelf. One GSAP ticker loop moves it; GSAP timelines
   run the caption swaps and the sheet that grows out of the cover. Data comes from the REST API. */
(() => {
  const { api, toast, esc, money, signed, runtime, rating, plural, nf, reduce, openDialog, cursor } = MB;
  const $ = (id) => document.getElementById(id);
  const D = (sec) => (reduce ? 0.001 : sec);
  const COPIES = 3;
  // spine print colour per phase: [paper, ink]
  const SPINE = { 1: ['#1F1D1B', '#EDEBE6'], 2: ['#D8D0BE', '#141414'], 3: ['#9E2B27', '#F4F2ED'], 4: ['#2E3B47', '#EDEBE6'], 5: ['#C29A45', '#141414'] };
  const BLOB_DELAYS = [0, 0.12, 0.22, 0.3, 0.36, 0.42, 0.18];

  let films = [], N = 0, V = 0, tapes = [];
  let H = 0, W = innerWidth, ws = 0, d = 0, gap = 0, shelfCy = 0;
  let s = 0, T = 0, hover = -1, active = -1, isOpen = false;
  let tiltX = 0, tiltY = 0, onCover = false;
  let drag = null, suppressClick = false, wheelTimer = 0;
  const stage = $('stage'), shelf = $('shelf'), play = $('play'), detail = $('detail');

  const smooth = (x) => x * x * (3 - 2 * x);
  const B = (r) => (Math.abs(r) < 1 ? (r + Math.sin(Math.PI * r) / Math.PI) / 2 : Math.sign(r) * 0.5);
  const F = (r) => r * (ws + gap) + (d - ws + 1.6 * gap) * B(r);
  const rel = (v) => { let r = (((v - s) % V) + V) % V; if (r > V / 2) r -= V; return r; };
  const filmAt = (v) => (((Math.round(v) % N) + N) % N);

  function measure() {
    H = $('probe').getBoundingClientRect().height;
    W = innerWidth;
    ws = H * 0.13; d = H * (2 / 3); gap = H * 0.03;
    stage.style.setProperty('--ws', `${ws}px`);
    stage.style.setProperty('--d', `${d}px`);
    const r = shelf.getBoundingClientRect();
    shelfCy = r.top + r.height / 2;
    play.style.left = `${W / 2 - 0.5 * d - 6}px`;
    play.style.top = `${shelfCy + 0.36 * H}px`;
  }

  // ── build the cases ──────────────────────────────────────────
  function caseHTML(m) {
    const [bg, ink] = SPINE[m.phase] || SPINE[1];
    return `<div class="sp" style="--spine:${bg};--spine-ink:${ink}">
        <span class="sp-phase">P${m.phase}</span><span class="sp-title">${esc(m.title)}</span><span class="sp-num">${m.mcuOrder}</span>
      </div>
      <div class="cv">
        <div class="cv-art"><span class="lbl">MarvelBase · Phase ${m.phase}</span><span class="cv-title">${esc(m.title)}</span>
          <span><span class="lbl">${m.year}</span><div class="cv-band"></div></span></div>
        ${m.posterUrl ? `<img src="${esc(m.posterUrl)}" alt="" draggable="false">` : ''}
      </div>`;
  }

  function build() {
    N = films.length; V = N * COPIES;
    stage.innerHTML = '';
    tapes = [];
    $('shelf-state').hidden = N > 0;
    for (let v = 0; v < V; v++) {
      const el = document.createElement('div');
      el.className = 'tape';
      el.dataset.v = v;
      el.innerHTML = caseHTML(films[v % N]);
      el.addEventListener('pointerenter', () => { hover = v; });
      el.addEventListener('pointerleave', () => { if (hover === v) hover = -1; });
      stage.appendChild(el);
      tapes.push({ el, sp: el.firstElementChild, cv: el.lastElementChild, v, lift: 0, hidden: false });
    }
    const years = films.map((m) => m.year);
    $('count-label').textContent = N ? `${plural(N, 'film')} · ${Math.min(...years)}–${Math.max(...years)}` : '';
  }
  // a dead poster link leaves the printed cover underneath
  stage.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

  // ── one loop for the whole shelf ─────────────────────────────
  function frame(_, dms) {
    if (!N) return;
    const dt = Math.min(dms, 50) / 1000;
    const k = reduce ? 1e3 : drag?.moved ? 18 : 5.2;
    s += (T - s) * (1 - Math.exp(-k * dt));
    if (Math.abs(T - s) < 1e-4) s = T;
    if (Math.abs(s) > V * 4) { const shift = Math.round(s / V) * V; s -= shift; T -= shift; }

    const mx = cursor.x, my = cursor.y;
    onCover = !isOpen && Math.abs(mx - W / 2) < 0.55 * d && Math.abs(my - shelfCy) < 0.55 * H && Math.abs(T - s) < 0.3;
    const tyT = onCover ? ((mx - W / 2) / (0.55 * d)) * 9 : ((mx - W / 2) / W) * 5;
    const txT = onCover ? (-(my - shelfCy) / (H / 2)) * 6 : 0;
    const kt = reduce ? 1 : 1 - Math.exp(-7 * dt);
    tiltY += (tyT - tiltY) * kt; tiltX += (txT - tiltX) * kt;

    const limit = W / 2 + 1.5 * d;
    for (const t of tapes) {
      const r = rel(t.v), x = F(r);
      if (Math.abs(x) > limit) { if (!t.hidden) { t.el.style.visibility = 'hidden'; t.hidden = true; } continue; }
      if (t.hidden) { t.el.style.visibility = ''; t.hidden = false; }
      const o = smooth(Math.max(0, 1 - Math.abs(r)));
      const liftT = hover === t.v && Math.abs(r) > 0.5 ? 1 : 0;
      t.lift += (liftT - t.lift) * (reduce ? 1 : 1 - Math.exp(-12 * dt));
      const y = -o * 0.025 * H - t.lift * 0.045 * H;
      t.el.style.transform = `translate3d(${x}px,${y}px,${o * 0.2 * H}px) rotateZ(${-4.5 * o}deg) rotateX(${tiltX * o}deg) rotateY(${-90 * o + tiltY * o}deg)`;
      t.el.style.zIndex = Math.round(100 - Math.abs(r) * 4);
      t.sp.style.setProperty('--shade', (o * 0.55).toFixed(3));
      t.cv.style.setProperty('--shade', ((1 - o) * 0.5).toFixed(3));
    }

    const a = filmAt(s);
    if (a !== active) setActive(a, Math.sign(T - s) || 1);
    play.style.transform = `scale(${isOpen ? 0 : smooth(Math.max(0, 1 - Math.abs(T - s) * 3))})`;
    cursor.override = isOpen ? null : onCover ? 'open' : hover >= 0 && Math.abs(rel(hover)) > 0.5 ? 'spine' : null;
  }

  // ── caption and phase tabs ───────────────────────────────────
  function swap(mask, text, dir) {
    const span = document.createElement('span');
    span.textContent = text;
    mask.appendChild(span);
    for (const old of [...mask.children]) {
      if (old === span || old.dataset.leaving) continue;
      old.dataset.leaving = '1';
      gsap.to(old, { yPercent: -dir * 105, duration: D(0.65), ease: 'power3.out', onComplete: () => old.remove() });
    }
    gsap.fromTo(span, { yPercent: dir * 105 }, { yPercent: 0, duration: D(0.65), ease: 'power3.out' });
  }

  function captionMeta(m) {
    const votes = m.ratings?.length || 0;
    return [m.year, m.runtime && runtime(m.runtime), votes ? `${rating(m.averageRating)} / 5 from ${plural(votes, 'vote')}` : 'No votes yet'].filter(Boolean).join(' · ');
  }

  function setActive(a, dir) {
    active = a;
    const m = films[a];
    swap($('cap-sub'), `Phase ${m.phase} · Film ${m.mcuOrder} of ${N} · ${m.director}`, dir);
    swap($('cap-title'), m.title, dir);
    swap($('cap-meta'), captionMeta(m), dir);
    const tab = document.querySelector(`.phases [data-phase="${m.phase}"]`);
    document.querySelectorAll('.phases [data-phase]').forEach((b) => b.classList.toggle('on', b === tab));
    if (tab) gsap.to('#phase-ind', { x: tab.offsetLeft, width: tab.offsetWidth, duration: D(0.6), ease: 'power3.out' });
  }

  // move to a film by the shortest way round the loop
  function goTo(i) {
    const base = Math.round(T);
    let delta = (((i - filmAt(base)) % N) + N) % N;
    if (delta > N / 2) delta -= N;
    T = base + delta;
  }

  // ── input ────────────────────────────────────────────────────
  shelf.addEventListener('pointerdown', (e) => { if (N) drag = { x: e.clientX, T0: T, moved: false, id: e.pointerId }; });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 5) { drag.moved = true; shelf.setPointerCapture(e.pointerId); }
    if (drag.moved) T = drag.T0 - dx / (ws + gap);
  });
  addEventListener('pointerup', () => {
    if (!drag) return;
    if (drag.moved) { T = Math.round(T); suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
    drag = null;
  });
  shelf.addEventListener('click', (e) => {
    if (suppressClick || isOpen) return;
    const el = e.target.closest('.tape');
    if (!el) {
      // Chrome does not hit-test the turned cover face, so the open cover is found by its screen rectangle
      const c = N && coverRect();
      if (c && e.clientX >= c.left && e.clientX <= c.right && e.clientY >= c.top && e.clientY <= c.bottom) openDetail();
      return;
    }
    const r = rel(+el.dataset.v);
    if (Math.abs(r) < 0.5) openDetail(); else T = Math.round(T + r);
  });
  addEventListener('wheel', (e) => {
    if (isOpen || !N || document.querySelector('dialog[open]')) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    T += (delta / (ws + gap)) * 0.5;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { T = Math.round(T); }, 160);
  }, { passive: true });
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && isOpen) return closeDetail();
    if (isOpen || !N) return;
    if (e.key === 'ArrowRight') { T = Math.round(T) + 1; e.preventDefault(); }
    if (e.key === 'ArrowLeft') { T = Math.round(T) - 1; e.preventDefault(); }
    if (e.key === 'Enter' && (document.activeElement === document.body || document.activeElement === shelf)) openDetail();
  });
  $('prev').addEventListener('click', () => { T = Math.round(T) - 1; });
  $('next').addEventListener('click', () => { T = Math.round(T) + 1; });
  play.addEventListener('click', () => openDetail());
  document.querySelector('.phases').addEventListener('click', (e) => {
    const b = e.target.closest('[data-phase]');
    if (!b || !N) return;
    const i = b.dataset.phase === 'all' ? 0 : films.findIndex((m) => String(m.phase) === b.dataset.phase);
    if (i >= 0) goTo(i);
    else toast(`No Phase ${b.dataset.phase} films on the shelf yet`);
  });
  addEventListener('resize', measure);

  // ── the film sheet ───────────────────────────────────────────
  const blobs = [...document.querySelectorAll('#blobs circle')];
  const lines = () => detail.querySelectorAll('.m > *');
  const coverRect = () => {
    const t = tapes.filter((x) => !x.hidden).sort((a, b) => Math.abs(rel(a.v)) - Math.abs(rel(b.v)))[0];
    return t.cv.getBoundingClientRect();
  };
  const insetOf = (r) => `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 3px)`;
  const outside = [$('shelf-ui'), document.querySelector('.bar'), document.querySelector('.foot')];

  function moneyHTML(v) { return v == null ? '—' : `$${nf.format(v)}<small>M</small>`; }
  function fillFigures(m) {
    const votes = m.ratings?.length || 0;
    $('d-box').innerHTML = moneyHTML(m.boxOffice);
    $('d-budget').innerHTML = moneyHTML(m.budget);
    $('d-roi').innerHTML = m.roi == null ? '—' : `${signed(m.roi)}<small>%</small>`;
    $('d-rating').innerHTML = votes ? `${rating(m.averageRating)}<small>/5</small>` : '—';
    $('d-votes').textContent = votes ? `${plural(votes, 'vote')} so far` : 'Be the first to vote';
    $('d-views').textContent = `Opened ${plural(m.views || 0, 'time')}`;
  }
  function fillDetail(m) {
    $('d-sub').textContent = `Phase ${m.phase} · Film ${m.mcuOrder} of ${N}`;
    $('d-title').textContent = m.title;
    $('d-meta').textContent = [m.year, m.runtime && runtime(m.runtime), `Directed by ${m.director}`].filter(Boolean).join(' / ');
    $('d-syn').textContent = m.description || 'No synopsis on file yet. Edit the film to add one.';
    $('d-cast').textContent = m.cast?.length ? `With ${m.cast.join(', ')}.` : '';
    fillFigures(m);
    // the printed cover under the poster, in case the poster link is dead
    const fb = $('p-fallback');
    fb.textContent = '';
    const words = m.title.split(' '), rows = [''];
    for (const w of words) { if ((rows.at(-1) + ' ' + w).trim().length > 12) rows.push(w); else rows[rows.length - 1] = (rows.at(-1) + ' ' + w).trim(); }
    rows.forEach((row, i) => { const ts = document.createElementNS('http://www.w3.org/2000/svg', 'tspan'); ts.setAttribute('x', 40); ts.setAttribute('dy', i ? 58 : 0); ts.textContent = row; fb.appendChild(ts); });
    const img = $('p-image');
    img.style.display = m.posterUrl ? '' : 'none';
    if (m.posterUrl) img.setAttribute('href', m.posterUrl); else img.removeAttribute('href');
  }
  $('p-image').addEventListener('error', () => { $('p-image').style.display = 'none'; });

  function openDetail() {
    if (isOpen || !N) return;
    T = Math.round(T);
    const m = films[filmAt(T)];
    fillDetail(m);
    const r = coverRect();
    isOpen = true;
    outside.forEach((el) => { el.inert = true; });
    detail.hidden = false;
    detail.scrollTop = 0;
    gsap.set(blobs, { attr: { r: reduce ? 720 : 0 } });
    gsap.set(detail, { transformOrigin: `${r.left + r.width / 2}px ${r.top + r.height / 2}px` });
    const tl = gsap.timeline();
    tl.fromTo(detail, { clipPath: insetOf(r), rotate: -4.5 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', rotate: 0, duration: D(1.05), ease: 'expo.inOut' })
      .fromTo(lines(), { yPercent: 110 }, { yPercent: 0, duration: D(0.9), ease: 'power3.out', stagger: D(0.075) }, D(0.62));
    if (!reduce) blobs.forEach((b, i) => tl.to(b, { attr: { r: 720 }, duration: 1.25, ease: 'power3.out' }, 0.52 + BLOB_DELAYS[i]));
    $('d-close').focus({ preventScroll: true });

    // opening a film counts one page view; the fresh copy updates the figures
    api(`/api/movies/${m._id}`).then((fresh) => { Object.assign(m, fresh); if (isOpen) fillFigures(m); }).catch(() => {});
  }

  function closeDetail(instant = false) {
    if (!isOpen) return;
    const done = () => { detail.hidden = true; isOpen = false; outside.forEach((el) => { el.inert = false; }); gsap.set(detail, { clearProps: 'clipPath,rotate' }); };
    if (instant || reduce) return done();
    gsap.to(detail, { clipPath: insetOf(coverRect()), rotate: -4.5, duration: 0.85, ease: 'expo.inOut', onComplete: done });
  }
  $('d-close').addEventListener('click', () => closeDetail());

  // ── rate ─────────────────────────────────────────────────────
  const starBtns = [...document.querySelectorAll('#stars button')];
  const light = (n) => starBtns.forEach((b, i) => b.classList.toggle('on', i < n));
  starBtns.forEach((b, i) => {
    b.addEventListener('pointerenter', () => light(i + 1));
    b.addEventListener('focus', () => light(i + 1));
    b.addEventListener('click', async () => {
      const m = films[active], value = i + 1;
      starBtns.forEach((x) => { x.disabled = true; });
      try {
        const res = await api(`/api/movies/${m._id}/rate`, { method: 'POST', body: { rating: value } });
        m.ratings = [...(m.ratings || []), value];
        m.averageRating = res.averageRating;
        fillFigures(m);
        swap($('cap-meta'), captionMeta(m), 1);
        toast(`Rated ${value}/5 · the average is now ${rating(res.averageRating)}`);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        starBtns.forEach((x) => { x.disabled = false; });
      }
    });
  });
  $('stars').addEventListener('pointerleave', () => light(0));
  $('stars').addEventListener('focusout', () => light(0));

  // ── add / edit ───────────────────────────────────────────────
  const form = $('film-form');
  const FIELDS = ['title', 'year', 'phase', 'mcuOrder', 'runtime', 'director', 'budget', 'boxOffice', 'cast', 'posterUrl', 'description'];
  let editingId = null;

  function openForm(m) {
    editingId = m?._id || null;
    $('film-dialog-h').textContent = m ? `Edit ${m.title}` : 'Put a film on the shelf';
    $('film-save').textContent = m ? 'Save the changes' : 'Put it on the shelf';
    $('form-error').hidden = true;
    for (const f of FIELDS) form.elements[f].value = f === 'cast' ? (m?.cast || []).join(', ') : m?.[f] ?? '';
    if (!m) form.elements.mcuOrder.value = Math.max(0, ...films.map((x) => x.mcuOrder)) + 1;
    openDialog($('film-dialog'));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const v = (f) => form.elements[f].value.trim();
    const num = (f) => (v(f) === '' ? null : Number(v(f)));
    const body = {
      title: v('title'), year: num('year'), phase: num('phase'), mcuOrder: num('mcuOrder'), runtime: num('runtime'),
      director: v('director'), budget: num('budget'), boxOffice: num('boxOffice'),
      cast: v('cast').split(',').map((x) => x.trim()).filter(Boolean), posterUrl: v('posterUrl'), description: v('description'),
    };
    const save = $('film-save');
    save.disabled = true;
    try {
      const saved = await api(editingId ? `/api/movies/${editingId}` : '/api/movies', { method: editingId ? 'PUT' : 'POST', body });
      $('film-dialog').close();
      toast(editingId ? `Saved ${saved.title}` : `${saved.title} is on the shelf`);
      await load(saved._id);
      if (isOpen) fillDetail(films[filmAt(T)]);
    } catch (err) {
      $('form-error').textContent = err.data?.messages?.join(' ') || err.message;
      $('form-error').hidden = false;
    } finally {
      save.disabled = false;
    }
  });
  $('add').addEventListener('click', () => openForm(null));
  $('edit').addEventListener('click', () => openForm(films[active]));

  // ── delete ───────────────────────────────────────────────────
  $('delete').addEventListener('click', () => {
    $('delete-film').textContent = films[active].title;
    openDialog($('delete-dialog'));
  });
  $('delete-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = films[active], next = films[active + 1] || films[active - 1];
    try {
      await api(`/api/movies/${m._id}`, { method: 'DELETE' });
      $('delete-dialog').close();
      closeDetail(true);
      toast(`${m.title} is off the shelf`);
      await load(next?._id);
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  // ── the index: search runs on the server ─────────────────────
  const list = $('index-list');
  function renderIndex(rows, q) {
    $('index-count').textContent = q ? `${plural(rows.length, 'film')} match “${q}”` : `All ${plural(rows.length, 'film')}, in release order`;
    list.innerHTML = rows.length
      ? rows.map((m) => `<li><button type="button" data-id="${esc(m._id)}"><span class="n">${m.mcuOrder}</span><span class="t">${esc(m.title)}</span><span class="lbl muted meta">${m.year} · Phase ${m.phase}</span></button></li>`).join('')
      : `<li class="index-empty">Nothing on the shelf matches “${esc(q)}”. Try a surname, or fewer letters.</li>`;
    gsap.fromTo(list.children, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: D(0.5), ease: 'power3.out', stagger: D(0.02) });
  }
  $('open-index').addEventListener('click', () => {
    $('q').value = '';
    renderIndex(films, '');
    openDialog($('index'));
    $('q').focus();
  });
  let qTimer, qSeq = 0;
  $('q').addEventListener('input', (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(async () => {
      const q = e.target.value.trim(), seq = ++qSeq;
      try {
        const rows = q ? await api(`/api/movies?search=${encodeURIComponent(q)}`) : films;
        if (seq === qSeq) renderIndex(rows, q);
      } catch {
        $('index-count').textContent = 'The search is unavailable right now.';
      }
    }, 200);
  });
  $('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') list.querySelector('button')?.click(); });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    $('index').close();
    const i = films.findIndex((m) => m._id === b.dataset.id);
    if (i >= 0) goTo(i);
  });

  // ── load ─────────────────────────────────────────────────────
  async function load(focusId) {
    try {
      films = await api('/api/movies');
    } catch {
      $('shelf-state').hidden = false;
      $('shelf-state').textContent = 'The shelf could not be loaded. Refresh the page to try again.';
      return;
    }
    build();
    measure();
    if (!N) { $('shelf-state').textContent = 'The shelf is empty. Add the first film.'; play.style.transform = 'scale(0)'; return; }
    // first visit opens on the biggest film of the run, sliding in from the right
    const top = films.reduce((a, b, k) => ((b.boxOffice || 0) > (films[a].boxOffice || 0) ? k : a), 0);
    const i = focusId ? Math.max(0, films.findIndex((m) => m._id === focusId)) : top;
    T = N + i;          // the middle copy, so the loop wraps far off-screen
    s = focusId ? T : T + Math.min(8, N - 1);
    active = -1;
  }

  measure();
  gsap.ticker.add(frame);
  gsap.from('.bar > *, .phases, .arrow', { y: -18, opacity: 0, duration: D(0.9), ease: 'power3.out', stagger: D(0.08), clearProps: 'transform,opacity' });
  load();
})();
