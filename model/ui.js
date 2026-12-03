/* Bonus section UI: booking console, live gauge, SHAP bars, deposit simulator. */
(() => {
  const sec = document.getElementById('engine');
  if (!sec || !window.RiskEngine) return;
  const $ = s => sec.querySelector(s);
  const form = $('#engForm');
  const status = $('#engStatus');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pct = (v, d = 0) => (v * 100).toFixed(d) + '%';
  const eur = v => '€' + Math.round(v).toLocaleString('en-US');

  const SEG_LABEL = { 'Online TA': 'Online travel agent', 'Offline TA/TO': 'Offline agent / tour operator',
    Direct: 'Direct', Groups: 'Groups', Corporate: 'Corporate', Complementary: 'Complimentary', Aviation: 'Aviation' };
  const SEG_ORDER = ['Online TA', 'Offline TA/TO', 'Direct', 'Groups', 'Corporate', 'Complementary', 'Aviation'];
  const DIST_FOR = { 'Online TA': 'TA/TO', 'Offline TA/TO': 'TA/TO', Groups: 'TA/TO', Direct: 'Direct',
    Corporate: 'Corporate', Complementary: 'Direct', Aviation: 'Corporate' };
  const MEAL_LABEL = { BB: 'Bed & breakfast', HB: 'Half board', FB: 'Full board', SC: 'Room only' };
  const LABEL = {
    lead_time: 'Days booked ahead', arrival_month: 'Arrival month', arrival_week: 'Arrival week',
    arrival_dow: 'Arrival weekday', stays_in_weekend_nights: 'Weekend nights', stays_in_week_nights: 'Weeknights',
    total_nights: 'Length of stay', adults: 'Adults', children: 'Children', babies: 'Babies',
    is_repeated_guest: 'Repeat guest', previous_cancellations: 'Past cancellations',
    previous_bookings_not_canceled: 'Past completed stays', days_in_waiting_list: 'Days on waiting list',
    adr: 'Price per night', total_of_special_requests: 'Special requests', hotel: 'Hotel',
    meal: 'Meal plan', market_segment: 'Booking channel', distribution_channel: 'Distribution channel',
    reserved_room_type: 'Room type', customer_type: 'Customer type' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const showValue = (f, v) => {
    if (f === 'arrival_month') return MONTHS[v - 1];
    if (f === 'arrival_dow') return DAYS[v];
    if (f === 'adr') return '€' + Math.round(v);
    if (f === 'is_repeated_guest') return v ? 'yes' : 'no';
    if (f === 'market_segment') return SEG_LABEL[v] || v;
    if (f === 'meal') return MEAL_LABEL[v] || v;
    if (f === 'total_nights') return v + (v === 1 ? ' night' : ' nights');
    return String(v);
  };

  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const plusDays = n => { const d = today(); d.setDate(d.getDate() + n); return iso(d); };

  const BASE = { hotel: 'City Hotel', market_segment: 'Online TA', distribution_channel: 'TA/TO', customer_type: 'Transient',
    meal: 'BB', reserved_room_type: 'A', lead_time: 210, stays_in_weekend_nights: 2, stays_in_week_nights: 3,
    adults: 2, children: 0, babies: 0, total_of_special_requests: 0, previous_cancellations: 0,
    previous_bookings_not_canceled: 0, days_in_waiting_list: 0, adr: 120, is_repeated_guest: false };
  const PRESETS = [
    { name: 'The ghost booking', b: {} },
    { name: 'The sure thing', b: { lead_time: 6, total_of_special_requests: 2 } },
    { name: 'Family holiday', b: { hotel: 'Resort Hotel', market_segment: 'Direct', distribution_channel: 'Direct', lead_time: 120,
      stays_in_week_nights: 5, children: 2, total_of_special_requests: 1, adr: 180, meal: 'HB' } },
    { name: 'Corporate trip', b: { market_segment: 'Corporate', distribution_channel: 'Corporate', lead_time: 14,
      stays_in_weekend_nights: 0, stays_in_week_nights: 2, adults: 1, adr: 95, is_repeated_guest: true,
      previous_bookings_not_canceled: 3 } },
    { name: 'Serial canceller', b: { lead_time: 90, previous_cancellations: 2, customer_type: 'Transient-Party' } },
  ];

  let engine = null, sim = null, info = null, shown = 0, distTouched = false, booted = false, baseProb = 0;

  /* ---------- gauge ---------- */
  const R = 122, C = 2 * Math.PI * R;
  const arc = $('#engArc');
  arc.style.strokeDasharray = C; arc.style.strokeDashoffset = C;
  const ticks = $('#engTicks');
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * 2 * Math.PI - Math.PI / 2, major = i % 6 === 0, r1 = major ? 140 : 143, r2 = 150;
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.setAttribute('x1', 160 + r1 * Math.cos(a)); l.setAttribute('y1', 160 + r1 * Math.sin(a));
    l.setAttribute('x2', 160 + r2 * Math.cos(a)); l.setAttribute('y2', 160 + r2 * Math.sin(a));
    if (major) l.setAttribute('class', 'major');
    ticks.appendChild(l);
  }
  let tween = null, settle = null, drawn = 0;
  function paint(v) { drawn = v; arc.style.strokeDashoffset = C * (1 - v); $('#engPct').textContent = (v * 100).toFixed(1); }
  function setGauge(p) {
    const from = drawn, t0 = performance.now(), dur = reduce ? 0 : 650;
    cancelAnimationFrame(tween); clearTimeout(settle);
    const step = t => {
      const k = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3);
      paint(from + (p - from) * e);
      if (k < 1) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
    settle = setTimeout(() => { cancelAnimationFrame(tween); paint(p); }, dur + 60); // lands even if frames are throttled
    shown = p;
    const g = $('#engGauge');
    g.classList.remove('scan'); void g.offsetWidth; g.classList.add('scan');
  }

  /* ---------- form ---------- */
  const el = name => form.elements[name];
  function fillSelect(sel, values, label) {
    sel.innerHTML = '';
    values.forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = label ? (label[v] || v) : v; sel.appendChild(o); });
  }
  function rangeFill(r) { r.style.setProperty('--fill', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); }

  function setBooking(b) {
    const all = Object.assign({}, BASE, b);
    $('.seg2 .on') && $('.seg2 .on').classList.remove('on');
    sec.querySelector(`.seg2 [data-hotel="${all.hotel}"]`).classList.add('on');
    for (const [k, v] of Object.entries(all)) {
      const f = el(k);
      if (!f) continue;
      if (f.type === 'checkbox') f.checked = !!v; else f.value = v;
    }
    el('arrival_date').value = plusDays(+all.lead_time);
    distTouched = false;
    syncOutputs();
  }
  function readBooking() {
    const b = { hotel: sec.querySelector('.seg2 .on').dataset.hotel };
    ['market_segment', 'distribution_channel', 'customer_type', 'meal', 'reserved_room_type', 'arrival_date'].forEach(k => { b[k] = el(k).value; });
    ['lead_time', 'stays_in_weekend_nights', 'stays_in_week_nights', 'adults', 'children', 'babies', 'total_of_special_requests',
      'previous_cancellations', 'previous_bookings_not_canceled', 'days_in_waiting_list', 'adr'].forEach(k => {
      const f = el(k), v = Math.round(+f.value || 0);
      b[k] = Math.max(+f.min || 0, Math.min(+f.max || v, v));
    });
    if (b.adults + b.children + b.babies === 0) b.adults = 1;
    b.is_repeated_guest = el('is_repeated_guest').checked;
    return b;
  }
  function syncOutputs() {
    form.elements.o_lead.value = el('lead_time').value + (el('lead_time').value === '1' ? ' day' : ' days');
    form.elements.o_adr.value = '€' + el('adr').value;
    sec.querySelectorAll('input[type=range]').forEach(rangeFill);
  }

  /* ---------- scoring ---------- */
  let liveTimer = null;
  function run() {
    if (!engine) return;
    const r = engine.score(engine.featuresFromBooking(readBooking()));
    setGauge(r.probability);
    const core = $('#engCore');
    core.dataset.band = r.band;
    $('#engBand').textContent = r.band.toUpperCase() + ' RISK';
    $('#engTele').innerHTML = `computed in <b>${r.ms < 1 ? r.ms.toFixed(2) : r.ms.toFixed(1)} ms</b> · ` +
      `${r.decisions.toLocaleString('en-US')} decisions across ${r.trees} trees`;
    $('#engAction').innerHTML = {
      high: '<b>Flag it.</b> Offer the committed-price or refundable-hold option (recommendation 1) and start the commitment journey (recommendation 2).',
      medium: '<b>Watch it.</b> Start the commitment journey: reminders and prompts to add a preference.',
      low: '<b>Leave it alone.</b> This booking looks committed. No intervention needed.' }[r.band];
    renderWhy(r.contributions);
    $('#engBase').textContent = pct(baseProb, 1);
    $('#engThis').textContent = pct(r.probability, 1);
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { $('#engLive').textContent = `Cancellation risk ${pct(r.probability, 1)}, ${r.band}.`; }, 600);
  }
  function renderWhy(contribs) {
    const top = contribs.slice(0, 8);
    const scale = Math.max(0.6, ...top.map(c => Math.abs(c.contribution)));
    const box = $('#engWhy');
    if (box.children.length !== top.length) {
      box.innerHTML = '';
      top.forEach(() => {
        const row = document.createElement('div'); row.className = 'why-row';
        row.innerHTML = '<div class="wl"><span></span><span></span></div><div class="why-track"><div class="why-fill"></div></div>';
        box.appendChild(row);
      });
    }
    top.forEach((c, i) => {
      const row = box.children[i], up = c.contribution > 0, w = Math.abs(c.contribution) / scale * 50;
      row.querySelector('.wl span:first-child').textContent = `${LABEL[c.feature] || c.feature}: ${showValue(c.feature, c.value)}`;
      row.querySelector('.wl span:last-child').textContent = (up ? '+' : '−') + Math.abs(c.contribution).toFixed(2);
      const fill = row.querySelector('.why-fill');
      fill.className = 'why-fill ' + (up ? 'up' : 'down');
      fill.style.left = up ? '50%' : (50 - w) + '%';
      fill.style.width = w + '%';
      row.title = `${LABEL[c.feature] || c.feature} ${up ? 'raises' : 'lowers'} this booking's risk score by ${Math.abs(c.contribution).toFixed(3)} (log-odds)`;
    });
  }

  /* ---------- simulator ---------- */
  const simEls = { flag: $('#simFlag'), det: $('#simDet'), ab: $('#simAb'), seg: $('#simSeg'), reg: $('#simReg') };
  function simKey() { return `${simEls.seg.value}|${simEls.reg.checked ? 'regular' : 'all'}`; }
  function fillSimSegments() {
    const reg = simEls.reg.checked ? 'regular' : 'all', prev = simEls.seg.value;
    const segs = Object.keys(sim).filter(k => k.endsWith('|' + reg)).map(k => k.split('|')[0])
      .sort((a, b) => (a === 'All channels' ? -1 : b === 'All channels' ? 1 : SEG_ORDER.indexOf(a) - SEG_ORDER.indexOf(b)));
    fillSelect(simEls.seg, segs, Object.assign({ 'All channels': 'All channels' }, SEG_LABEL));
    simEls.seg.value = segs.includes(prev) ? prev : 'All channels';
  }
  function runSim() {
    if (!sim) return;
    const t = sim[simKey()];
    const flag = +simEls.flag.value, det = simEls.det.value / 100, ab = simEls.ab.value / 100;
    $('#oFlag').value = flag + '% of bookings';
    $('#oDet').value = simEls.det.value + '%';
    $('#oAb').value = simEls.ab.value + '%';
    const [flagged, fc, cv, kv, thr] = t.rows[flag - 1];
    $('#kCaught').textContent = pct(fc / t.cancellations);
    $('#kPrec').textContent = pct(fc / flagged);
    $('#kAvoid').textContent = Math.round(det * fc).toLocaleString('en-US');
    $('#kNet').textContent = eur(det * cv - ab * kv);
    $('#simScope').textContent = `· replayed on ${t.n.toLocaleString('en-US')} real 2017 bookings`;
    $('#simNote').textContent = `Flagging the top ${flag}% means acting on ${flagged.toLocaleString('en-US')} bookings with a risk score of ${pct(thr)} or more. ` +
      `"Caught" and "cancel" are measured on bookings the model never trained on. "Avoided" and "value" depend on the two assumptions: ` +
      `a deposit offer deters ${simEls.det.value}% of flagged cancellations and scares off ${simEls.ab.value}% of flagged good bookings.`;
    sec.querySelectorAll('.sim-ctl input[type=range]').forEach(rangeFill);
    drawChart(t, flag);
  }
  function drawChart(t, flag) {
    const W = 360, H = 236, L = 40, B = 40, T = 22, Rr = 12, w = W - L - Rr, h = H - T - B;
    const x = p => L + p / 100 * w, y = v => T + (1 - v) * h;
    const pts = t.rows.map((r, i) => [x(i + 1), y(r[1] / t.cancellations)]);
    const line = 'M' + x(0) + ',' + y(0) + ' L' + pts.map(p => p.join(',')).join(' L');
    const cur = pts[flag - 1];
    let g = '<defs><linearGradient id="simFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(79,227,255,.35)"/>' +
      '<stop offset="1" stop-color="rgba(79,227,255,0)"/></linearGradient></defs>';
    [0, .25, .5, .75, 1].forEach(v => { g += `<line class="grid" x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${v * 100}%</text>`; });
    [0, 25, 50, 75, 100].forEach(p => { g += `<text x="${x(p)}" y="${y(0) + 16}" text-anchor="middle">${p}%</text>`; });
    g += `<line class="ax" x1="${L}" x2="${W - Rr}" y1="${y(0)}" y2="${y(0)}"/>`;
    g += `<path class="rand" d="M${x(0)},${y(0)} L${x(100)},${y(1)}"/>`;
    g += `<path class="area" d="${line} L${x(100)},${y(0)} Z"/><path class="curve" d="${line}"/>`;
    g += `<line class="guide" x1="${cur[0]}" x2="${cur[0]}" y1="${y(0)}" y2="${cur[1]}"/><circle class="pt" cx="${cur[0]}" cy="${cur[1]}" r="5"/>`;
    g += `<text x="${x(60)}" y="${y(0.5) + 26}" transform="rotate(-27 ${x(60)} ${y(0.5) + 26})">random flagging</text>`;
    g += `<text class="ttl" x="${L - 30}" y="${T - 10}">↑ share of cancellations caught</text><text class="ttl" x="${W - Rr}" y="${H - 2}" text-anchor="end">share of bookings flagged, riskiest first →</text>`;
    $('#simChart').innerHTML = g;
  }

  /* ---------- boot ---------- */
  async function boot() {
    if (booted) return; booted = true;
    const boot = $('#engBoot'), log = $('#engBootLog');
    const say = async (html, wait) => { log.innerHTML += html + '\n'; if (!reduce) await new Promise(r => setTimeout(r, wait)); };
    if (!reduce) boot.classList.add('on');
    try {
      await say('&gt; initialising cancellation risk engine', 220);
      const t0 = performance.now();
      const [mTxt, sTxt, iTxt] = await Promise.all(['model', 'simulator', 'insights'].map(n =>
        fetch('data/model/' + n + '.json').then(r => { if (!r.ok) throw new Error(n + ': ' + r.status); return r.text(); })));
      const model = JSON.parse(mTxt); sim = JSON.parse(sTxt); info = JSON.parse(iTxt);
      engine = window.RiskEngine.createEngine(model);
      // SHAP bars explain the move from the model's starting point (its expected score) to this booking
      baseProb = 1 / (1 + Math.exp(-(model.calibration.coef * engine.bias + model.calibration.intercept)));
      await say(`&gt; model.json loaded · ${(mTxt.length / 1024).toFixed(0)} KB in ${(performance.now() - t0).toFixed(0)} ms`, 240);
      await say(`&gt; ${model.trees.length} gradient-boosted trees · ${info.nodes.toLocaleString('en-US')} decision nodes`, 240);
      await say(`&gt; ${model.features.length} booking-time features · ${Object.keys(info.excluded).length} fields blocked as leakage`, 240);
      await say('&gt; calibration: Platt, fitted on out-of-time 2016 scores', 220);
      const self = engine.score(engine.featuresFromBooking(Object.assign({}, BASE, { arrival_date: plusDays(BASE.lead_time) })), { explain: false });
      await say(`&gt; self-test: reference booking scored ${pct(self.probability, 1)} in ${self.ms.toFixed(2)} ms ... <b>[ OK ]</b>`, 260);
      await say('&gt; <b>ENGINE ONLINE</b>', 420);
      init();
      status.className = 'eng-status online';
      status.querySelector('span').textContent = `ENGINE ONLINE · ${info.nodes.toLocaleString('en-US')} NODES LOADED`;
    } catch (e) {
      console.error(e);
      status.className = 'eng-status offline';
      status.querySelector('span').textContent = location.protocol === 'file:' ? 'OPEN VIA A WEB SERVER TO RUN' : 'MODEL FAILED TO LOAD';
      await say('&gt; could not load the model files: ' + e.message, 1200);
    }
    boot.classList.add('off');
    setTimeout(() => boot.classList.remove('on', 'off'), 650);
  }

  function init() {
    $('#engVersion').textContent = `CANCELLATION RISK ENGINE v${engine.version} · TRAINED ${engine.trainedAt.slice(0, 10)}`;
    const cats = engine.categories;
    fillSelect(el('market_segment'), SEG_ORDER.filter(s => cats.market_segment.includes(s)), SEG_LABEL);
    fillSelect(el('customer_type'), cats.customer_type);
    fillSelect(el('distribution_channel'), cats.distribution_channel);
    fillSelect(el('meal'), cats.meal, MEAL_LABEL);
    fillSelect(el('reserved_room_type'), cats.reserved_room_type);
    const pbox = $('#engPresets');
    PRESETS.forEach(p => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = p.name;
      b.addEventListener('click', () => { setBooking(p.b); run(); });
      pbox.appendChild(b);
    });
    sec.querySelectorAll('.seg2 button').forEach(b => b.addEventListener('click', () => {
      sec.querySelectorAll('.seg2 button').forEach(x => x.classList.toggle('on', x === b)); run();
    }));
    form.addEventListener('input', e => {
      const n = e.target.name;
      if (n === 'lead_time') el('arrival_date').value = plusDays(+e.target.value);
      if (n === 'arrival_date' && e.target.value) {
        const days = Math.round((new Date(e.target.value + 'T00:00:00') - today()) / 864e5);
        el('lead_time').value = Math.max(0, Math.min(500, days));
      }
      if (n === 'distribution_channel') distTouched = true;
      if (n === 'market_segment' && !distTouched) el('distribution_channel').value = DIST_FOR[e.target.value] || 'TA/TO';
      syncOutputs(); run();
    });
    el('arrival_date').min = iso(today());
    el('arrival_date').max = plusDays(500);

    const m = info.metrics;
    $('#tAuc').textContent = m.test.roc_auc.toFixed(3);
    $('#tTransfer').textContent = info.second.transfer_main_model_on_second.roc_auc.toFixed(2);
    $('#tAcc').textContent = pct(m.test.accuracy, 1);
    $('#tBase').textContent = pct(m.baseline_always_not_cancelled_accuracy, 1);

    fillSimSegments();
    [simEls.flag, simEls.det, simEls.ab, simEls.seg].forEach(x => x.addEventListener('input', runSim));
    simEls.reg.addEventListener('change', () => { fillSimSegments(); runSim(); });

    setBooking({});
    run();
    runSim();
  }

  // Own scroll animation: the browser's smooth scroll gets pulled back by the page's scroll snapping.
  let glideRaf = null, glideEnd = null;
  function glide(to) {
    const html = document.documentElement, from = scrollY, dur = reduce ? 0 : 520, t0 = performance.now();
    const prevSnap = html.style.scrollSnapType;
    html.style.scrollSnapType = 'none';
    cancelAnimationFrame(glideRaf); clearTimeout(glideEnd);
    const jump = y => scrollTo({ top: y, behavior: 'instant' });   // the site's CSS sets smooth scrolling globally
    const done = () => { cancelAnimationFrame(glideRaf); jump(to); html.style.scrollSnapType = prevSnap; };
    const step = t => {
      const k = dur ? Math.min(1, (t - t0) / dur) : 1, e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      jump(from + (to - from) * e);
      if (k < 1) glideRaf = requestAnimationFrame(step); else done();
    };
    glideRaf = requestAnimationFrame(step);
    glideEnd = setTimeout(done, dur + 80);
  }

  // This section is taller than one screen: let the presenter's arrow keys scroll through it
  // before the site's slide-to-slide navigation takes over.
  addEventListener('keydown', e => {
    if ((e.target.closest && e.target.closest('input,textarea,select')) || e.metaKey || e.ctrlKey || e.altKey) return;
    const r = sec.getBoundingClientRect();
    if (r.top > innerHeight * 0.45 || r.bottom < innerHeight * 0.55) return;   // section not on screen
    const down = ['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key);
    const up = ['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key);
    // two resting points: the section's top (model) and its bottom (simulator)
    if (down && r.bottom > innerHeight + 4) {
      e.preventDefault(); e.stopImmediatePropagation(); glide(scrollY + r.bottom - innerHeight);
    } else if (up && r.top < -4) {
      e.preventDefault(); e.stopImmediatePropagation(); glide(scrollY + r.top);
    }
  }, true);

  // The site reveals a slide once 30% of it is visible; on phones this section is too tall for that,
  // so reveal and boot it as soon as a fifth of the screen shows it.
  new IntersectionObserver((en, obs) => {
    if (en.some(e => e.isIntersecting)) { obs.disconnect(); sec.classList.add('in'); boot(); }
  }, { threshold: 0, rootMargin: '0px 0px -20% 0px' }).observe(sec);
})();
