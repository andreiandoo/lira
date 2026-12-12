/* Front page: scenes on scroll, sentences from live data, the tour story, the demo and the ticker. */
(function () {
  'use strict';
  const { COUNTIES, create, km } = window.LiraMap;
  const N = COUNTIES.length;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const nf = (n) => Math.round(n).toLocaleString('ro-RO');
  const d1 = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const deLei = (n) => (Number.isInteger(n) && n >= 20 ? `${nf(n)} de lei` : `${d1(n)} lei`);

  /* ---------- data ---------- */
  let DATA = {};
  try { DATA = JSON.parse($('#lira-data').textContent || '{}'); } catch { /* keep defaults */ }
  const D = DATA.D || {};
  const t0 = DATA.t0 || new Date().toISOString().slice(0, 10);
  const idx = Object.fromEntries(COUNTIES.map((c, i) => [c.code, i]));
  const cd = (i) => D[COUNTIES[i].code];
  const row = (i, g) => cd(i)?.g?.[g] || null;
  const nOf = (i, g = 'all') => row(i, g)?.[0] || 0;
  const soldOf = (i, g = 'all') => row(i, g)?.[1] || 0;

  const GEN = [['all', 'toate'], ['rock', 'rock'], ['electronic', 'electronic'], ['pop', 'pop'], ['classical', 'clasică'], ['jazz', 'jazz'], ['hip-hop', 'hip-hop'], ['manele', 'manele'], ['folk', 'folk']];
  const GLABEL = Object.fromEntries(GEN);
  const GCOL = { all: '#3ddc97', rock: '#ff9f43', electronic: '#5acdff', pop: '#ff5aaa', classical: '#c49bff', jazz: '#ffd27a', 'hip-hop': '#ff7a7a', manele: '#ffb86b', folk: '#8fa8ff' };
  const GART = { rock: 'Rockul', electronic: 'Electronicul', pop: 'Popul', classical: 'Clasica', jazz: 'Jazzul', 'hip-hop': 'Hip-hopul', manele: 'Manelele', folk: 'Folkul' };
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const NEON = hex('#3ddc97'), ROCK = hex('#ff9f43'), GOLD = hex('#ffd27a'), ROSE = hex('#ff5f78'), DIM = hex('#5b6b85'), SLATE = hex('#8aa0c0');

  const norm = (xs) => { const m = Math.max(1e-9, ...xs); return xs.map((x) => x / m); };
  const counts = (g) => COUNTIES.map((_, i) => nOf(i, g));
  const vEvents = (g = 'all') => norm(counts(g).map(Math.sqrt));
  const vSold = (g = 'all') => norm(COUNTIES.map((_, i) => Math.sqrt(soldOf(i, g))));
  function priceOf(i, g = 'all') {
    const r = row(i, g) || row(i, 'all');
    if (!r || r[4] === null || r[4] === undefined) return null;
    return (r[3] * r[4] + 20 * 85) / (r[3] + 20); // pulled towards 85 lei when there are few prices
  }
  function vPrice(g = 'all') {
    const ps = COUNTIES.map((_, i) => priceOf(i, g));
    const ok = ps.filter((p) => p !== null);
    const lo = Math.min(...ok), hi = Math.max(...ok);
    return ps.map((p) => (p === null || hi === lo ? 0.05 : 0.1 + (0.9 * (p - lo)) / (hi - lo)));
  }
  const topGenre = (i) => {
    let best = null, bn = 0;
    for (const [g] of GEN.slice(1)) if (nOf(i, g) > bn) { bn = nOf(i, g); best = g; }
    return best;
  };
  const fill = (x) => COUNTIES.map(() => x);
  const cols = (rgb) => COUNTIES.map(() => rgb);

  /* ---------- dates ---------- */
  const WD = ['dum', 'lun', 'mar', 'mie', 'joi', 'vin', 'sâm'];
  const MO = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'noi', 'dec'];
  const toD = (s) => new Date(s + 'T00:00:00Z');
  const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((toD(b) - toD(a)) / 864e5);

  /* ---------- the planner on this page (same rules as the app, assumed settings) ---------- */
  const SET = { lPer100: 9.5, fuel: 7.5, people: 4, rooms: 2, room: 380, diem: 120, commission: 5, vat: 21, stamp: 5, ucmr: 7, showTax: 2, production: 4000, fee: 8000, capacity: 600 };
  const DAYCOEF = [0.85, 0.55, 0.65, 0.78, 0.95, 1.2, 1.35].map((x) => x / 1.275);
  /** What one ticket of price P leaves the organizer, and where the rest goes. */
  function split(P) {
    const base = P / (1 + SET.stamp / 100);
    const stamp = P - base;
    const exVat = base / (1 + SET.vat / 100);
    const vat = base - exVat;
    const com = (P * SET.commission) / 100;
    const ucmr = (exVat * SET.ucmr) / 100;
    const show = (base * SET.showTax) / 100;
    return { net: P - stamp - vat - com - ucmr - show, vat, stamp, ucmr, com, show };
  }
  const road = (a, b) => km(a, b) * 1.35;
  const routeKm = (list) => list.slice(1).reduce((s, c, k) => s + road(list[k], c), 0);
  function bestRoute(home, stops) {
    let route = [home];
    const left = [...stops];
    while (left.length) {
      const last = route[route.length - 1];
      left.sort((a, b) => road(last, a) - road(last, b));
      route.push(left.shift());
    }
    route.push(home);
    let better = true;
    while (better) {
      better = false;
      for (let i = 1; i < route.length - 2; i++)
        for (let j = i + 1; j < route.length - 1; j++) {
          const cand = [...route.slice(0, i), ...route.slice(i, j + 1).reverse(), ...route.slice(j + 1)];
          if (routeKm(cand) < routeKm(route) - 0.5) { route = cand; better = true; }
        }
    }
    return route;
  }

  function plan({ genre = 'rock', n = 4, from = '2027-03-01', to = '2027-03-31', wk = true, exb = true }) {
    const home = idx.B;
    const g = genre;
    const maxS = Math.max(1, ...COUNTIES.map((_, i) => Math.sqrt(soldOf(i, g))));
    const cands = COUNTIES.map((c, i) => ({ i, n: nOf(i, g), s: nOf(i, g) * (0.7 + (0.3 * Math.sqrt(soldOf(i, g))) / maxS) }))
      .filter((x) => x.n > 0 && !(exb && (COUNTIES[x.i].code === 'B' || COUNTIES[x.i].code === 'IF')))
      .sort((a, b) => b.s - a.s)
      .slice(0, n);
    if (!cands.length) return null;
    const naive = [home, ...cands.map((x) => x.i), home];
    const lira = bestRoute(home, cands.map((x) => x.i));
    const days = [];
    for (let d = from; d <= to; d = addDays(d, 1)) if (!wk || [5, 6].includes(toD(d).getUTCDay())) days.push(d);
    let last = addDays(from, -1);
    let avoided = 0, unfit = 0;
    const fillRo = DATA.fillRo || 0.58;
    const stops = [];
    let prev = home;
    for (const c of lira.slice(1, -1)) {
      const leg = road(prev, c);
      const blocked = new Set();
      for (const d of cd(c)?.up?.[g] || []) for (let k = -2; k <= 2; k++) blocked.add(addDays(t0, d + k));
      const minDay = addDays(last, 1 + (leg > 450 ? 1 : 0));
      let day = null;
      for (const d of days) {
        if (d < minDay) continue;
        if (blocked.has(d)) { avoided++; continue; }
        day = d;
        break;
      }
      if (!day) unfit++;
      else last = day;
      const P = Math.round(priceOf(c, g) ?? 85);
      const wd = day ? toD(day).getUTCDay() : 5;
      const f = clamp((cd(c)?.fill ?? fillRo) * DAYCOEF[wd], 0.05, 0.98);
      const tickets = Math.round(SET.capacity * f);
      const sp = split(P);
      const fuel = ((leg * SET.lPer100) / 100) * SET.fuel;
      const cost = { fuel, hotel: SET.rooms * SET.room, diem: SET.people * SET.diem, prod: SET.production, fee: SET.fee };
      stops.push({ c, day, leg, P, f, tickets, sp, cost, n: nOf(c, g), sold: soldOf(c, g) });
      prev = c;
    }
    const back = road(prev, home);
    const lastStop = stops[stops.length - 1];
    lastStop.cost.fuel += ((back * SET.lPer100) / 100) * SET.fuel;
    for (const s of stops) {
      s.costTotal = Object.values(s.cost).reduce((a, b) => a + b, 0);
      s.revenue = s.tickets * s.sp.net;
      s.be = Math.ceil(s.costTotal / s.sp.net);
      s.profit = s.revenue - s.costTotal;
    }
    const kmLira = routeKm(lira), kmNaive = routeKm(naive);
    return {
      genre: g, stops, naive, lira, kmLira, kmNaive, avoided, unfit,
      extraDays: stops.filter((s) => s.leg > 450).length,
      cost: stops.reduce((a, s) => a + s.costTotal, 0),
      profit: stops.reduce((a, s) => a + s.profit, 0),
      taxes: stops.reduce((a, s) => a + s.tickets * (s.P - s.sp.net), 0),
    };
  }

  /* ---------- sentences and cards from the data ---------- */
  function setText() {
    const total = DATA.total;
    const set = (k, v) => $$(`[data-v="${k}"]`).forEach((e) => (e.textContent = v));
    const html = (k, v) => $$(`[data-h="${k}"]`).forEach((e) => (e.innerHTML = v));
    if (total) {
      set('total', nf(total));
      const pct = Math.round((100 * nOf(idx.B)) / total);
      set('bucPct', pct);
      set('restPct', 100 - pct);
    }
    // genres: who leads where
    const big = COUNTIES.map((_, i) => i).filter((i) => nOf(i)).sort((a, b) => nOf(b) - nOf(a));
    if (big.length) {
      const groups = [];
      for (const i of big.slice(0, 6)) {
        const g = topGenre(i);
        if (!g) continue;
        const grp = groups.find((x) => x.g === g);
        grp ? grp.c.push(i) : groups.push({ g, c: [i] });
      }
      const name = (i) => (COUNTIES[i].code === 'B' ? 'București' : COUNTIES[i].county);
      const parts = groups.map((x, k) => {
        const where = x.c.map(name);
        const list = where.length > 1 ? where.slice(0, -1).join(', ') + ' și ' + where.at(-1) : where[0];
        const art = k === 0 ? GART[x.g] : GART[x.g].toLowerCase();
        return `<b>${esc(art)}</b>${k === 0 ? (x.g === 'manele' ? ' conduc' : ' conduce') : ''} în ${esc(list)}`;
      });
      if (parts.length) html('genreSentence', parts.join(', ') + '.');
      const byG = {};
      for (let i = 0; i < N; i++) { const g = topGenre(i); if (g) byG[g] = (byG[g] || 0) + 1; }
      $('#genreLegend').innerHTML = Object.entries(byG).sort((a, b) => b[1] - a[1]).map(([g, n]) => `<span style="--k:${GCOL[g]}">${esc(GLABEL[g])} | ${n} ${n === 1 ? 'județ' : 'județe'}</span>`).join('');
    } else html('genreSentence', '<b>Electronicul</b> conduce în București și Cluj, <b>clasica</b> în Brașov și Timiș, <b>popul</b> la Constanța.');

    const rock = COUNTIES.map((_, i) => i).filter((i) => COUNTIES[i].code !== 'B' && nOf(i, 'rock')).sort((a, b) => nOf(b, 'rock') - nOf(a, 'rock'));
    if (rock.length >= 4) {
      const [a, b, c, d] = rock;
      const s = (i) => COUNTIES[i].seat;
      const first = nOf(a, 'rock') === nOf(b, 'rock')
        ? `la <b>${esc(s(a))} și ${esc(s(b))}</b>, cu câte ${nf(nOf(a, 'rock'))} de concerte`
        : `la <b>${esc(s(a))}</b> (${nf(nOf(a, 'rock'))} concerte) și <b>${esc(s(b))}</b> (${nf(nOf(b, 'rock'))})`;
      html('rockSentence', `După București, rockul se cântă cel mai des ${first}, apoi la ${esc(s(c))} și ${esc(s(d))}.`);
      set('rockX', d1(nOf(idx.B, 'rock') / Math.max(1, nOf(a, 'rock'))) + '×');
      set('rockSecond', 'la ' + s(a));
    } else html('rockSentence', 'După București, rockul se cântă cel mai des la <b>Cluj și Constanța</b>, cu câte 64 de concerte, apoi la Timișoara și Brașov.');

    let pool = COUNTIES.map((_, i) => i).filter((i) => nOf(i) >= 800 && row(i, 'all')?.[4]);
    if (pool.length < 2) pool = COUNTIES.map((_, i) => i).filter((i) => row(i, 'all')?.[4]).sort((a, b) => nOf(b) - nOf(a)).slice(0, 6);
    if (pool.length >= 2) {
      pool.sort((a, b) => row(a, 'all')[4] - row(b, 'all')[4]);
      const lo = pool[0], hi = pool[pool.length - 1];
      const pl = row(lo, 'all')[4], ph = row(hi, 'all')[4];
      const floor = Math.floor(Math.min(nOf(lo), nOf(hi)) / 100) * 100;
      html('priceSentence', `Un bilet costă în medie <b>${deLei(pl)} în ${esc(COUNTIES[lo].seat)}</b> și <b>${deLei(ph)} în ${esc(COUNTIES[hi].seat)}</b>, două piețe cu peste ${nf(floor)} de evenimente fiecare.`);
      set('priceX', d1(ph / pl) + '×');
    } else html('priceSentence', 'Un bilet costă în medie <b>67 de lei în Iași</b> și <b>118,8 lei în Constanța</b>, două piețe cu peste 1.100 de evenimente fiecare.');

    const at = DATA.at ? DATA.at.split('-').reverse().join('.') : '26.11.2026';
    $('#foot').textContent = `Date reale LiRa${DATA.live ? ', din baza TICS, actualizate la fiecare 10 minute' : `, export TICS din ${at}`}. Costurile din exemple folosesc setări presupuse; taxele, cotele din planificatorul LiRa. Bursa de jos e o simulare.`;
  }

  const dayKey = (d) => (d ? `<div class="lk"><b>${+d.slice(8)}</b><span>${WD[toD(d).getUTCDay()]} | ${MO[+d.slice(5, 7) - 1]}</span></div>` : '<div class="lk none"><b>fără dată</b></div>');
  function legs(p) {
    if (!p || !p.stops.length) return '<p class="dnote">Prea puține date pentru acest gen.</p>';
    return p.stops.map((s, k) => {
      const what = p.genre === 'all' ? `${nf(s.n)} evenimente` : `${nf(s.n)} concerte ${esc(GLABEL[p.genre])}`;
      return `<div class="leg" style="animation-delay:${(k * 0.07).toFixed(2)}s">${dayKey(s.day)}<div class="lc">${esc(COUNTIES[s.c].seat)}<small>${what} | ${nf(s.sold)} bilete vândute</small></div><div class="lp">${nf(s.P)}<small>lei, medie</small></div></div>`;
    }).join('');
  }
  function roadCard(p) {
    const saved = Math.max(0, p.kmNaive - p.kmLira);
    const max = Math.max(p.kmNaive, p.kmLira);
    const nodes = [`<span class="cn home"><b>BUC</b></span>`];
    p.stops.forEach((s) => nodes.push(`<span class="cn"><span>${nf(s.leg)} km</span>${s.leg > 450 ? '<em>+1 zi</em>' : ''}<b>${COUNTIES[s.c].tag}</b></span>`));
    nodes.push(`<span class="cn home"><span>${nf(road(p.stops.at(-1).c, idx.B))} km</span><b>BUC</b></span>`);
    return `<div class="cmp"><b>−${nf(saved)} km</b><span>și ${d1(saved / 75)} ore mai puțin la volan</span></div>
      <div class="rbar naive"><small><span>Cum ți-au venit în minte</span><s>${nf(p.kmNaive)} km</s></small><div><i style="width:${(100 * p.kmNaive) / max}%"></i></div></div>
      <div class="rbar lira"><small><span>Traseul LiRa</span><b>${nf(p.kmLira)} km</b></small><div><i style="width:${(100 * p.kmLira) / max}%"></i></div></div>
      <div class="line">${nodes.join('')}</div>`;
  }
  const COSTS = [['fuel', 'Motorină', 'var(--c-fuel)'], ['hotel', 'Cazare', 'var(--c-hotel)'], ['diem', 'Diurne', 'var(--c-diem)'], ['prod', 'Sală și producție', 'var(--c-prod)'], ['fee', 'Onorariu artist', 'var(--c-fee)']];
  function costCard(p) {
    const t = Object.fromEntries(COSTS.map(([k]) => [k, p.stops.reduce((a, s) => a + s.cost[k], 0)]));
    return `<div class="segbar">${COSTS.map(([k, , c]) => `<i style="flex-grow:${t[k]};background:${c}"></i>`).join('')}</div>
      ${COSTS.map(([k, l, c]) => `<div class="crow" style="--k:${c}"><span>${l}</span><b>${nf(t[k])} lei</b></div>`).join('')}
      <div class="ctot"><span>Costuri, ${p.stops.length} concerte</span><b>${nf(p.cost)} lei</b></div>`;
  }
  function beCard(p) {
    const sp = split(100);
    const parts = [['net', 'rămân', 'var(--neon)'], ['vat', 'TVA', 'var(--c-vat)'], ['stamp', 'timbre', 'var(--c-stamp)'], ['ucmr', 'UCMR-ADA', 'var(--c-ucmr)'], ['com', 'comision', 'var(--c-com)'], ['show', 'impozit spectacol', 'var(--c-show)']];
    const rows = p.stops.map((s) => {
      const cap = SET.capacity;
      return `<div class="be"><span class="bc">${esc(COUNTIES[s.c].seat)}<small class="pe">prag ${nf(s.be)} | estimat ${nf(s.tickets)}</small></span><div class="meter"><i style="width:${(100 * s.tickets) / cap}%"></i><u style="left:${Math.min(100, (100 * s.be) / cap)}%"></u></div><span class="pf${s.profit < 0 ? ' neg' : ''}">${s.profit >= 0 ? '+' : '−'}${nf(Math.abs(s.profit))} lei</span></div>`;
    }).join('');
    return `<div class="behead"><small>Din fiecare bilet de 100 de lei</small><b>îți rămân ${d1(sp.net)} lei</b></div>
      <div class="segbar">${parts.map(([k, , c]) => `<i style="flex-grow:${sp[k]};background:${c}"></i>`).join('')}</div>
      <div class="blegend">${parts.map(([k, l, c]) => `<span style="--k:${c}">${l} ${d1(sp[k])}</span>`).join('')}</div>
      ${rows}
      <div class="ctot"><span>Rămân după costuri și taxe<small style="display:block;font-weight:400;color:var(--fg-3);white-space:nowrap">taxe plătite: ${nf(p.taxes)} lei</small></span><b>${p.profit >= 0 ? '+' : '−'}${nf(Math.abs(p.profit))} lei</b></div>`;
  }
  const KNOBS = ['dubă 9,5 l/100 km', 'motorină 7,5 lei', '4 oameni', '2 camere duble', 'diurnă 120 lei', 'sală 600 locuri', 'producție 4.000 lei', 'onorariu 8.000 lei', 'TVA 21%', 'timbru muzical 5%', 'UCMR-ADA 7%', 'impozit pe spectacole 2%', 'comision 5%'];

  const STORY = plan({ genre: 'rock', n: 4, from: '2027-03-01', to: '2027-03-31', wk: true, exb: true });
  function storyCards() {
    if (!STORY) return;
    $('#storyTour').innerHTML = legs(STORY);
    $('#roadCard').innerHTML = roadCard(STORY);
    $('#costCard').innerHTML = costCard(STORY);
    $('#beCard').innerHTML = beCard(STORY);
  }
  $('#knobs').innerHTML = KNOBS.map((k) => `<span>${k}</span>`).join('');

  /* ---------- scenes ---------- */
  const CJ = COUNTIES[idx.CJ];
  const focusOn = (c) => ({ fx: c.x - 500, fy: c.y - window.LiraMap.MH / 2 });
  const big6 = ['B', 'CJ', 'TM', 'IS', 'CT', 'BV'].map((k) => idx[k]);
  const byN = (g = 'all') => COUNTIES.map((_, i) => i).sort((a, b) => nOf(b, g) - nOf(a, g));
  const storyStops = STORY ? STORY.stops.map((s) => s.c) : [];
  const fmtK = (x) => `${d1(x / 1000)}K`;

  const vM = vEvents(), vRock = vEvents('rock'), vPr = vPrice();
  const combo = vRock.map((v, i) => (storyStops.includes(i) ? Math.max(0.55, v) : v * 0.6));
  const comboCol = COUNTIES.map((_, i) => (storyStops.includes(i) ? NEON : SLATE));
  const confCol = comboCol.map((c, i) => (i === idx.CJ ? ROSE : c));
  const low = vM.map((v) => v * 0.22);
  const topCol = COUNTIES.map((_, i) => hex(GCOL[topGenre(i) || 'all']));

  const labelsTop = (k, mobileK = 3) => () => byN().slice(0, map.mobile ? mobileK : k).filter((i) => nOf(i)).map((i) => ({ c: i, text: `${COUNTIES[i].seat.toUpperCase()} ${nf(nOf(i))}` }));
  const demo = { values: vM, cols: cols(NEON), from: null, start: 0, plan: null, prog: 1, t: 0 };

  const SCENES = [
    { cam: { tilt: 0.62, yaw: -0.08, zoom: 1.22, fx: 40, fy: 10 }, v: fill(0.02), c: cols(NEON), a: 1, sweep: 1, labels: () => (map.mobile ? [] : big6.map((i) => ({ c: i, text: COUNTIES[i].seat, big: true }))) },
    { cam: { tilt: 0.98, yaw: -0.3, zoom: 1, fx: 0, fy: 0 }, v: vM, c: cols(NEON), a: 1, labels: labelsTop(5) },
    { cam: { tilt: 1.0, yaw: -0.12, zoom: 1.02, fx: 0, fy: 0 }, v: vM, c: topCol, a: 1,
      labels: () => byN().slice(0, map.mobile ? 3 : 9).filter((i) => topGenre(i)).map((i) => ({ c: i, text: `${GLABEL[topGenre(i)].toUpperCase()} | ${COUNTIES[i].tag}`, color: GCOL[topGenre(i)], skipOverlap: true })) },
    { cam: { tilt: 1.0, yaw: 0.06, zoom: 1.02, fx: 0, fy: 0 }, v: vRock, c: cols(ROCK), a: 1, labels: () => byN('rock').slice(0, map.mobile ? 3 : 5).filter((i) => nOf(i, 'rock')).map((i) => ({ c: i, text: `${COUNTIES[i].seat.toUpperCase()} ${nOf(i, 'rock')} ROCK`, color: '#ff9f43' })) },
    { cam: { tilt: 1.04, yaw: 0.2, zoom: 1, fx: 0, fy: 0 }, v: vPr, c: cols(GOLD), a: 1, labels: () => byN().slice(0, map.mobile ? 3 : 6).filter((i) => priceOf(i)).map((i) => ({ c: i, text: `${nf(row(i, 'all')[4])} LEI`, color: '#ffd27a' })) },
    { cam: { tilt: 0.9, yaw: 0.08, zoom: 1.04, fx: 0, fy: 0 }, v: combo, c: comboCol, a: 1, arcs: true, labels: () => storyStops.map((i) => ({ c: i, text: `${nOf(i, 'rock')} ROCK`, color: '#3ddc97' })) },
    { cam: { tilt: 1.12, yaw: -0.12, zoom: 2.3, ...focusOn(CJ) }, v: combo, c: confCol, a: 1, rings: idx.CJ, labels: () => [{ c: idx.CJ, text: '18 MAR | 2 CONCERTE ROCK', color: '#ff5f78', big: true }] },
    { cam: { tilt: 0.5, yaw: -0.05, zoom: 1, fx: -30, fy: 0 }, v: low, c: cols(DIM), a: 0.8, roads: 1, labels: () => (STORY ? STORY.stops.filter((s) => s.day).map((s) => ({ c: s.c, text: `${+s.day.slice(8)} ${MO[+s.day.slice(5, 7) - 1].toUpperCase()}` })) : []) },
    { cam: { tilt: 0.92, yaw: -0.22, zoom: 0.94, fx: 0, fy: 0 }, v: low, c: cols(DIM), a: 0.6, roads: 0.35, boxes: 1, labels: () => (STORY ? STORY.stops.map((s) => ({ c: s.c, text: `${fmtK(s.costTotal)} COST | ${fmtK(s.revenue)} NET` })) : []) },
    { cam: { tilt: 0.92, yaw: 0.14, zoom: 0.94, fx: 0, fy: 0 }, v: low, c: cols(DIM), a: 0.6, roads: 0.35, boxes: 1, be: 1, labels: () => (STORY ? STORY.stops.map((s) => ({ c: s.c, text: `PRAG ${nf(s.be)} BILETE` })) : []) },
    { cam: { tilt: 0.88, yaw: -0.2, zoom: 1, fx: 0, fy: 0 }, v: vM, c: cols(NEON), a: 1, sweep: 1, orbit: 1, labels: labelsTop(5) },
    { cam: { tilt: 0.96, yaw: 0, zoom: 1, fx: 0, fy: 0 }, v: null, c: null, a: 1, demo: true,
      labels: () => (demo.plan ? demo.plan.stops.map((s) => ({ c: s.c, text: s.day ? `${COUNTIES[s.c].tag} ${+s.day.slice(8)} ${MO[+s.day.slice(5, 7) - 1].toUpperCase()}` : `${COUNTIES[s.c].tag} FĂRĂ DATĂ`, color: s.day ? '#3ddc97' : '#ff5f78' })) : []) },
    { cam: { tilt: 0.62, yaw: 0.1, zoom: 1.18, fx: 0, fy: 0 }, v: fill(0.02), c: cols(NEON), a: 0.5, sweep: 1, orbit: 1, labels: () => [] },
  ];

  /* ---------- scroll position -> fractional scene ---------- */
  const sections = $$('[data-scene]');
  let fdT = 0, fd = 0;
  function target() {
    const mid = scrollY + innerHeight / 2;
    const centers = sections.map((s) => s.offsetTop + s.offsetHeight / 2);
    if (mid <= centers[0]) return 0;
    for (let k = 0; k < centers.length - 1; k++) if (mid < centers[k + 1]) return k + (mid - centers[k]) / (centers[k + 1] - centers[k]);
    return centers.length - 1;
  }

  /* ---------- header, side index, copy fade ---------- */
  const nav = $('#nav'), prog = $('#prog'), index = $('#index'), hint = $('#hint');
  index.innerHTML = sections.filter((s) => s.dataset.name).map((s) => {
    const k = +s.dataset.scene;
    const gap = k === 7 || s.id === 'demo' ? '<div class="gap"></div>' : '';
    return `${gap}<a href="#${s.id}" data-k="${k}"><span>${s.id === 'demo' ? '▶ ' : String(k).padStart(2, '0') + ' '}${esc(s.dataset.name)}</span><i></i></a>`;
  }).join('');
  function onScroll() {
    const H = innerHeight;
    nav.classList.toggle('docked', scrollY > 0.72 * H);
    prog.style.width = (100 * scrollY) / Math.max(1, document.documentElement.scrollHeight - H) + '%';
    fdT = target();
    for (const s of sections) {
      const c = s.querySelector(':scope > .copy');
      if (!c) continue;
      if (s.id === 'scena-0') {
        c.style.opacity = clamp(1 - scrollY / (0.7 * H));
        c.style.transform = `translateY(${-0.15 * scrollY}px)`;
        continue;
      }
      const r = s.getBoundingClientRect();
      const d = (r.top + r.height / 2 - H / 2) / H;
      c.style.opacity = clamp(1 - (Math.abs(d) - 0.32) / 0.28);
      c.style.transform = RM ? '' : `translateY(${d * 60}px)`;
    }
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const t = document.getElementById(a.getAttribute('href').slice(1));
    if (!t) return;
    e.preventDefault();
    t.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: t.classList.contains('scene') ? 'center' : 'start' });
  });

  /* ---------- hero words ---------- */
  const h1 = $('#heroH1');
  let w = 0;
  const wrap = (node) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of n.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const s = document.createElement('span');
          s.className = 'w';
          s.style.animationDelay = (w++ * 0.07).toFixed(2) + 's';
          s.textContent = part;
          frag.append(s);
        }
        n.replaceWith(frag);
      } else wrap(n);
    }
  };
  wrap(h1);

  /* ---------- map loop ---------- */
  const map = create($('#stage'));
  const introT = performance.now();
  let hover = -1, touchUntil = 0;
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(64, now - last);
    last = now;
    fd = RM ? fdT : fd + (fdT - fd) * clamp(dt * 0.005);
    const i = Math.floor(fd), j = Math.min(SCENES.length - 1, i + 1);
    const t = ease(clamp(fd - i));
    const A = SCENES[i], B = SCENES[j];
    const near = SCENES[Math.round(fd)];
    const nearA = clamp(1 - Math.abs(fd - Math.round(fd)) * 2.2);

    // demo values move in a wave from west to east
    if (demo.from) {
      const tt = clamp((now - demo.start) / 1100);
      demo.cur = demo.values.map((v, k) => lerp(demo.from[k], v, ease(clamp(tt * 1.6 - (COUNTIES[k].x / 1000) * 0.6))));
      demo.ccur = demo.cols.map((c, k) => { const e = ease(clamp(tt * 1.6 - (COUNTIES[k].x / 1000) * 0.6)); return c.map((x, n) => Math.round(lerp(demo.cfrom[k][n], x, e))); });
      if (tt >= 1) demo.from = null;
    }
    const vOf = (s) => (s.demo ? demo.cur || demo.values : s.v);
    const cOf = (s) => (s.demo ? demo.ccur || demo.cols : s.c);
    const va = vOf(A), vb = vOf(B), ca = cOf(A), cb = cOf(B);
    const orbit = RM ? 0 : (A.orbit || B.orbit ? Math.sin(now * 0.00012) * 0.08 : 0) + Math.sin(now * 0.00007) * 0.02;
    const cam = {};
    for (const k of ['tilt', 'yaw', 'zoom', 'fx', 'fy']) cam[k] = lerp(A.cam[k], B.cam[k], t);
    cam.yaw += orbit;

    const f = {
      t: now, still: RM, cam,
      v: va.map((x, k) => lerp(x, vb[k], t)),
      rgb: ca.map((x, k) => [0, 1, 2].map((n) => Math.round(lerp(x[n], cb[k][n], t)))),
      alpha: lerp(A.a, B.a, t),
      sweep: RM ? 0 : lerp(A.sweep || 0, B.sweep || 0, t),
      reveal: RM ? undefined : (now - introT) * 1.4 - 120,
      labelAlpha: nearA * clamp(((now - introT) * 1.4 - 120 - 760) / 300),
      labels: near.labels ? near.labels() : [],
    };
    if (f.reveal > 900) f.reveal = undefined;
    if (STORY) {
      const lira = STORY.lira, naive = STORY.naive;
      if (near.arcs) f.arcs = { stops: lira, prog: RM ? 1 : clamp((fd - 4.5) / 0.6), color: '#3ddc97', alpha: nearA };
      const roadsA = lerp(A.roads || 0, B.roads || 0, t);
      if (roadsA > 0.02) f.roads = { naive, lira, prog: RM ? 1 : clamp((fd - 6.4) / 0.6), alpha: roadsA };
      if (near.boxes) {
        f.boxes = {
          alpha: nearA, be: near.be, scale: (110 * (map.mobile ? 0.6 : 1)) / Math.max(1, ...STORY.stops.map((s) => Math.max(s.costTotal, s.revenue))),
          items: STORY.stops.map((s) => ({ c: s.c, net: s.revenue, cost: s.costTotal, stack: [[s.cost.fuel, '#ff9f43'], [s.cost.hotel, '#8fa8ff'], [s.cost.diem, '#5acdff'], [s.cost.prod, '#a7b2c3'], [s.cost.fee, '#ff5aaa']] })),
        };
      }
    }
    if (near.rings !== undefined) { f.rings = near.rings; f.ringAlpha = nearA; }
    if (near.demo && demo.plan && demo.plan.stops.length) {
      demo.prog = RM ? 1 : clamp((now - demo.t) / 1500);
      f.arcs = { stops: demo.plan.lira, prog: demo.prog, color: '#3ddc97', alpha: nearA };
    }
    map.draw(f);

    // overlays that depend on the scene
    const fh = fd < 0.5 || map.mobile ? '0px' : 'min(90px, 10vh)';
    document.documentElement.style.setProperty('--fh', fh);
    index.classList.toggle('on', fd > 0.55 && fd < 11.6);
    const on = Math.round(fd);
    for (const a of $$('a', index)) a.classList.toggle('on', +a.dataset.k === on);
    hint.hidden = map.mobile || !(fd > 0.6 && fd < 11.5) || hover >= 0 || (fd >= 6.5 && fd <= 9.5);
    if (hover >= 0 && (fd >= 6.5 && fd <= 9.5)) hideTip();
    if (touchUntil && now > touchUntil) { touchUntil = 0; hideTip(); }
    requestAnimationFrame(frame);
  }

  /* ---------- county card ---------- */
  const tip = $('#tip');
  const stage = $('#stage');
  function hideTip() { tip.hidden = true; hover = -1; stage.classList.remove('hot'); }
  function showTip(c, x, y) {
    const d = cd(c);
    const cc = COUNTIES[c];
    if (!d) return hideTip();
    hover = c;
    stage.classList.add('hot');
    const gens = GEN.slice(1).map(([g]) => [g, nOf(c, g)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
    const g1 = gens[0];
    const price = row(c, 'all')?.[4];
    const sel = fd > 10.5 && fd < 11.5 && demo.genre && demo.genre !== 'all' ? demo.genre : null;
    tip.innerHTML = `
      <header><div><h4>${esc(cc.seat)}</h4><small>${cc.code === 'B' ? 'Capitala' : 'județul ' + esc(cc.county)}</small></div><div><b>${nf(nOf(c))}</b><em>evenimente</em></div></header>
      <h5>Cele mai vândute</h5>${(d.top || []).map(([l, p]) => `<div class="tr"><span>${esc(l)}</span><span><i style="width:${p}%"></i></span><b>${p}%</b></div>`).join('')}
      ${g1 ? `<h5>Căutat</h5><div class="g1"><i>#1</i>${esc(GLABEL[g1[0]])} <span style="color:var(--fg-3)">${nf(g1[1])} concerte</span></div><div class="rest">${gens.slice(1, 3).map(([g, n]) => `${esc(GLABEL[g])} ${nf(n)}`).join(' | ')}</div>` : ''}
      <div class="kv"><span>Medie preț bilet</span><b>${price ? d1(price) + ' lei' : '–'}</b></div>
      <div class="kv"><span>Bilete vândute măsurate</span><b>${nf(soldOf(c))}</b></div>
      ${sel ? `<div class="kv hl"><span>${esc(GLABEL[sel])}</span><b>${nf(nOf(c, sel))} conc. | ${row(c, sel)?.[4] ? d1(row(c, sel)[4]) + ' lei' : '–'}</b></div>` : ''}`;
    tip.hidden = false;
    const wdt = 330;
    tip.style.left = (x + 18 + wdt > innerWidth - 8 ? x - wdt - 18 : x + 18) + 'px';
    tip.style.top = Math.min(innerHeight - tip.offsetHeight - 50, Math.max(10, y - 40)) + 'px';
  }
  let pend = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pend = e;
    requestAnimationFrame(() => {
      if (!pend) return;
      const ev = pend;
      pend = null;
      const ok = ev.target === stage && !(fd > 6.5 && fd < 9.5);
      if (!ok) { if (hover >= 0) hideTip(); return; }
      const c = map.pick(ev.clientX, ev.clientY);
      c >= 0 ? showTip(c, ev.clientX, ev.clientY) : hover >= 0 && hideTip();
    });
  }, { passive: true });
  stage.addEventListener('click', (e) => {
    if (e.pointerType === 'mouse') return;
    const c = map.pick(e.clientX, e.clientY);
    if (c >= 0) { showTip(c, e.clientX, e.clientY); touchUntil = performance.now() + 3500; }
  });

  /* ---------- demo ---------- */
  const form = $('#panel');
  $('#genres').innerHTML = GEN.map(([g, l]) => `<label style="--k:${GCOL[g]}"><input type="radio" name="genre" value="${g}"${g === 'rock' ? ' checked' : ''}><span>${esc(l)}</span></label>`).join('');
  function readDemo() {
    let from = $('#d-from').value, to = $('#d-to').value;
    const ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    if (!ok(from) || !ok(to)) { from = '2027-03-01'; to = '2027-03-31'; }
    if (from > to) { [from, to] = [to, from]; $('#d-from').value = from; $('#d-to').value = to; }
    if (daysBetween(from, to) > 400) to = addDays(from, 400);
    return {
      genre: form.genre.value, n: +form.n.value, from, to, wk: $('#wk').checked, exb: $('#exb').checked, mode: form.mode.value,
    };
  }
  function applyDemo() {
    const o = readDemo();
    demo.genre = o.genre;
    const p = plan(o);
    demo.plan = p;
    demo.t = performance.now();
    const vals = o.mode === 'sold' ? vSold(o.genre) : o.mode === 'price' ? vPrice(o.genre) : vEvents(o.genre);
    const base = hex(o.mode === 'sold' ? '#3ddc97' : o.mode === 'price' ? '#ffd27a' : GCOL[o.genre]);
    const route = p ? p.stops.map((s) => s.c) : [];
    const colsNew = COUNTIES.map((_, i) => (route.includes(i) ? hex('#f1f5f9') : base));
    demo.from = demo.cur || demo.values;
    demo.cfrom = demo.ccur || demo.cols;
    demo.values = vals;
    demo.cols = colsNew;
    demo.start = performance.now();
    if (!p) {
      $('#demoSum').innerHTML = '';
      $('#demoNote').textContent = '';
      $('#demoTour').innerHTML = legs(null);
      return;
    }
    const dated = p.stops.filter((s) => s.day);
    const be = dated.length ? Math.round(dated.reduce((a, s) => a + s.be, 0) / dated.length) : 0;
    $('#demoSum').innerHTML = `<div><b>${nf(p.kmLira)}</b>km, dus-întors</div><div><b>${nf(be)}</b>bilete prag / seară</div><div class="${p.profit < 0 ? 'neg' : ''}"><b>${p.profit >= 0 ? '+' : '−'}${d1(Math.abs(p.profit) / 1000)} k</b>lei, după taxe</div>`;
    const notes = [];
    notes.push(`<b>${p.avoided}</b> ${p.avoided === 1 ? 'seară evitată' : 'seri evitate'} din cauza concertelor de același gen.`);
    if (p.unfit) notes.push(`<b>${p.unfit}</b> ${p.unfit === 1 ? 'oraș nu încape' : 'orașe nu încap'} în perioadă.`);
    $('#demoNote').innerHTML = notes.join(' ');
    $('#demoTour').innerHTML = legs(p);
  }
  form.addEventListener('change', applyDemo);
  form.addEventListener('submit', (e) => e.preventDefault());
  for (const b of $$('.preset')) b.addEventListener('click', () => {
    const [g, n, exb, from, to] = b.dataset.p.split(',');
    form.querySelector(`input[name=genre][value="${g}"]`).checked = true;
    form.querySelector(`input[name=n][value="${n}"]`).checked = true;
    $('#exb').checked = exb === '1';
    $('#d-from').value = from;
    $('#d-to').value = to;
    applyDemo();
  });

  /* ---------- ticker (a visual simulation, says so on the page) ---------- */
  const TG = ['ROCK', 'ELEC', 'POP', 'CLAS', 'JAZZ', 'HIPH', 'STUP', 'FOLK'];
  const TC = ['CLJ', 'BUC', 'TIM', 'IAS', 'CTA', 'BRV', 'SIB', 'CRA', 'ORA', 'GAL'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const quotes = Array.from({ length: 18 }, (_, k) => ({ name: `${TG[k % TG.length]} | ${TC[(k * 7) % TC.length]}`, price: rnd(40, 98), ch: rnd(-9.9, 14.9) }));
  const qhtml = (q, k) => `<span class="q" data-q="${k}"><span>${q.name}</span><b>${d1(q.price)}</b><span class="${q.ch >= 0 ? 'up' : 'dn'}">${q.ch >= 0 ? '▲ +' : '▼ '}${q.ch.toFixed(2).replace('.', ',').replace('-', '')}%</span></span>`;
  const tk = $('#tk');
  const drawTicker = () => (tk.innerHTML = [...quotes, ...quotes].map((q, k) => qhtml(q, k % quotes.length)).join(''));
  drawTicker();
  if (!RM) setInterval(() => {
    for (let k = 0; k < 3; k++) {
      const n = Math.floor(Math.random() * quotes.length);
      const q = quotes[n];
      const up = Math.random() > 0.45;
      q.price = clamp(q.price * (1 + (up ? 1 : -1) * rnd(0.005, 0.05)), 5, 99.9);
      q.ch = clamp(q.ch + (up ? 1 : -1) * rnd(0.2, 2), -9.9, 14.9);
      for (const el of $$(`[data-q="${n}"]`, tk)) {
        el.outerHTML = qhtml(q, n);
      }
      for (const el of $$(`[data-q="${n}"] b`, tk)) { el.classList.add(up ? 'flash-up' : 'flash-dn'); setTimeout(() => el.classList.remove('flash-up', 'flash-dn'), 700); }
    }
  }, 1000);

  /* ---------- grain ---------- */
  const g = document.createElement('canvas');
  g.width = g.height = 160;
  const gx = g.getContext('2d');
  const img = gx.createImageData(160, 160);
  for (let k = 0; k < img.data.length; k += 4) { const v = Math.random() * 255; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255; }
  gx.putImageData(img, 0, 0);
  $('#grain').style.backgroundImage = `url(${g.toDataURL()})`;

  setText();
  storyCards();
  applyDemo();
  onScroll();
  fd = fdT;
  requestAnimationFrame(frame);
})();
