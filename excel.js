/* Excel workbook viewer: sheet tabs, search, sort, virtual scrolling, live summary. */
(() => {
  const $ = s => document.querySelector(s);
  const SHEETS = [
    { name: 'City_Hotel', rows: 79161 },
    { name: 'Resort_Hotel', rows: 40047 },
    { name: 'Country_Lookup', rows: 177 },
    { name: 'Cleaning_Log', rows: 24 },
    { name: 'Data_Dictionary', rows: 28 }
  ];
  const ROW_H = 28, OVERSCAN = 12;
  const grid = $('#xlGrid'), head = $('#xlHead'), body = $('#xlBody');
  const tabs = $('#xlTabs'), stats = $('#xlStats'), q = $('#xlQ'), colSel = $('#xlCol'), csvLink = $('#xlCsv');
  if (!grid) return;

  const cache = {};          // name -> {header, rows, numeric[], text[] (lazy)}
  let dict = {};             // field -> meaning (from Data_Dictionary)
  let cur = null;            // current sheet data
  let curName = '';
  let view = [];             // indexes of rows shown, in display order
  let sortCol = -1, sortDir = 1;

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    const out = []; let row = [], field = '', i = 0, inQ = false;
    const n = text.length;
    while (i < n) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } inQ = false; i++; continue; }
        field += ch; i++; continue;
      }
      if (ch === '"') { inQ = true; i++; continue; }
      if (ch === ',') { row.push(field); field = ''; i++; continue; }
      if (ch === '\n' || ch === '\r') {
        row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') out.push(row);
        row = [];
        if (ch === '\r' && text[i + 1] === '\n') i++;
        i++; continue;
      }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); out.push(row); }
    return out;
  }

  async function load(name) {
    if (cache[name]) return cache[name];
    const res = await fetch('data/' + name + '.csv');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const all = parseCSV(await res.text());
    const header = all.shift();
    const numeric = header.map((_, c) => {
      let seen = 0;
      for (let r = 0; r < all.length && seen < 300; r++) {
        const v = all[r][c];
        if (v === '' || v === undefined) continue;
        if (!/^-?\d+(\.\d+)?$/.test(v)) return false;
        seen++;
      }
      return seen > 0;
    });
    return (cache[name] = { header, rows: all, numeric, text: null });
  }

  /* ---------- helpers ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => n.toLocaleString('en-US');
  function highlight(val, needle) {
    if (!needle) return esc(val);
    const low = val.toLowerCase(), out = [];
    let i = 0, j;
    while ((j = low.indexOf(needle, i)) !== -1) {
      out.push(esc(val.slice(i, j)), '<mark>', esc(val.slice(j, j + needle.length)), '</mark>');
      i = j + needle.length;
    }
    out.push(esc(val.slice(i)));
    return out.join('');
  }

  /* ---------- filtering, sorting, summary ---------- */
  function compute() {
    const needle = q.value.trim().toLowerCase();
    const col = +colSel.value;
    const rows = cur.rows;
    let idx = [];
    if (!needle) idx = rows.map((_, i) => i);
    else if (col >= 0) { for (let i = 0; i < rows.length; i++) if ((rows[i][col] || '').toLowerCase().includes(needle)) idx.push(i); }
    else {
      if (!cur.text) cur.text = rows.map(r => r.join('\u0001').toLowerCase());
      for (let i = 0; i < rows.length; i++) if (cur.text[i].includes(needle)) idx.push(i);
    }
    if (sortCol >= 0) {
      const c = sortCol, num = cur.numeric[c];
      idx.sort((a, b) => {
        const x = rows[a][c], y = rows[b][c];
        const d = num ? (parseFloat(x || 0) - parseFloat(y || 0)) : String(x).localeCompare(String(y));
        return d * sortDir || a - b;
      });
    }
    view = idx;
    summarise(needle);
    grid.scrollTop = 0;
    render();
  }

  function summarise(needle) {
    const h = cur.header, total = cur.rows.length, shown = view.length;
    const ci = h.indexOf('is_canceled'), li = h.indexOf('lead_time');
    let html = '<span>Rows <b>' + fmt(shown) + '</b>' + (shown !== total ? ' of ' + fmt(total) : '') + '</span>';
    if (ci >= 0 && shown) {
      let c = 0; const leads = [];
      for (const i of view) { const r = cur.rows[i]; if (r[ci] === '1') { c++; if (li >= 0) leads.push(+r[li]); } }
      const rate = c / shown * 100;
      leads.sort((a, b) => a - b);
      const med = leads.length ? (leads.length % 2 ? leads[(leads.length - 1) / 2] : (leads[leads.length / 2 - 1] + leads[leads.length / 2]) / 2) : null;
      html += '<span>Cancelled <b>' + fmt(c) + '</b></span>' +
        '<span class="rate">Cancellation rate <b>' + rate.toFixed(1) + '%</b><span class="bar"><i style="width:' + rate.toFixed(1) + '%"></i></span></span>' +
        (med !== null ? '<span>Median lead time, cancelled <b>' + fmt(med) + ' days</b></span>' : '');
    }
    if (needle) html += '<span>Filter: “' + esc(q.value.trim()) + '”' + (+colSel.value >= 0 ? ' in ' + esc(cur.header[+colSel.value]) : '') + '</span>';
    stats.innerHTML = html;
  }

  /* ---------- rendering ---------- */
  function renderHead() {
    head.innerHTML = '<tr><th class="rn">#</th>' + cur.header.map((h, c) =>
      '<th data-c="' + c + '"' + (dict[h] ? ' title="' + esc(h + ': ' + dict[h]) + '"' : '') + (c === sortCol ? ' class="sorted"' : '') + '>' +
      esc(h) + (c === sortCol ? '<span class="ar">' + (sortDir > 0 ? '▲' : '▼') + '</span>' : '') + '</th>').join('') + '</tr>';
  }
  function render() {
    const cols = cur.header.length + 1;
    if (!view.length) { body.innerHTML = '<tr><td class="msg" colspan="' + cols + '">No rows match this search.</td></tr>'; return; }
    const viewH = grid.clientHeight || 500;
    const start = Math.max(0, Math.floor(grid.scrollTop / ROW_H) - OVERSCAN);
    const end = Math.min(view.length, Math.ceil((grid.scrollTop + viewH) / ROW_H) + OVERSCAN);
    const needle = q.value.trim().toLowerCase(), hc = +colSel.value;
    const ci = cur.header.indexOf('is_canceled');
    const out = [];
    if (start > 0) out.push('<tr style="height:' + start * ROW_H + 'px"><td colspan="' + cols + '" style="padding:0;border:0"></td></tr>');
    for (let k = start; k < end; k++) {
      const i = view[k], r = cur.rows[i];
      out.push('<tr><td class="rn">' + (i + 2) + '</td>');
      for (let c = 0; c < cur.header.length; c++) {
        const v = r[c] === undefined ? '' : r[c];
        const cls = (cur.numeric[c] ? 'num' : '') + (c === ci && v === '1' ? ' c1' : '');
        out.push('<td' + (cls ? ' class="' + cls.trim() + '"' : '') + (v.length > 40 ? ' title="' + esc(v) + '"' : '') + '>' +
          (needle && (hc < 0 || hc === c) ? highlight(v, needle) : esc(v)) + '</td>');
      }
      out.push('</tr>');
    }
    if (end < view.length) out.push('<tr style="height:' + (view.length - end) * ROW_H + 'px"><td colspan="' + cols + '" style="padding:0;border:0"></td></tr>');
    body.innerHTML = out.join('');
  }

  let raf = 0;
  grid.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (cur) render(); }); });
  head.addEventListener('click', e => {
    const th = e.target.closest('th[data-c]'); if (!th || !cur) return;
    const c = +th.dataset.c;
    if (sortCol === c) { if (sortDir > 0) sortDir = -1; else { sortCol = -1; sortDir = 1; } } else { sortCol = c; sortDir = 1; }
    renderHead(); compute();
  });
  let t = 0;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => cur && compute(), 180); });
  colSel.addEventListener('change', () => cur && compute());

  /* ---------- sheets ---------- */
  SHEETS.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.name = s.name;
    b.innerHTML = esc(s.name) + '<small>' + fmt(s.rows) + '</small>';
    b.addEventListener('click', () => open(s.name));
    tabs.appendChild(b);
  });

  async function open(name) {
    curName = name;
    [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.name === name));
    csvLink.href = 'data/' + name + '.csv';
    csvLink.setAttribute('download', name + '.csv');
    sortCol = -1; sortDir = 1;
    if (!cache[name]) {
      head.innerHTML = ''; stats.innerHTML = '<span>Loading ' + esc(name) + '…</span>';
      body.innerHTML = '<tr><td class="msg">Loading ' + esc(name) + ' (' + fmt(SHEETS.find(s => s.name === name).rows) + ' rows)…</td></tr>';
    }
    let data;
    try { data = await load(name); } catch (e) {
      body.innerHTML = '<tr><td class="msg">Could not load this sheet (' + esc(e.message) + '). Use the .xlsx download instead.</td></tr>';
      return;
    }
    if (curName !== name) return; // user switched tabs while loading
    cur = data;
    const keep = colSel.value !== '-1' ? colSel.selectedOptions[0].textContent : '';
    colSel.innerHTML = '<option value="-1">all columns</option>' + cur.header.map((h, c) => '<option value="' + c + '">' + esc(h) + '</option>').join('');
    const k = cur.header.indexOf(keep); colSel.value = k >= 0 ? String(k) : '-1';
    renderHead(); compute();
  }

  // Load the dictionary first (for header tooltips), then the first sheet once the section is near.
  load('Data_Dictionary').then(d => { d.rows.forEach(r => { dict[r[0]] = r[1]; }); if (cur) renderHead(); }).catch(() => {});
  const sec = document.getElementById('xl');
  const io = new IntersectionObserver(es => {
    if (es.some(e => e.isIntersecting)) { io.disconnect(); open('City_Hotel'); }
  }, { rootMargin: '600px 0px' });
  io.observe(sec);
  // fallback: open it anyway shortly after load (in case the observer never fires, e.g. background tab)
  addEventListener('load', () => setTimeout(() => { if (!curName) { io.disconnect(); open('City_Hotel'); } }, 4000));
})();
