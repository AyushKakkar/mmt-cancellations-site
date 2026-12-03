(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const slides = $$('.slide');
  const tip = $('#tip');

  /* ---------- tooltip ---------- */
  function showTip(e, html) { tip.innerHTML = html; tip.classList.add('on'); moveTip(e); }
  function moveTip(e) { tip.style.left = e.clientX + 'px'; tip.style.top = e.clientY + 'px'; }
  function hideTip() { tip.classList.remove('on'); }
  function bindTip(el, html) {
    el.addEventListener('mouseenter', e => showTip(e, typeof html === 'function' ? html() : html));
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseleave', hideTip);
  }

  /* ---------- count-up ---------- */
  const fmt = (v, dec) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  function countUp(el) {
    if (el.dataset.done) return; el.dataset.done = 1;
    const to = parseFloat(el.dataset.to), dec = +(el.dataset.dec || 0), dur = 1100, t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(to, dec); return; }
    const step = t => {
      const p = Math.min(1, (t - t0) / dur), ease = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(to * ease, dec);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- slide 2: waffle ---------- */
  const waffle = $('#waffle');
  for (let i = 0; i < 100; i++) {
    const c = document.createElement('i');
    const kept = i < 63;
    c.dataset.k = kept ? 'in' : 'out';
    bindTip(c, kept ? 'Booking ' + (i + 1) + ' of 100 · <b>checked in</b>' : 'Booking ' + (i + 1) + ' of 100 · <b>cancelled or no-show</b>');
    waffle.appendChild(c);
  }
  function fillWaffle() {
    $$('i', waffle).forEach((c, i) => setTimeout(() => c.classList.add(c.dataset.k), i * 12));
  }
  $$('.lg').forEach(b => {
    const other = b.dataset.k === 'in' ? 'dim-out' : 'dim-in';
    b.addEventListener('mouseenter', () => waffle.classList.add(other));
    b.addEventListener('mouseleave', () => waffle.classList.remove(other));
  });

  /* ---------- slide 3: pipeline ---------- */
  const pipeline = $('#pipeline');

  /* ---------- slide 5: lead-time bars (deck figures) ---------- */
  const lead = [
    ['0–7 days', 9.6], ['8–30 days', 27.9], ['31–90 days', 37.7],
    ['91–180 days', 44.7], ['181–365 days', 55.5], ['Over 365 days', 67.7]
  ];
  const lb = $('#leadbars');
  lead.forEach(([label, rate], i) => {
    const l = document.createElement('span'); l.className = 'lb-label'; l.textContent = label;
    const bar = document.createElement('div'); bar.className = 'lb-bar';
    const kept = document.createElement('span'); kept.className = 'kept'; kept.dataset.w = (100 - rate) + '%';
    bar.appendChild(kept);
    if (i === 0) { const t = document.createElement('span'); t.className = 'inlab'; t.style.left = '14px'; t.textContent = 'CHECKED IN'; bar.appendChild(t); }
    if (i === lead.length - 1) { const t = document.createElement('span'); t.className = 'inlab'; t.style.left = 'calc(' + (100 - rate) + '% + 12px)'; t.textContent = 'CANCELLED'; bar.appendChild(t); }
    const v = document.createElement('span'); v.className = 'lb-val' + (i > 2 ? ' hi' : '');
    v.innerHTML = '<span class="count" data-to="' + rate + '" data-dec="1">' + rate + '</span>%';
    const row = [l, bar, v];
    row.forEach(x => lb.appendChild(x));
    bindTip(bar, label + ': <b>' + rate + '%</b> cancelled');
    bar.addEventListener('mouseenter', () => $$('.lb-label,.lb-bar,.lb-val', lb).forEach(x => { if (!row.includes(x)) x.classList.add('row-dim'); }));
    bar.addEventListener('mouseleave', () => $$('.row-dim', lb).forEach(x => x.classList.remove('row-dim')));
  });
  function growLead() { $$('.kept', lb).forEach((k, i) => setTimeout(() => { k.style.width = k.dataset.w; }, 150 + i * 90)); }

  /* ---------- slide 6: value stack (deck figures) ---------- */
  const segs = [
    { v: 10.2, pct: '61%', name: 'Online travel agent', val: '€10.2M', bg: '#FF4D1A' },
    { v: 2.8, pct: '17%', name: 'Groups', val: '€2.8M', bg: '#2F3640' },
    { v: 2.5, pct: '15%', name: 'Offline agent', val: '€2.5M', bg: '#5A5435' },
    { v: 1.0, pct: '', name: 'Direct', val: '€1.0M', bg: '#8C7A2E' },
    { v: 0.2, pct: '', name: '', val: '', bg: '#A8913A' }
  ];
  const stack = $('#stack');
  segs.forEach(s => {
    const d = document.createElement('div'); d.className = 'seg'; d.style.background = s.bg; d.dataset.v = s.v;
    d.innerHTML = (s.pct ? '<span>' + s.pct + '</span>' : '') + (s.name ? '<span class="lab">' + s.name + '<br>' + s.val + '</span>' : '');
    if (s.name) bindTip(d, s.name + ' · <b>' + s.val + '</b>' + (s.pct ? ' · ' + s.pct : ''));
    stack.appendChild(d);
  });
  const pad = document.createElement('div'); pad.className = 'stack-pad'; stack.after(pad);
  function growStack() { $$('.seg', stack).forEach(d => { d.style.flexBasis = (d.dataset.v / 16.7 * 100) + '%'; d.style.flexGrow = 0; }); }

  /* ---------- slide 7: matrix focus ---------- */
  const matrix = $('#matrix');
  const cells = $$('.cell', matrix);
  function focus(pred) { matrix.classList.add('focus'); cells.forEach(c => c.classList.toggle('lit', pred(c))); }
  function unfocus() { matrix.classList.remove('focus'); cells.forEach(c => c.classList.remove('lit')); }
  cells.forEach(c => { c.addEventListener('mouseenter', () => focus(x => x === c)); c.addEventListener('mouseleave', unfocus); });
  $$('.mh', matrix).forEach(h => { h.addEventListener('mouseenter', () => focus(x => x.dataset.col === h.dataset.col)); h.addEventListener('mouseleave', unfocus); });
  $$('.mr', matrix).forEach(h => { h.addEventListener('mouseenter', () => focus(x => x.dataset.row === h.dataset.row)); h.addEventListener('mouseleave', unfocus); });

  /* ---------- slide entry ---------- */
  const onEnter = {
    s2: fillWaffle,
    s3: () => pipeline.classList.add('go'),
    s5: growLead,
    s6: growStack
  };
  const dots = $$('.dots a');
  const dotNav = $('.dots');
  let current = 0;
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const s = en.target;
      if (!s.classList.contains('in')) {
        s.classList.add('in');
        $$('.count', s).forEach(countUp);
        onEnter[s.id] && onEnter[s.id]();
      }
    });
  }, { threshold: 0.3 });
  slides.forEach(s => io.observe(s));

  function updateCurrent() {
    const mid = innerHeight * 0.45;
    let idx = 0;
    slides.forEach((s, i) => { if (s.getBoundingClientRect().top <= mid) idx = i; });
    current = idx;
    dots.forEach((d, i) => d.classList.toggle('on', i === idx));
    dotNav.classList.toggle('dark', slides[idx].classList.contains('navy'));
    const max = document.documentElement.scrollHeight - innerHeight;
    $('#progressBar').style.width = (max > 0 ? scrollY / max * 100 : 0) + '%';
  }
  addEventListener('scroll', updateCurrent, { passive: true });
  addEventListener('resize', updateCurrent);
  updateCurrent();

  /* ---------- keyboard navigation (presenter) ---------- */
  function go(i) { i = Math.max(0, Math.min(slides.length - 1, i)); slides[i].scrollIntoView({ behavior: 'smooth' }); }
  addEventListener('keydown', e => {
    if ((e.target.closest && e.target.closest('input,textarea,select')) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(k)) { e.preventDefault(); go(current + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(k)) { e.preventDefault(); go(current - 1); }
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (k === 'End') { e.preventDefault(); go(slides.length - 1); }
  });

  /* ---------- slide 4: live Tableau dashboard ---------- */
  const viz = $('#tableauViz');
  const vizBox = $('#vizBox');
  const vizState = $('#vizState');
  const browser = $('#browser');
  const fHotel = $('#fHotel'), fYear = $('#fYear'), fChannel = $('#fChannel');
  let ready = false;
  let channelField = null; // { fieldName, values: [{value, label}] }

  // The dashboard is a fixed 1200 x 800 layout (+ toolbar). Show it 1:1 when it fits, scale down only when it doesn't.
  const fitViz = () => {
    const fs = document.fullscreenElement === browser;
    const availW = vizBox.clientWidth;
    // Windowed: exact 1:1 whenever the width allows (clicks land precisely); shrink only on narrow screens.
    // Fullscreen: fit the screen height.
    const availH = fs ? (innerHeight - vizBox.getBoundingClientRect().top) : Infinity;
    const k = Math.min(fs ? 2 : 1, availW / 1200, availH / 827);
    vizBox.style.setProperty('--vz', k);
    vizBox.classList.toggle('scaled', Math.abs(k - 1) > 0.001);
  };
  new ResizeObserver(fitViz).observe(vizBox);
  addEventListener('resize', fitViz);
  fitViz();

  const sheets = () => { try { return viz.workbook.activeSheet.worksheets || []; } catch (e) { return []; } };
  const sheet = n => sheets().find(w => w.name === n);

  function setBusy(msg) { vizState.classList.remove('live'); vizState.textContent = msg; }
  function setLive() { vizState.classList.add('live'); vizState.textContent = 'Live · click anything'; }

  async function loadChannels() {
    const ws = sheet('Channel');
    if (!ws) return;
    const dt = await ws.getSummaryDataAsync();
    // the dimension column is the one with text values
    let col = dt.columns.findIndex(c => c.dataType === 'string');
    if (col < 0) col = 0;
    const seen = new Map();
    dt.data.forEach(r => { const c = r[col]; if (!seen.has(c.value)) seen.set(c.value, c.formattedValue); });
    channelField = { fieldName: dt.columns[col].fieldName, values: [...seen].map(([value, label]) => ({ value, label })) };
    channelField.values.forEach(v => {
      const o = document.createElement('option');
      o.value = v.value; o.textContent = v.label;
      fChannel.appendChild(o);
    });
  }

  viz.addEventListener('firstinteractive', async () => {
    ready = true;
    vizBox.classList.add('live');
    [fHotel, fYear, fChannel].forEach(s => { s.disabled = false; });
    setLive();
    try { await loadChannels(); } catch (e) { console.warn(e); }
  });
  setTimeout(() => { if (!ready) setBusy(navigator.onLine ? 'Still loading…' : 'Offline: showing snapshot'); }, 20000);

  // Apply a categorical filter to every worksheet on the dashboard (empty value = all).
  async function applyFilter(field, value) {
    setBusy('Updating…');
    await Promise.all(sheets().map(ws =>
      (value ? ws.applyFilterAsync(field, [value], 'replace', {}) : ws.clearFilterAsync(field)).catch(() => {})));
    setLive();
  }
  async function selectChannel(value) {
    const ws = sheet('Channel');
    if (!ws || !channelField) return;
    setBusy('Updating…');
    try {
      if (value) await ws.selectMarksByValueAsync([{ fieldName: channelField.fieldName, value: [value] }], 'select-replace');
      else await ws.clearSelectedMarksAsync();
    } catch (e) { console.warn('channel selection failed', e); }
    setLive();
  }
  const isOTA = label => /online\s*(ta|travel)/i.test(label || '');
  function syncChannelCard() {
    const label = fChannel.selectedOptions[0] ? fChannel.selectedOptions[0].textContent : '';
    fChannel.classList.toggle('set', !!fChannel.value);
    $$('.wk').forEach(x => x.classList.toggle('on', x.dataset.act === 'channel' && !!fChannel.value && isOTA(label)));
  }

  fHotel.addEventListener('change', () => { fHotel.classList.toggle('set', !!fHotel.value); applyFilter('Hotel', fHotel.value); });
  fYear.addEventListener('change', () => { fYear.classList.toggle('set', !!fYear.value); applyFilter('Arrival Date Year', fYear.value); });
  fChannel.addEventListener('change', () => { syncChannelCard(); selectChannel(fChannel.value); });

  // Keep the dropdown in sync when someone clicks a channel bar inside the dashboard itself.
  viz.addEventListener('markselectionchanged', async ev => {
    try {
      const ws = ev.detail.worksheet;
      if (!ws || ws.name !== 'Channel' || !channelField) return;
      const marks = await ev.detail.getMarksAsync();
      const t = marks.data[0];
      let v = '';
      if (t && t.data.length) {
        const ci = t.columns.findIndex(c => c.fieldName === channelField.fieldName);
        if (ci >= 0) v = t.data[0][ci].value;
      }
      fChannel.value = v;
      syncChannelCard();
    } catch (e) {}
  });

  async function resetViz() {
    if (!ready) return;
    [fHotel, fYear, fChannel].forEach(s => { s.value = ''; s.classList.remove('set'); });
    $$('.wk').forEach(x => x.classList.remove('on'));
    setBusy('Resetting…');
    const ch = sheet('Channel');
    try { if (ch) await ch.clearSelectedMarksAsync(); } catch (e) {}
    await Promise.all(sheets().flatMap(ws => ['Hotel', 'Arrival Date Year'].map(f => ws.clearFilterAsync(f).catch(() => {}))));
    setLive();
  }

  $$('.wk').forEach(b => b.addEventListener('click', () => {
    if (!ready) { setBusy('Dashboard still loading…'); return; }
    const on = !b.classList.contains('on');
    $$('.wk').forEach(x => x.classList.remove('on'));
    if (on) b.classList.add('on');
    if (b.dataset.act === 'channel') {
      const ota = channelField && channelField.values.find(v => isOTA(v.label));
      const val = on && ota ? ota.value : '';
      fChannel.value = val;
      fChannel.classList.toggle('set', !!val);
      selectChannel(val);
    }
  }));
  $('#resetViz').addEventListener('click', resetViz);
  $('#fullViz').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (browser.requestFullscreen) browser.requestFullscreen();
  });
  document.addEventListener('fullscreenchange', () => setTimeout(fitViz, 50));
})();
