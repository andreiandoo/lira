/* Plan screen: the question box, the live radar, and the proposal with its four tabs. */
(function () {
  'use strict';
  const { $, $$, esc, md, nf, dec, pc, MONTHS_LONG, day, dayShort, dayNoYear, monthName, wd, api, SK, evidence, setEvidence, reduced } = window.LR;

  /** Rehearsed questions: each gives a full 4-city tour on the live data. */
  const PERSONAS = [
    { who: 'Trupă', q: 'Direcția 5, septembrie, turneu de 4 orașe' },
    { who: 'Solo', q: 'Ada Milea, martie, turneu de 4 orașe' },
    { who: 'Stand-up', q: 'Costel, iunie, turneu de 4 orașe' },
    { who: 'Teatru', q: 'Teatrul Roșu, octombrie, turneu de 4 orașe' },
  ];
  const SCAN = ['Citesc spectacolele de același fel…', 'Caut orașele unde se vând bine biletele…', 'Verific serile libere…', 'Compar prețurile…', 'Pun traseul pe hartă…'];
  const KIND = { standard: 'Standard', early: 'Early bird', vip: 'VIP', reduced: 'Redus', group: 'Grup', child: 'Copii' };
  const KIND_PLURAL = { concert: 'concerte', standup: 'spectacole de stand-up', theater: 'spectacole de teatru' };
  const RECENT_KEY = 'lira.recent';
  let map = null;
  let last = null;

  /* ---------- empty state ---------- */
  function personas() {
    $('#personas').innerHTML = PERSONAS.map((p) => `<button type="button" class="persona" data-q="${esc(p.q)}"><b>${esc(p.who)}</b> | ${esc(p.q)}</button>`).join('');
    $('#personas').onclick = (e) => {
      const b = e.target.closest('[data-q]');
      if (b) submitAsk(b.dataset.q);
    };
  }
  function recent() {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { /* ignore */ }
    const el = $('#recent');
    el.innerHTML = list.length ? '<span>Căutările tale:</span>' + list.map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('') : '';
    el.onclick = (e) => {
      const b = e.target.closest('[data-q]');
      if (b) submitAsk(b.dataset.q, false);
    };
  }
  function remember(q) {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((x) => x !== q);
      localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...list].slice(0, 5)));
    } catch { /* private mode */ }
  }

  function drawRadar(o) {
    const el = $('#pradar');
    const cities = o.liveCities || [];
    if (!cities.length) return;
    const P = 8;
    const max = Math.max(...cities.map((c) => c.n));
    const k = 0.43 / 3.35;
    const nm = new Date();
    nm.setMonth(nm.getMonth() + 2);
    const month = MONTHS_LONG[nm.getMonth()];
    let ticks = '';
    for (let i = 0; i < 72; i++) {
      const a = (i * 5 * Math.PI) / 180;
      const r1 = i % 6 ? 48.6 : 47.6;
      ticks += `<line x1="${(50 + Math.sin(a) * r1).toFixed(2)}" y1="${(50 - Math.cos(a) * r1).toFixed(2)}" x2="${(50 + Math.sin(a) * 49.6).toFixed(2)}" y2="${(50 - Math.cos(a) * 49.6).toFixed(2)}" stroke="rgba(61,220,151,.3)" stroke-width=".2"/>`;
    }
    const rings = [12, 24, 36, 48].map((r) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="rgba(61,220,151,${r === 48 ? '.28' : '.12'})" stroke-width=".25"/>`).join('');
    const blips = cities.map((c, i) => {
      const x = 50 + (c.lng - 25) * 0.695 * k * 100;
      const y = 50 + (45.95 - c.lat) * k * 100;
      const ang = ((Math.atan2(x - 50, -(y - 50)) * 180) / Math.PI + 360) % 360;
      const size = 6 + 12 * Math.sqrt(c.n / max);
      const d = ((ang / 360) * P - P).toFixed(2);
      return `<button type="button" class="blip" data-city="${esc(c.city)}" data-month="${month}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--s:${size.toFixed(1)}px;--d:${d}s" data-tip="${esc(c.city)}: ${nf(c.n)} spectacole în 90 de zile. Click ca să cauți aici." aria-label="${esc(c.city)}, ${nf(c.n)} spectacole"><i></i>${i < 6 ? `<span>${esc(c.city)}<b>${nf(c.n)}</b></span>` : ''}</button>`;
    }).join('');
    el.innerHTML = `<div class="rscope"><svg viewBox="0 0 100 100" aria-hidden="true">${rings}${ticks}<path d="M50 2v96M2 50h96" stroke="rgba(255,255,255,.05)" stroke-width=".2"/></svg></div><div class="rsweep"></div>${blips}<span class="rcap tl">România | 90 de zile</span><span class="rcap br"><b>${nf(o.liveTotal)}</b> spectacole<br>${cities.length} orașe pe radar</span>`;
    el.onclick = (e) => {
      const b = e.target.closest('.blip');
      if (!b) return;
      $('#q').value = `concert în ${b.dataset.city}, ${b.dataset.month}`;
      $('#q').focus();
    };
  }

  async function boot() {
    personas();
    recent();
    try {
      const o = await api('/api/overview');
      const ago = Math.max(0, Math.round((Date.now() - new Date(o.generatedAt).getTime()) / 60000));
      window.LR.status.text = ago < 120 ? `date actualizate acum ${ago} min` : `date din ${new Date(o.generatedAt).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })}`;
      $('#pkick').textContent = `Radar live | ${nf(o.liveTotal)} spectacole în următoarele 90 de zile`;
      drawRadar(o);
      const h = $('#hstats');
      h.innerHTML = [
        [nf(o.shows), 'evenimente urmărite'],
        [nf(o.platforms), 'platforme de bilete'],
        [nf(o.byKind90.concert + o.byKind90.standup + o.byKind90.theater), 'spectacole în 90 de zile'],
        [nf(o.measured), 'cu vânzări măsurate'],
      ].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
      h.hidden = false;
      $('#fstatus').textContent = `${nf(o.shows)} evenimente | ${nf(o.platforms)} platforme de bilete | ${window.LR.status.text}`;
    } catch {
      window.LR.status.text = 'datele pieței nu s-au încărcat, reîncearcă peste un minut';
      $('#fstatus').textContent = window.LR.status.text;
    }
    $('#dstatus1').textContent = $('#dstatus2').textContent = window.LR.status.text;
  }

  /* ---------- submit ---------- */
  async function submit(q, record = true) {
    q = q.trim();
    if (!q) return;
    const go = $('#go');
    const f = $('#f');
    const out = $('#out');
    go.disabled = true;
    f.classList.add('scanning');
    $('#scan').hidden = false;
    let i = 0;
    $('#scanmsg').textContent = SCAN[0];
    const t = setInterval(() => ($('#scanmsg').textContent = SCAN[++i % SCAN.length]), 1300);
    out.innerHTML = SK.plan();
    document.body.classList.remove('plan-empty');
    try {
      const r = await api('/api/ask', { q, record });
      if (record) remember(q);
      render(r);
    } catch (e) {
      out.innerHTML = `<div class="notice">Nu am putut calcula: ${esc(e.message)}. Reîncearcă.</div>`;
    } finally {
      clearInterval(t);
      $('#scan').hidden = true;
      f.classList.remove('scanning');
      go.disabled = false;
      recent();
    }
  }
  function submitAsk(q, record = true) {
    window.LR.showView('plan');
    $('#q').value = q;
    return submit(q, record);
  }

  /* ---------- result ---------- */
  const LABELS = { luna: 'Luna', artist: 'Artist', trupa: 'Trupă', turneu: 'Turneu', gen: 'Gen', tip: 'Tip', oras: 'Oraș', orase: 'Orașe', fara: 'Fără', regiune: 'Regiune' };
  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function chips(list) {
    return list.map((s) => {
      const i = s.indexOf(':');
      const k = i < 0 ? '' : s.slice(0, i).trim();
      let v = i < 0 ? s : s.slice(i + 1).trim();
      const ai = / \(AI\)$/.test(v);
      v = v.replace(/ \(AI\)$/, '');
      if (/^\d{4}-\d{2}$/.test(v)) v = monthName(v);
      const label = LABELS[fold(k)] || (k ? k[0].toUpperCase() + k.slice(1) : '');
      return `<span class="rchip">${label ? `<small>${esc(label)}</small>` : ''}${esc(v)}${ai ? ' <small data-tip="completat de AI, verificat pe date">AI</small>' : ''}</span>`;
    }).join('');
  }

  function render(r) {
    const out = $('#out');
    if (!r.result) {
      out.innerHTML = `<div class="notice">${md(r.text)}</div>`;
      return;
    }
    const x = r.result;
    last = x;
    setEvidence(x.evidence);
    const byKey = Object.fromEntries(x.cities.map((c) => [c.key, c]));
    const chosen = x.chosen.map((k) => byKey[k]).filter(Boolean);
    const rec = x.prices.recommendation;
    const own = x.performer?.usualPrice ?? null;
    const name = x.performer?.name;
    const days = x.schedule.map((s) => s.day).filter(Boolean).sort();
    const range = days.length > 1 ? `${dayNoYear(days[0])} – ${dayNoYear(days[days.length - 1])}` : days.length ? dayNoYear(days[0]) : '—';
    const skipped = x.cities.filter((c) => c.performerRecent && !x.chosen.includes(c.key));
    let note = rec ? 'La prețul ăsta s-au vândut cel mai repede spectacolele ca al tău.' : 'Prea puține spectacole asemănătoare ca să recomandăm un preț.';
    if (rec && own) {
      if (own > rec.high) note += ` ${name} vinde de obicei mai scump (${own} lei). Publicul lui plătește mai mult.`;
      else if (own < rec.low) note += ` ${name} vinde de obicei mai ieftin (${own} lei). Poți cere mai mult.`;
    }
    if (skipped.length) note += ` Am lăsat deoparte ${skipped.length} ${skipped.length === 1 ? 'oraș' : 'orașe'} unde cânți deja în următoarele trei luni.`;
    const level = { ridicată: 3, medie: 2, scăzută: 1 }[x.confidence.level];
    const stops = x.schedule.map((s, i) => {
      const v = s.venue || (x.venues[s.key] || []).find((v) => v.fit === 'potrivită') || (x.venues[s.key] || [])[0];
      const sub = v ? `${esc(v.name)}${v.capacity ? ` | ${nf(v.capacity)} locuri` : ''}` : 'sala o alegi tu';
      return `<li><span class="rn">${i + 1}</span><div class="rc"><b>${esc(s.city)}</b><small>${sub}</small></div><span class="rd${s.day ? '' : ' none'}">${s.day ? dayShort(s.day) : 'fără seară liberă'}</span></li>`;
    }).join('');

    out.innerHTML = `
      <div class="rhead">
        <div class="rchips">${chips(r.understood || [])}<span class="rbase"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>comparat cu <b>${nf(x.comparables.total)}</b> ${esc(x.anchor.label)}</span></div>
        <button type="button" class="rreset" id="rreset"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>Caută altceva</button>
      </div>
      <div class="rtop">
        <section class="rsum">
          <span class="rk"><span class="ldot"></span>Propunerea LiRa</span>
          <h2>${esc(name || x.anchor.label[0].toUpperCase() + x.anchor.label.slice(1))}</h2>
          <p class="rmo">Turneu ${monthName(x.month)} | ${esc(x.anchor.label)}</p>
          <div class="rkpi"><div><small>Orașe</small><b>${x.chosen.length}</b></div><div><small>Serile</small><b>${range}</b></div><div><small>Bilet standard</small><b>${rec ? `${rec.low}–${rec.high}<i>lei</i>` : '—'}</b></div></div>
          ${x.schedule.length ? `<ol class="rstops">${stops}</ol>` : '<p class="rnote">Nu am găsit orașe cu destule spectacole de acest fel.</p>'}
          <p class="rnote">${esc(note)}</p>
          <div class="rfoot">
            <span class="rconf" data-tip="${esc(x.confidence.reasons.join('; '))}"><span class="meter l${level}"><i></i><i></i><i></i></span>încredere ${x.confidence.level}</span>
            ${x.schedule.length ? '<button type="button" class="btn primary rbuild" data-build>Fă din asta un turneu <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4"/></svg></button>' : ''}
          </div>
        </section>
        <section class="rmap">
          <div id="map" role="img" aria-label="Orașele propuse pe hartă"></div>
          <div class="legend"><span><i class="dot" style="background:var(--blue)"></i>oprire propusă</span>${x.performer ? '<span><i class="dot" style="border:2.5px solid var(--amber)"></i>cânți deja acolo</span>' : ''}<span><i class="dot" style="background:#c4c9d2"></i>alte orașe</span></div>
        </section>
      </div>
      <div class="rtabs" role="tablist">
        <button type="button" role="tab" data-rt="why" aria-selected="true">De ce aceste orașe</button>
        <button type="button" role="tab" data-rt="cal" aria-selected="false">Ce seară</button>
        <button type="button" role="tab" data-rt="price" aria-selected="false">Preț și săli</button>
        <button type="button" role="tab" data-rt="all" aria-selected="false">Toate cifrele</button>
      </div>
      <div class="rpanel" data-rp="why">${demand(x, chosen, skipped)}</div>
      <div class="rpanel" data-rp="cal" hidden>${calendar(x, chosen)}</div>
      <div class="rpanel" data-rp="price" hidden>${pricesAndVenues(x, chosen)}</div>
      <div class="rpanel" data-rp="all" hidden>${advanced(r, x, chosen)}</div>`;

    $('#rreset').onclick = () => {
      out.innerHTML = '';
      $('#q').value = '';
      document.body.classList.add('plan-empty');
      scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
      $('#q').focus();
    };
    $('.rtabs').onclick = (e) => {
      const b = e.target.closest('[data-rt]');
      if (!b) return;
      for (const t of $$('.rtabs [data-rt]')) t.setAttribute('aria-selected', String(t === b));
      for (const p of $$('.rpanel')) p.hidden = p.dataset.rp !== b.dataset.rt;
    };
    $('[data-build]', out)?.addEventListener('click', () => window.Tour.openFromPlan(x));
    drawMap(x, byKey);
    out.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  }

  function drawMap(x, byKey) {
    if (map) { map.remove(); map = null; }
    const el = $('#map');
    if (!window.L) { el.innerHTML = '<p class="muted" style="padding:16px">Harta are nevoie de internet.</p>'; return; }
    map = L.map(el, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>', maxZoom: 12, className: 'tiles' }).addTo(map);
    const css = getComputedStyle(document.documentElement);
    const blue = css.getPropertyValue('--blue').trim();
    const amber = css.getPropertyValue('--amber').trim();
    const pts = [];
    const maxScore = Math.max(1, ...x.cities.map((c) => c.score));
    for (const c of x.cities) {
      const g = x.geo[c.key];
      if (!g || x.chosen.includes(c.key)) continue;
      const mk = c.performerRecent
        ? L.circleMarker([g.lat, g.lng], { radius: 9, color: amber, weight: 3, fillOpacity: 0 })
        : L.circleMarker([g.lat, g.lng], { radius: 4 + 8 * (c.score / maxScore), color: '#c4c9d2', fillColor: '#c4c9d2', weight: 0, fillOpacity: 0.9 });
      mk.bindTooltip(c.performerRecent ? `${c.city}: cânți aici pe ${day(c.performerRecent)}` : `${c.city}: scor ${c.score}/100`).addTo(map);
      pts.push([g.lat, g.lng]);
    }
    const line = [];
    x.schedule.forEach((s, i) => {
      const g = x.geo[s.key];
      if (!g) return;
      L.circleMarker([g.lat, g.lng], { radius: 12, color: '#fff', weight: 3, fillColor: blue, fillOpacity: 1 })
        .bindTooltip(`${i + 1}. ${s.city}${s.day ? ', ' + dayShort(s.day) : ''}`, { permanent: true, direction: 'right', offset: [10, 0], className: 'stop-label' })
        .addTo(map);
      line.push([g.lat, g.lng]);
      pts.push([g.lat, g.lng]);
    });
    if (line.length > 1) L.polyline(line, { color: blue, weight: 3, dashArray: '8 7', opacity: 0.85 }).addTo(map);
    map.fitBounds([[43.65, 20.3], [48.25, 29.7], ...pts], { padding: [16, 16] });
  }

  /* ---------- tabs ---------- */
  function demand(x, chosen, skipped) {
    const max = Math.max(1, ...chosen.map((c) => c.score));
    const rows = chosen.map((c) => `
      <div class="drow">
        <span class="name">${esc(c.city)}${c.thin ? ' <span class="thin" title="sub 3 spectacole similare cu vânzări măsurate">date puține</span>' : ''}</span>
        <div><div class="bar" title="scor ${c.score}/100"><i style="width:${Math.max(4, (100 * c.score) / max)}%"></i></div><span class="why">${esc(c.why)}</span></div>
        <span class="dsc">${c.score}</span>
      </div>`).join('');
    const sk = skipped.slice(0, 6).map((c) => `<span>${esc(c.city)} | cânți pe ${dayNoYear(c.performerRecent)}</span>`).join('');
    return `<section class="block"><h2>De ce aceste orașe</h2><p class="lead">Aici au loc des ${esc(x.anchor.label)}, sălile se umplu și biletele se vând repede.</p><div class="demand">${rows || '<p class="muted">Niciun oraș propus.</p>'}</div>${sk ? `<div class="skipped"><b>Nu am propus</b>${sk}</div>` : ''}</section>`;
  }

  function calendar(x, chosen) {
    const [y, m] = x.month.split('-').map(Number);
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const list = Array.from({ length: n }, (_, i) => `${x.month}-${String(i + 1).padStart(2, '0')}`);
    const DH = ['du', 'lu', 'ma', 'mi', 'jo', 'vi', 'sâ'];
    const cols = `grid-template-columns:repeat(${n},1fr)`;
    const pick = Object.fromEntries(x.schedule.filter((s) => s.day).map((s) => [s.key, s.day]));
    const rows = chosen.map((c) => {
      const d = x.dates[c.key] || { conflicts: [], freeWeekends: [] };
      const busy = Object.fromEntries(d.conflicts.map((k) => [k.day, k.shows.length]));
      const ownDays = new Set((c.own || []).map((o) => o.day));
      const free = new Set(d.freeWeekends);
      const cells = list.map((dd) => {
        const w = wd(dd);
        const cls = ['d'];
        let title = dayShort(dd);
        if (w === 5 || w === 6 || w === 0) cls.push('we');
        if (free.has(dd)) cls.push('free'), (title += ': liber');
        if (busy[dd]) cls.push('busy'), (title += `: ${busy[dd]} ${busy[dd] === 1 ? 'spectacol' : 'spectacole'} ${x.anchor.label} în oraș`);
        if (ownDays.has(dd)) cls.push('own'), (title += ': cânți deja aici');
        if (pick[c.key] === dd) cls.push('pick'), (title += ': data propusă');
        return `<span class="${cls.join(' ')}" title="${esc(title)}">${Number(dd.slice(8))}</span>`;
      }).join('');
      return `<div class="calrow"><span><b>${esc(c.city)}</b></span><div class="days" style="${cols}">${cells}</div></div>`;
    }).join('');
    return `<section class="block">
      <div class="calhead"><div><h2>Ce dată să alegi</h2><p class="lead">${monthName(x.month)}, zi cu zi, în fiecare oraș.</p></div>
        <div class="keys"><span style="--k:var(--blue)">data propusă</span><span style="--k:var(--green-soft)">vineri/sâmbătă liberă</span><span style="--k:var(--pink)">alt spectacol de același fel</span>${x.performer ? '<span style="--k:var(--amber)">cânți deja în oraș</span>' : ''}</div></div>
      <div class="calwrap"><div class="cal"><div class="calrow"><span></span><div class="dhead" style="${cols}">${list.map((dd) => `<span>${DH[wd(dd)]}</span>`).join('')}</div></div>${rows}</div></div>
      <p class="small muted" style="margin:14px 0 0">Vedem doar spectacolele anunțate până azi. Pentru lunile mai îndepărtate pot apărea altele.</p></section>`;
  }

  function pricesAndVenues(x, chosen) {
    const rows = x.prices.rows.filter((p) => p.p25 !== null && p.shows >= 5).slice(0, 5);
    const rec = x.prices.recommendation;
    const own = x.performer?.usualPrice ?? null;
    let priceHtml = '';
    if (rows.length) {
      const max = Math.max(...rows.map((p) => p.p75), own || 0) * 1.12;
      const pos = (v) => ((100 * v) / max).toFixed(2) + '%';
      priceHtml = `<section class="block"><h2>La ce preț</h2><p class="lead">Gri: prețurile obișnuite. Verde: ce îți recomandăm.${own ? ' Eticheta neagră: cât cere de obicei artistul.' : ''}</p>` +
        rows.map((p) => {
          const std = p.kind === 'standard';
          return `<div class="prow"><span class="k"><b>${esc(KIND[p.kind] || p.label)}</b><small>${p.shows} spectacole</small></span>
            <div class="track${std && own ? ' hasown' : ''}"><span class="axis"></span>
              <span class="range" style="left:${pos(p.p25)};width:calc(${pos(p.p75)} - ${pos(p.p25)})"></span>
              ${std && rec ? `<span class="fast" style="left:${pos(rec.low)};width:calc(${pos(rec.high)} - ${pos(rec.low)})"></span>` : ''}
              <span class="med" style="left:${pos(p.median)}"></span>
              ${std && own ? `<span class="ownp" style="left:${pos(own)}"><em>de obicei ${own} lei</em></span>` : ''}
              <span class="lbl" style="left:${pos(p.p25)}">${p.p25}</span><span class="lbl" style="left:${pos(p.p75)}">${p.p75} lei</span>
            </div></div>`;
        }).join('') + '</section>';
    }
    const typical = x.performer?.typicalCapacity ?? null;
    const withHalls = chosen.filter((c) => (x.venues[c.key] || []).length);
    let hallHtml = '';
    if (withHalls.length) {
      hallHtml = `<section class="block"><h2>În ce sală</h2><p class="lead">${typical ? `Linia neagră e publicul obișnuit, ~${nf(typical)} de oameni. Verde: mărimea potrivită. Galben: prea mică sau prea mare.` : 'Sălile unde au avut loc spectacole similare.'}</p>` +
        withHalls.map((c) => {
          const vs = x.venues[c.key].slice(0, 3);
          const max = Math.max(typical || 0, ...vs.map((v) => v.capacity || 0)) * 1.15 || 1;
          return `<div class="vcity"><h3>${esc(c.city)}</h3>` + vs.map((v) => `<div class="vrow"><span class="vname">${esc(v.name)}<small>${v.capacity ? `${nf(v.capacity)} locuri${/stoc/.test(v.capacitySource || '') ? ' (estimat)' : ''}` : 'capacitate necunoscută'}</small></span>
            <div class="cap" title="${esc(v.fit)}">${v.capacity ? `<i class="${esc(v.fit)}" style="width:${(100 * v.capacity) / max}%"></i>` : '<i class="necunoscut" style="width:100%"></i>'}${typical ? `<b style="left:${(100 * typical) / max}%"></b>` : ''}</div></div>`).join('') + '</div>';
        }).join('') + '</section>';
    }
    if (!priceHtml && !hallHtml) return '<div class="notice">Prea puține date despre prețuri și săli pentru acest fel de spectacol.</div>';
    return `<div class="two">${priceHtml}${hallHtml}</div>`;
  }

  function advanced(r, x, chosen) {
    const p = x.performer;
    const maxScore = Math.max(1, ...x.cities.map((c) => c.score));
    const ownIds = x.cities.flatMap((c) => (c.own || []).map((o) => o.id));
    const parts = [];
    parts.push(`<section class="block fx"><div class="fxh"><h2>Pe scurt</h2><small>scris de ${esc(r.textBy === 'AI' ? 'Claude, verificat pe cifre' : 'reguli, fără AI')}${r.note ? ' | ' + esc(r.note) : ''}</small></div><div class="answer">${md(r.text)}</div></section>`);
    if (p) {
      parts.push(`<section class="block fx"><div class="fxh"><h2>${esc(p.name)} în date</h2>${evidence(ownIds, 'Spectacolele lui ' + p.name)}</div>
        <div class="ftiles"><div><small>Spectacole în date</small><b>${p.shows}</b></div><div><small>Anunțate</small><b>${p.upcoming}</b></div>
        <div><small>Public obișnuit</small><b>${p.typicalCapacity ? '~' + nf(p.typicalCapacity) : '—'}</b><em>mediana sălilor</em></div>
        <div><small>Comparăm cu</small><b class="t">${esc(x.anchor.label)}</b><em>după ${esc(x.anchor.source)}</em></div></div></section>`);
    }
    parts.push(`<section class="block fx"><div class="fxh"><h2>Toate orașele</h2><small>${x.cities.length} orașe comparate</small></div><div class="wrap"><table class="ft"><thead><tr><th>Oraș</th><th>Scor</th><th class="n">Spectacole similare</th><th class="n">Bilete pe zi</th><th class="n">Ocupare</th><th class="n">Sold out</th><th class="n">În luna aleasă</th><th>Surse</th></tr></thead><tbody>` +
      x.cities.map((c) => `<tr class="${x.chosen.includes(c.key) ? 'on' : ''}"><td><b>${esc(c.city)}</b>${x.chosen.includes(c.key) ? '<span class="ftag ok">propus</span>' : ''}${c.thin ? '<span class="ftag">date puține</span>' : ''}${c.performerRecent ? `<span class="ftag warn">cânți pe ${dayNoYear(c.performerRecent)}</span>` : ''}</td>
        <td style="white-space:nowrap"><span class="fscore"><i style="width:${Math.max(3, (100 * c.score) / maxScore)}%"></i></span><span class="fsn">${c.score}</span></td>
        <td class="n">${c.past}</td><td class="n" data-tip="măsurat la ${c.measured} spectacole">${c.medianPerDay === null ? '—' : dec(c.medianPerDay)}</td><td class="n">${pc(c.medianFill)}</td><td class="n">${c.soldOut || '—'}</td><td class="n">${c.inMonth || '—'}</td><td>${evidence(c.evidence, 'Spectacole similare în ' + c.city)}</td></tr>`).join('') +
      '</tbody></table></div></section>');
    if (chosen.length) {
      parts.push('<section class="block fx"><div class="fxh"><h2>Orașele propuse</h2></div><div class="fcitygrid">' + chosen.map((c) => {
        const d = x.dates[c.key] || { conflicts: [] };
        const vs = x.venues[c.key] || [];
        const table = vs.length
          ? `<div class="wrap"><table class="ft"><thead><tr><th>Sală</th><th class="n">Spectacole similare</th><th class="n">Locuri</th><th class="n">Ocupare</th><th>Mărime</th><th>Surse</th></tr></thead><tbody>${vs.map((v) => `<tr><td><b>${esc(v.name)}</b></td><td class="n">${v.shows}</td><td class="n">${v.capacity ? nf(v.capacity) : '—'}<small>${esc(v.capacitySource || '')}</small></td><td class="n">${pc(v.medianFill)}</td><td><span class="ffit ${v.capacity ? (v.fit === 'potrivită' ? 'ok' : 'warn') : ''}">${esc(v.fit)}</span></td><td>${evidence(v.evidence, v.name)}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="muted small">Nicio sală cu spectacole similare.</p>';
        return `<div class="fcity"><div class="fxh"><h3>${esc(c.city)}</h3>${evidence(d.conflicts.flatMap((k) => k.shows), 'Spectacole care se suprapun în ' + c.city)}</div>${table}<div class="fbusy"><small>Seri cu alt spectacol de același fel</small>${d.conflicts.length ? d.conflicts.map((k) => `<span class="fchip">${dayShort(k.day)}</span>`).join('') : '<span class="muted small">niciuna anunțată azi</span>'}</div></div>`;
      }).join('') + '</div></section>');
    }
    if (x.nationalBig.length) {
      const ev = x.evidence;
      parts.push(`<section class="block fx"><div class="fxh"><h2>În țară, în aceeași lună</h2>${evidence(x.nationalBig, 'Festivaluri și evenimente mari')}</div><div class="fbig">${x.nationalBig.filter((id) => ev[id]).slice(0, 6).map((id) => `<a href="${esc(ev[id].url)}" target="_blank" rel="noopener"><b>${esc(ev[id].title)}</b><small>${esc(ev[id].city)} | ${dayNoYear(ev[id].day)}</small></a>`).join('')}</div></section>`);
    }
    const rec = x.prices.recommendation;
    if (x.prices.rows.length) {
      parts.push(`<section class="block fx"><div class="fxh"><h2>Preț pe tip de bilet</h2><small>lei, cu taxele platformei incluse</small></div>${rec ? `<div class="frec"><div><small>Recomandare bilet standard</small><b>${rec.low}–${rec.high} lei</b></div><p>${esc(rec.basis)}</p></div>` : ''}
        <div class="wrap"><table class="ft"><thead><tr><th>Tip bilet</th><th class="n">Spectacole</th><th class="n">Ieftin</th><th class="n">Obișnuit</th><th class="n">Scump</th><th class="n">Când se vinde repede</th></tr></thead><tbody>${x.prices.rows.map((p) => `<tr><td><b>${esc(KIND[p.kind] || p.label)}</b></td><td class="n">${p.shows}</td><td class="n">${p.p25 ?? '—'}</td><td class="n"><b>${p.median ?? '—'}</b></td><td class="n">${p.p75 ?? '—'}</td><td class="n">${p.fastMedian ?? '—'}</td></tr>`).join('')}</tbody></table></div>
        <p class="muted small fnote">Ieftin: un sfert din spectacole au bilete sub acest preț. Scump: un sfert au peste. „Când se vinde repede”: prețul la treimea de spectacole care s-au vândut cel mai repede.</p></section>`);
    }
    const plural = KIND_PLURAL[x.anchor.kind] || 'spectacole';
    const meth = [
      ['Spectacole similare', `${plural[0].toUpperCase() + plural.slice(1)} de același fel (${x.anchor.label}, după ${x.anchor.source}) din ultimele luni, plus cele anunțate.${x.comparables.widened ? ' Genul avea prea puține date, așa că am luat toate concertele.' : ''}`],
      ['Vânzări măsurate', 'Ocuparea vine din harta de locuri a sălii sau din scăderea stocului de bilete între citiri. Stocurile false (999, 9999) nu contează.'],
      ['Scorul orașului', '50 de puncte pentru câte spectacole similare are orașul (rădăcină pătrată, ca Bucureștiul să nu domine), 35 pentru cât de pline au fost sălile, 15 pentru cât de repede s-au vândut. Istoricul tău în oraș mută scorul cu cel mult 10 puncte. Sărim orașele unde cânți deja în ±90 de zile.'],
      ['Data propusă', 'Prima vineri sau sâmbătă fără alt spectacol de același fel în oraș, cu 2 zile înainte și după. Fiecare oraș primește altă seară.'],
      ['Preț', 'Prețul median pe tip de bilet la fiecare spectacol. Recomandarea vine din treimea de spectacole care s-au vândut cel mai repede.'],
      ['Sala', 'Sala e potrivită când are între 0,6 și 1,8 ori publicul obișnuit. Capacitatea vine din cifra pusă de mână, din harta de locuri sau din stocul inițial.'],
      ['Rolul AI', 'Înțelege ce scrii și formulează răspunsul. Nu inventează cifre: toate vin din calculele de mai sus, iar un text cu o cifră nouă e respins.'],
    ];
    parts.push(`<section class="block fx"><h2>Cum calculăm</h2><div class="fmeth">${meth.map(([h, t]) => `<div><h4>${h}</h4><p>${esc(t)}</p></div>`).join('')}</div></section>`);
    if (x.caveats.length) parts.push(`<section class="block fx fwarn"><h2>Limitele datelor</h2><ul>${x.caveats.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>`);
    return `<div id="adv">${parts.join('')}</div>`;
  }

  $('#f').addEventListener('submit', (e) => {
    e.preventDefault();
    submit($('#q').value);
  });
  $('#newq').onclick = () => {
    $('#out').innerHTML = '';
    $('#q').value = '';
    window.LR.showView('plan');
    $('#q').focus();
  };
  window.LR.views.plan = () => {};
  window.Plan = { boot, submitAsk, last: () => last };
})();
