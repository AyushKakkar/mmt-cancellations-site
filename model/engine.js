/* Cancellation risk engine: evaluates the exported LightGBM model in the browser.
   Same trees, same calibration, and exact TreeSHAP explanations as the Python model.
   Works in the browser (window.RiskEngine) and in Node (module.exports) for testing. */
(function (root) {
  'use strict';

  const MISSING_NONE = 0, MISSING_NAN = 1, MISSING_ZERO = 2;
  const isMissing = v => v === null || v === undefined || Number.isNaN(v);

  function goesLeft(tree, n, x) {
    const t = tree.t[n];
    let v = x[tree.f[n]];
    if (Array.isArray(t)) {                       // categorical split
      if (isMissing(v) || v < 0) return false;
      return t.indexOf(v) !== -1;
    }
    const m = tree.m[n];
    if (m === MISSING_NAN && isMissing(v)) return tree.dl[n] === 1;
    if (m === MISSING_ZERO && (isMissing(v) || Math.abs(v) <= 1e-35)) return tree.dl[n] === 1;
    if (isMissing(v)) v = 0;
    return v <= t;
  }

  function leafOf(tree, x, trace) {
    let n = 0;
    while (tree.f[n] !== -1) {
      if (trace) trace.decisions++;
      n = goesLeft(tree, n, x) ? tree.l[n] : tree.r[n];
    }
    return n;
  }

  /* ---------- exact TreeSHAP (Lundberg et al., Algorithm 2) ---------- */
  function extend(path, pz, po, pi) {
    const l = path.length;
    const m = path.map(e => ({ d: e.d, z: e.z, o: e.o, w: e.w }));
    m.push({ d: pi, z: pz, o: po, w: l === 0 ? 1 : 0 });
    for (let i = l - 1; i >= 0; i--) {
      m[i + 1].w += po * m[i].w * (i + 1) / (l + 1);
      m[i].w = pz * m[i].w * (l - i) / (l + 1);
    }
    return m;
  }
  function unwind(path, i) {
    const l = path.length - 1;
    const m = path.map(e => ({ d: e.d, z: e.z, o: e.o, w: e.w }));
    let n = m[l].w;
    const o = m[i].o, z = m[i].z;
    for (let j = l - 1; j >= 0; j--) {
      if (o !== 0) {
        const t = m[j].w;
        m[j].w = n * (l + 1) / ((j + 1) * o);
        n = t - m[j].w * z * (l - j) / (l + 1);
      } else {
        m[j].w = m[j].w * (l + 1) / (z * (l - j));
      }
    }
    for (let j = i; j < l; j++) { m[j].d = m[j + 1].d; m[j].z = m[j + 1].z; m[j].o = m[j + 1].o; }
    m.pop();
    return m;
  }
  function unwoundSum(path, i) {
    const l = path.length - 1;
    const o = path[i].o, z = path[i].z;
    let total = 0, n = path[l].w;
    for (let j = l - 1; j >= 0; j--) {
      if (o !== 0) {
        const t = n * (l + 1) / ((j + 1) * o);
        total += t;
        n = path[j].w - t * z * (l - j) / (l + 1);
      } else {
        total += (path[j].w / z) / ((l - j) / (l + 1));
      }
    }
    return total;
  }
  function shapTree(tree, x, phi) {
    (function recurse(j, path, pz, po, pi) {
      path = extend(path, pz, po, pi);
      if (tree.f[j] === -1) {
        for (let i = 1; i < path.length; i++) {
          phi[path[i].d] += unwoundSum(path, i) * (path[i].o - path[i].z) * tree.v[j];
        }
        return;
      }
      const left = goesLeft(tree, j, x);
      const hot = left ? tree.l[j] : tree.r[j];
      const cold = left ? tree.r[j] : tree.l[j];
      const d = tree.f[j];
      let iz = 1, io = 1;
      const k = path.findIndex((e, idx) => idx > 0 && e.d === d);
      if (k !== -1) { iz = path[k].z; io = path[k].o; path = unwind(path, k); }
      const rj = tree.c[j];
      recurse(hot, path, iz * tree.c[hot] / rj, io, d);
      recurse(cold, path, iz * tree.c[cold] / rj, 0, d);
    })(0, [], 1, 1, -1);
  }
  function expectedValue(tree) {
    let s = 0, n = 0;
    tree.f.forEach((f, i) => { if (f === -1) { s += tree.v[i] * tree.c[i]; n += tree.c[i]; } });
    return s / n;
  }

  /* ---------- the engine ---------- */
  function createEngine(model) {
    const F = model.features;
    const index = Object.fromEntries(F.map((f, i) => [f, i]));
    const bias = model.trees.reduce((s, t) => s + expectedValue(t), 0);
    const sigmoid = z => 1 / (1 + Math.exp(-z));
    const logit = p => { p = Math.min(1 - 1e-6, Math.max(1e-6, p)); return Math.log(p / (1 - p)); };

    // Feature row from model-ready values (categoricals as their text label).
    function vector(feats) {
      return F.map(f => {
        const v = feats[f];
        if (model.categories[f]) {
          const c = model.categories[f].indexOf(String(v));
          return c === -1 ? NaN : c;
        }
        return v === null || v === undefined || v === '' ? NaN : Number(v);
      });
    }

    // Booking form -> model features (mirrors mmt_risk/data.py add_date_parts).
    function featuresFromBooking(b) {
      const d = new Date(b.arrival_date + 'T00:00:00Z');
      const dow = (d.getUTCDay() + 6) % 7;                        // Monday = 0
      const tmp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      tmp.setUTCDate(tmp.getUTCDate() + 3 - dow);                 // ISO week
      const firstThu = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 4));
      const week = 1 + Math.round(((tmp - firstThu) / 864e5 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
      const we = +b.stays_in_weekend_nights || 0, wk = +b.stays_in_week_nights || 0;
      return {
        hotel: b.hotel, meal: b.meal, market_segment: b.market_segment,
        distribution_channel: b.distribution_channel, reserved_room_type: b.reserved_room_type,
        customer_type: b.customer_type,
        lead_time: +b.lead_time, arrival_month: d.getUTCMonth() + 1, arrival_week: week, arrival_dow: dow,
        stays_in_weekend_nights: we, stays_in_week_nights: wk, total_nights: we + wk,
        adults: +b.adults, children: +b.children, babies: +b.babies,
        is_repeated_guest: b.is_repeated_guest ? 1 : 0,
        previous_cancellations: +b.previous_cancellations,
        previous_bookings_not_canceled: +b.previous_bookings_not_canceled,
        days_in_waiting_list: +b.days_in_waiting_list, adr: +b.adr,
        total_of_special_requests: +b.total_of_special_requests,
      };
    }

    function band(p) {
      const b = model.risk_bands;
      return p >= b.high[0] ? 'high' : p >= b.medium[0] ? 'medium' : 'low';
    }

    function score(feats, opts) {
      const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
      const x = vector(feats);
      const trace = { decisions: 0 };
      let raw = 0;
      model.trees.forEach(t => { raw += t.v[leafOf(t, x, trace)]; });
      const rawProb = sigmoid(raw);
      const prob = sigmoid(model.calibration.coef * logit(rawProb) + model.calibration.intercept);
      let contributions = null;
      if (!opts || opts.explain !== false) {
        const phi = new Array(F.length).fill(0);
        model.trees.forEach(t => shapTree(t, x, phi));
        contributions = F.map((f, i) => ({ feature: f, value: feats[f], contribution: phi[i] }))
          .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
      }
      const ms = (typeof performance !== 'undefined' ? performance : Date).now() - t0;
      return { probability: prob, rawProbability: rawProb, rawScore: raw, bias, band: band(prob),
               contributions, decisions: trace.decisions, trees: model.trees.length, ms };
    }

    return { score, featuresFromBooking, vector, bias, features: F, categories: model.categories,
             version: model.version, trainedAt: model.trained_at };
  }

  const api = { createEngine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RiskEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
