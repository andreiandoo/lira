/* Tour screen: stops, dates, halls, money and settings, recomputed on the server at every change. */
(function () {
  'use strict';
  const { $, $$, esc, nf, dec, lei, pc, day, dayShort, monthName, api, SK, views, showView, evidence, setEvidence, attachAutocomplete, reduced } = window.LR;
  const KEY = 'lira.tour';
  const view = $('#view-tour');
  const KIND = { concert: 'concert', standup: 'stand-up', theater: 'teatru' };
  const ICON = {
    car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 16V11l2-5h10l2 5v5M3 16h18M7 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/></svg>',
    del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M21 20c0-2.5-1.5-4.2-4-4.8"/></svg>',
    money: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
    tax: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h3"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    order: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h11M4 12h7M4 17h11M17 4v16M14 17l3 3 3-3"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  };
  const WDL = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];
  const wdLong = (d) => { const [y, m, dd] = d.split('-').map(Number); return WDL[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]; };
  const COST = [
    ['fuel', 'Combustibil', '#2f6bff'],
    ['accommodation', 'Cazare', '#7c5cff'],
    ['perDiem', 'Diurnă', '#14b8a6'],
    ['production', 'Sală și producție', '#f59e0b'],
    ['artistFee', 'Artist', '#ec4899'],
    ['extra', 'Alte costuri', '#94a3b8'],
  ];
  const TAXC = { stamps: '#0ea5e9', monument: '#a16207', commission: '#6366f1', vat: '#ef4444', ucmr: '#d946ef', showTax: '#84cc16' };

  let T = null;
  let CITIES = [];
  let tab = 'route';
  let map = null;
  let busy = 0;
  let timer = 0;
  const venueCache = {};

  const save = () => { try { const { result, ...rest } = T; localStorage.setItem(KEY, JSON.stringify(rest)); } catch { /* storage off */ } };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const blank = () => ({ name: 'Turneul meu', performer: null, performerName: null, kind: 'concert', genre: null, start: null, stops: [], settings: {}, suggestions: [], savedId: null, savedSig: null, foreign: false });
  /** What a save stores; when it equals savedSig the tour has no unsaved changes. */
  const sig = () => JSON.stringify([T.name, body()]);
  const isSaved = () => !!T.savedId && T.savedSig === sig();

  async function loadCities() {
    try { CITIES = await api('/api/tour/cities'); } catch { CITIES = []; }
  }

  function openFromPlan(x) {
    const chosen = new Set(x.chosen);
    T = {
      ...blank(),
      name: `${x.performer?.name || x.anchor.label} | ${monthName(x.month)}`,
      performer: x.input.performer || null,
      performerName: x.performer?.name || null,
      kind: x.anchor.kind || x.input.kind || 'concert',
      genre: x.input.genre || null,
      start: x.month + '-01',
      stops: x.schedule.map((s) => ({ city: s.city, ...(s.venue?.id ? { venueId: s.venue.id } : {}) })),
      preserveOrder: false,
      suggestions: x.cities.filter((c) => !chosen.has(c.key) && !c.performerRecent).slice(0, 6).map((c) => c.city),
    };
    tab = 'route';
    showView('tour');
    recompute();
  }

  /* ---------- server round trip ---------- */
  function body() {
    return {
      performer: T.performer || undefined,
      kind: T.kind,
      genre: T.genre || undefined,
      start: T.start || undefined,
      stops: T.stops,
      preserveOrder: T.preserveOrder ? true : undefined,
      settings: T.settings,
    };
  }
  async function recompute() {
    if (!T.stops.length) { T.result = null; save(); return render(); }
    const n = ++busy;
    if (!T.result) view.innerHTML = SK.tour();
    else view.classList.add('busy');
    try {
      const r = await api('/api/tour', body());
      if (n !== busy) return;
      setEvidence(r.evidence);
      // keep the engine's order from now on; a hall it picked stays picked
      T.stops = r.stops.map((s) => ({ ...T.stops[s.src], ...(T.stops[s.src].venueId || !s.venue.id ? {} : { venueId: s.venue.id }) }));
      T.preserveOrder = true;
      T.result = r;
      save();
      render();
    } catch (e) {
      if (n !== busy) return;
      toast(e.message);
      if (!T.result) view.innerHTML = `<div class="tempty"><h2>Nu am putut calcula turneul</h2><p>${esc(e.message)}</p></div>`;
    } finally {
      if (n === busy) view.classList.remove('busy');
    }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(recompute, 350); };

  /* ---------- render ---------- */
  function render() {
    if (map) { map.remove(); map = null; }
    if (!T || !T.stops.length || !T.result) return renderEmpty();
    const r = T.result;
    const t = r.totals;
    const taxSum = t.grossRevenue - t.revenue;
    const neg = t.profit < 0;
    const sub = [r.performer?.name || T.performerName, KIND[r.kind], r.anchor.label, r.routing === 'osrm' ? 'drumuri reale' : 'distanțe estimate'].filter(Boolean).map(esc).join(' | ');
    view.innerHTML = `
      <div class="tour-head">
        <div class="thead-l">
          <label class="tname"><span class="sr">Numele turneului</span><input class="tour-name" id="tname" value="${esc(T.name)}" maxlength="80"></label>
          <span class="tour-sub">${sub}</span>
          <label class="tprice">Bilet <input type="number" id="tprice" min="0" max="10000" step="5" value="${T.settings.ticketPrice ?? ''}" placeholder="${nf(r.price.value)}"> lei <small>${T.settings.ticketPrice ? 'ales de tine' : esc(r.price.source)}</small></label>
        </div>
        <div class="tactions">
          <button type="button" class="btn" id="treorder" data-m="Ordine" data-tip="Reordonează orașele ca să conduceți cât mai puțin">${ICON.order}<span>Ordine mai bună</span></button>
          <button type="button" class="btn" id="tpdf" data-tip="Tot turneul, pe hârtie sau PDF">${ICON.pdf}<span>PDF</span></button>
          <button type="button" class="btn" id="tshare" data-tip="Un link pe care îl poți trimite echipei">${ICON.link}<span>Trimite</span></button>
          <button type="button" class="btn save${isSaved() ? ' done' : ''}" id="tsave">${ICON.check}<span>${isSaved() ? 'Salvat' : T.savedId ? 'Salvează modificările' : 'Salvează'}</span></button>
          <button type="button" class="btn ghost" id="tnew" data-tip="Începe un turneu gol">${ICON.plus}<span>Nou</span></button>
        </div>
      </div>
      ${T.foreign ? '<p class="tforeign">Turneu primit prin link. Poți schimba orice; ca să-l păstrezi, salvează-l în contul tău.</p>' : ''}
      <div class="tkpis">
        <div><small>Show-uri</small><b>${t.shows}</b><em>${t.days} ${t.days === 1 ? 'zi' : 'zile'} pe drum</em></div>
        <div><small>Drum</small><b>${nf(t.km)}<i>km</i></b><em>${dec(t.driveHours)} ore la volan</em></div>
        <div><small>Bilete estimate</small><b>${nf(t.tickets)}</b><em>${t.capacity ? `din ${nf(t.capacity)} locuri (${pc(t.tickets / t.capacity)})` : 'capacitate necunoscută'}</em></div>
        <div><small>Încasări nete</small><b>${nf(t.revenue)}<i>lei</i></b><em>după ${nf(taxSum)} lei taxe și comision</em></div>
        <div><small>Costuri</small><b>${nf(t.cost)}<i>lei</i></b><em>drum, cazare, sală, artist</em></div>
        <div class="profit${neg ? ' neg' : ''}"><small>Profit</small><b>${nf(t.profit)}<i>lei</i></b><em>${t.margin === null ? '—' : `marjă ${t.margin}%`}</em></div>
      </div>
      <div class="tlayout">
        <div class="tmain">
          <p class="tverdict">${verdict(r)}</p>
          ${r.caveats.length === 1 ? `<p class="tnote">${esc(r.caveats[0])}</p>` : r.caveats.length ? `<details class="tnote tnotes"><summary><b>${r.caveats.length} lucruri de știut despre cifre</b><span>${esc(r.caveats[0])}</span></summary><ul>${r.caveats.slice(1).map((c) => `<li>${esc(c)}</li>`).join('')}</ul></details>` : ''}
          <div class="ttabs" role="tablist">
            <button type="button" class="ttab" role="tab" data-tt="route" aria-selected="${tab === 'route'}">Traseu <span>${t.shows}</span></button>
            <button type="button" class="ttab" role="tab" data-tt="money" aria-selected="${tab === 'money'}">Bani</button>
            <button type="button" class="ttab" role="tab" data-tt="set" aria-selected="${tab === 'set'}">Setări</button>
          </div>
          <div class="tpanel" data-tp="route"${tab === 'route' ? '' : ' hidden'}>${route(r)}</div>
          <div class="tpanel" data-tp="money"${tab === 'money' ? '' : ' hidden'}>${money(r)}</div>
          <div class="tpanel" data-tp="set"${tab === 'set' ? '' : ' hidden'}>${settings(r)}</div>
        </div>
        <aside class="tside"><div class="mapcard"><div id="tourmap" role="img" aria-label="Traseul turneului pe hartă"></div>
          <div class="tmaplegend"><span><i class="dot" style="background:var(--blue)"></i>show</span><span><i class="dot" style="background:var(--ink)"></i>acasă (${esc(r.home.city)})</span><span>${r.routing === 'osrm' ? 'traseu pe drumuri' : 'linie dreaptă, km estimați ×1,35'}</span></div></div></aside>
      </div>
      <div class="tmob" aria-label="Rezumatul turneului">
        <div class="tmobn"><small>${t.shows} ${t.shows === 1 ? 'show' : 'show-uri'} · ${nf(t.km)} km</small><b class="${neg ? 'neg' : ''}">${t.profit > 0 ? '+' : ''}${lei(t.profit)}</b></div>
        <button type="button" class="tmobs" data-share aria-label="Trimite linkul turneului">${ICON.link}</button>
        <button type="button" class="tmobv${isSaved() ? ' done' : ''}" data-save>${ICON.check}<span>${isSaved() ? 'Salvat' : 'Salvează'}</span></button>
      </div>`;
    wire(r);
    drawMap(r);
    contacts();
  }

  /* ---------- hall contacts (signed-in users) ---------- */
  const contactCache = {};
  async function contacts() {
    const boxes = $$('.scontact', view);
    if (!boxes.length) return;
    if (!window.Account?.user) {
      for (const b of boxes) b.innerHTML = `<button type="button" class="sclock" data-login>${ICON.phone}Contactul sălii: intră în cont</button>`;
      return;
    }
    const ids = [...new Set(boxes.map((b) => b.dataset.vc))].filter((id) => !(id in contactCache));
    if (ids.length) {
      try { Object.assign(contactCache, Object.fromEntries(ids.map((id) => [id, null])), await api('/api/venues/contacts?ids=' + ids.join(','))); } catch { /* leave the search link */ }
    }
    const short = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    for (const b of boxes) {
      const c = contactCache[b.dataset.vc];
      const search = `<a href="https://www.google.com/search?q=${encodeURIComponent(b.dataset.vq + ' contact')}" target="_blank" rel="noopener">${ICON.web}Caută contactul</a>`;
      if (!c) { b.innerHTML = `<span class="scnone">Nu avem încă contactul sălii.</span>${search}`; continue; }
      b.innerHTML = [
        c.person ? `<span>${ICON.user}${esc(c.person)}</span>` : '',
        c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${ICON.phone}${esc(c.phone)}</a>` : '',
        c.email ? `<a href="mailto:${esc(c.email)}">${ICON.mail}${esc(c.email)}</a>` : '',
        c.website ? `<a href="${esc(c.website)}" target="_blank" rel="noopener">${ICON.web}${esc(short(c.website))}</a>` : '',
        c.facebook ? `<a href="${esc(c.facebook)}" target="_blank" rel="noopener">Facebook</a>` : '',
        c.instagram ? `<a href="${esc(c.instagram)}" target="_blank" rel="noopener">Instagram</a>` : '',
      ].join('') || search;
    }
  }
  addEventListener('DOMContentLoaded', () => window.Account?.onChange(() => { if (T?.result && window.LR.current() === 'tour') { contacts(); saveBtn(); } }));

  function renderEmpty() {
    view.innerHTML = `
      <div class="tempty">
        <h2>Construiește un turneu</h2>
        <p>Adaugă orașele. LiRa pune datele pe vineri și sâmbete libere, alege sala, estimează biletele și îți arată ce rămâne după drum, cazare, taxe și comision.</p>
        <p>Sau pornește din <a href="/app" data-go="plan">Planifică</a>: întreabă ceva și apasă „Fă din asta un turneu”.</p>
        <form class="addcity" id="tfirst"><input id="tfirstq" placeholder="Primul oraș, de exemplu Cluj-Napoca" aria-label="Primul oraș"><button class="btn primary">Adaugă</button></form>
      </div>`;
    const inp = $('#tfirstq');
    attachAutocomplete(inp, () => CITIES);
    $('#tfirst').onsubmit = (e) => { e.preventDefault(); addCity(inp.value); };
    $('[data-go]', view).onclick = (e) => { e.preventDefault(); showView('plan'); };
  }

  function verdict(r) {
    const t = r.totals;
    const be = t.breakEvenTickets;
    const share = t.capacity ? ` (${pc(t.tickets / t.capacity)} din locuri)` : '';
    const beTxt = be === null ? '' : be <= t.tickets ? ` Ieși pe zero de la <b>${nf(be)}</b> bilete, ai o rezervă de ${nf(t.tickets - be)}.` : ` Ca să ieși pe zero îți trebuie <b>${nf(be)}</b> bilete, cu ${nf(be - t.tickets)} mai multe decât estimăm.`;
    return t.profit >= 0
      ? `Turneul iese pe plus: <b class="pos">${lei(t.profit)}</b> profit la ${nf(t.tickets)} bilete vândute${share}.${beTxt}`
      : `Turneul iese pe minus: <b class="neg">${lei(t.profit)}</b> la ${nf(t.tickets)} bilete vândute${share}.${beTxt}`;
  }

  /* ---------- Traseu ---------- */
  const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}` : `${Math.round(min)} min`);
  function leg(km, min, text, cls = '') {
    const long = km > 450;
    return `<li class="legc ${cls}"><span class="ic">${ICON.car}</span><span>${nf(km)} km | ${hm(min)} ${esc(text)}${long ? '<em>drum lung, o zi doar de mers</em>' : ''}</span></li>`;
  }
  function stopCard(s, i, r) {
    const inp = T.stops[i] || {};
    const conf = s.typicalError <= 22 ? 3 : s.typicalError <= 27 ? 2 : 1;
    const confTxt = `±${s.typicalError} pct`;
    const how = s.fillSource === 'model' ? 'modelul de vânzări tics.ro' : 'formula pe sală, oraș și țară (modelul nu a răspuns)';
    const range = `${how}: estimăm ${pc(s.fill)} ocupare; la spectacole asemănătoare greșim în medie cu ${s.typicalError} puncte, în plus sau în minus`;
    const cap = s.venue.capacity;
    const beOk = s.breakEven !== null && s.breakEven <= s.tickets;
    const flags = [];
    if (!s.cityKnown) flags.push('<span class="flag bad">nu știm unde e orașul pe hartă</span>');
    if (s.competition.length) flags.push(`<span class="flag warn">${s.competition.length} ${s.competition.length === 1 ? 'spectacol' : 'spectacole'} asemănătoare la ±3 zile</span> ${evidence(s.competition, `Concurență în ${s.city}`)}`);
    if (s.ownNearby.length) flags.push(`<span class="flag warn">mai cânți aici la sub 45 de zile</span> ${evidence(s.ownNearby, `Spectacolele tale din ${s.city}`)}`);
    if (cap === null) flags.push('<span class="flag warn">capacitatea sălii e necunoscută, pune-o în detalii</span>');
    const usual = s.usual ? `<p class="usual" data-tip="${esc(`${s.usual.n} prețuri, sursa: ${s.usual.source}`)}">Bilet obișnuit aici: <b>${nf(s.usual.p25)}–${nf(s.usual.p75)} lei</b>, median ${nf(s.usual.median)}</p>` : '';
    const venueOpt = s.venue.id ? `<option value="${s.venue.id}" selected>${esc(s.venue.name)}${cap ? ` | ${nf(cap)} locuri` : ''}</option>` : '<option value="" selected>Sala o alegi tu</option>';
    const costs = (inp.costs || []).map((c, k) => `<div class="costrow" data-k="${k}"><input data-cost="label" value="${esc(c.label || '')}" placeholder="ce anume" aria-label="Descriere cost"><input type="number" data-cost="amount" value="${c.amount || ''}" min="0" placeholder="lei" aria-label="Suma"><button type="button" data-delcost aria-label="Șterge costul">×</button></div>`).join('');
    const tax = s.taxes;
    return `
      <li class="stop" data-i="${i}">
        <span class="snum">${i + 1}</span>
        <div class="scard">
          <div class="shead">
            <div><div class="city">${esc(s.city)}</div>
              <div class="sdate"><input type="date" data-f="day" value="${s.day}" aria-label="Data în ${esc(s.city)}"><span class="dpill${s.dateSource === 'ales de tine' ? ' mine' : ''}${s.competition.length ? ' busy' : ''}">${s.day ? wdLong(s.day) : ''}, ${s.competition.length ? 'cu concurență' : s.dateSource === 'ales de tine' ? 'aleasă de tine' : 'liberă'}</span></div></div>
            <div class="sprofit" data-tip="${s.margin === null ? '' : `marjă ${s.margin}%`}"><b class="${s.profit < 0 ? 'neg' : ''}">${s.profit > 0 ? '+' : ''}${lei(s.profit)}</b><small>${s.profit < 0 ? 'pierzi aici' : 'îți rămân aici'}</small></div>
            <button type="button" class="sdel" data-del aria-label="Scoate ${esc(s.city)} din turneu">${ICON.del}</button>
          </div>
          <div class="svenue"><select data-venue aria-label="Sala din ${esc(s.city)}">${venueOpt}<option value="" disabled>se încarcă sălile…</option></select></div>
          ${s.venue.id ? `<div class="scontact" data-vc="${s.venue.id}" data-vq="${esc(`${s.venue.name} ${s.city}`)}"></div>` : ''}
          <div class="fillbar" data-tip="ocupare estimată ${pc(s.fill)}${s.breakEvenPct !== null ? `, pragul de rentabilitate la ${pc(s.breakEvenPct)}` : ''}"><i style="width:${Math.min(100, Math.round(s.fill * 100))}%"></i>${s.breakEvenPct !== null && s.breakEvenPct <= 1 ? `<span class="be" style="left:${Math.round(s.breakEvenPct * 100)}%"></span>` : ''}</div>
          <div class="smeta">
            <span><b>${nf(s.tickets)}</b> bilete${cap ? ` din ${nf(cap)}` : ''} (${pc(s.fill)})${s.ticketsSource === 'ales de tine' ? ', puse de tine' : ''}</span>
            <span class="conf c${conf}" data-tip="${esc(range)}">${confTxt}</span>
            ${s.breakEven === null ? '<span class="no">nu iese pe zero nici cu sala plină</span>' : s.breakEven === 0 ? '' : `<span class="${beOk ? 'ok' : 'no'}">pe zero de la ${nf(s.breakEven)} bilete</span>`}
            <span>${nf(s.price)} lei biletul</span>
          </div>
          ${flags.length ? `<div class="flags">${flags.join('')}</div>` : ''}
          ${usual}
          <button type="button" class="sdet" aria-expanded="false" data-det>Detalii și costuri ${ICON.down}</button>
          <div class="sdetails" hidden>
            <div class="drow2"><label for="dep${i}">Plecarea spre ${esc(s.city)}</label>
              <select id="dep${i}" data-f="departFrom"><option value="auto"${!inp.departFrom || inp.departFrom === 'auto' ? ' selected' : ''}>automat</option><option value="prev"${inp.departFrom === 'prev' ? ' selected' : ''}>din orașul anterior</option><option value="home"${inp.departFrom === 'home' ? ' selected' : ''}>de acasă</option></select>
              <small>${esc(s.departReason)}</small></div>
            <div class="dgrid">
              <label>Locuri în sală<input type="number" data-f="capacity" min="1" value="${inp.capacity ?? ''}" placeholder="${cap ?? 'necunoscut'}"></label>
              <label>Bilete vândute<input type="number" data-f="tickets" min="0" value="${inp.tickets ?? ''}" placeholder="${s.tickets} estimate"></label>
              <label>Preț bilet aici<input type="number" data-f="price" min="0" value="${inp.price ?? ''}" placeholder="${s.price}"></label>
              <label>Sală și producție<input type="number" data-f="venueCost" min="0" value="${inp.venueCost ?? ''}" placeholder="${s.cost.production}"></label>
              <label>Cazare pe noapte<input type="number" data-f="hotelPerNight" min="0" value="${inp.hotelPerNight ?? ''}" placeholder="${s.cost.accommodation} (${esc(s.accommodationSource)})"></label>
              <label>Impozit pe spectacole %<input type="number" data-f="showTaxPct" min="0" max="20" step="0.1" value="${inp.showTaxPct ?? ''}" placeholder="${dec(tax.showTaxPct, 2)}"></label>
              <label class="chk"><input type="checkbox" data-f="monument"${inp.monument ? ' checked' : ''}>Sala e monument istoric (taxă de 2%)</label>
            </div>
            <p class="small muted">Impozitul pe spectacole: ${esc(tax.showTaxSource)}.</p>
            <div class="costbox"><b class="small">Alte costuri aici</b>${costs}<button type="button" class="addcost" data-addcost>+ adaugă un cost</button></div>
            <div class="money"><span>Încasări brute <b>${lei(s.grossRevenue)}</b></span><span>nete <b>${lei(s.revenue)}</b></span><span>costuri <b>${lei(s.cost.total)}</b></span><span>rămâne <b>${dec(tax.netPerTicket, 2)} lei</b> din fiecare bilet</span></div>
            ${s.factors.length || s.comparables.length ? `<details class="why"><summary>De unde vine estimarea</summary><ul>${s.factors.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>${evidence(s.comparables.map((c) => c.id), `Spectacole comparabile pentru ${s.city}`)}</details>` : ''}
          </div>
        </div>
      </li>`;
  }
  function route(r) {
    const parts = [];
    r.stops.forEach((s, i) => {
      if (s.legKm > 0) parts.push(leg(s.legKm, s.legMinutes, s.departFrom === 'acasă' ? `de acasă, din ${r.home.city}` : `din ${s.departFrom}`));
      parts.push(stopCard(s, i, r));
      if (s.returnKm > 0) parts.push(leg(s.returnKm, s.returnMinutes, `înapoi acasă, în ${r.home.city}`, 'back'));
    });
    const sugg = (T.suggestions || []).filter((c) => !r.stops.some((s) => s.city === c));
    return `<ol class="stoplist">${parts.join('')}</ol>
      <div class="addrow">
        <form class="addcity" id="tadd"><input id="taddq" placeholder="Adaugă un oraș" aria-label="Adaugă un oraș"><button class="btn">Adaugă</button></form>
        ${sugg.length ? `<div class="sugg">Merită și: ${sugg.map((c) => `<button type="button" data-sugg="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div>` : ''}
      </div>
      <div class="legc total">Total: ${nf(r.totals.km)} km, ${dec(r.totals.driveHours)} ore la volan, ${r.totals.days} ${r.totals.days === 1 ? 'zi' : 'zile'} de la primul la ultimul show.</div>`;
  }

  /* ---------- Bani ---------- */
  function money(r) {
    const t = r.totals;
    const taxSum = t.grossRevenue - t.revenue;
    const maxV = Math.max(1, ...r.stops.map((s) => Math.max(s.revenue, s.cost.total)));
    const rows = r.stops.map((s, i) => `
      <div class="mc"><div class="who"><span>${i + 1}</span><div>${esc(s.city)}<small>${dayShort(s.day)}</small></div></div>
        <div><div class="mcl"><div><i style="width:${(100 * s.revenue) / maxV}%;background:var(--blue)"></i></div><span>${nf(s.revenue)}</span></div>
          <div class="mcl"><div><i style="width:${(100 * s.cost.total) / maxV}%;background:#cfcabf"></i></div><span>${nf(s.cost.total)}</span></div></div>
        <span class="mcp${s.profit < 0 ? ' neg' : ''}">${lei(s.profit)}</span></div>`).join('');
    const cb = t.costBreakdown;
    const costRows = COST.filter(([k]) => cb[k] > 0);
    const costStack = costRows.map(([k, , c]) => `<i style="width:${(100 * cb[k]) / Math.max(1, t.cost)}%;background:${c}" data-tip="${esc(COST.find((x) => x[0] === k)[1])}: ${lei(cb[k])}"></i>`).join('');
    const costList = costRows.map(([k, label, c]) => `<li style="--k:${c}"><span>${label}</span><b>${nf(cb[k])}</b><em>${pc(cb[k] / Math.max(1, t.cost))}</em></li>`).join('');
    const taxStack = t.taxes.map((x) => `<i style="width:${(100 * x.total) / Math.max(1, t.grossRevenue)}%;background:${TAXC[x.key] || '#94a3b8'}" data-tip="${esc(x.label)}: ${lei(x.total)}"></i>`).join('') + `<i style="width:${(100 * t.revenue) / Math.max(1, t.grossRevenue)}%;background:var(--green)" data-tip="rămâne la organizator: ${lei(t.revenue)}"></i>`;
    const line = r.stops[0]?.taxes.lines || [];
    const taxList = t.taxes.map((x) => {
      const l = line.find((y) => y.key === x.key);
      return `<li style="--k:${TAXC[x.key] || '#94a3b8'}"><span>${esc(x.label)}<small>${l ? `${esc(l.beneficiary)}, ${esc(l.basis)}` : ''}</small></span><b>${nf(x.total)}</b><em>${pc(x.total / Math.max(1, t.grossRevenue))}</em></li>`;
    }).join('');
    const inc = t.income;
    return `
      <div class="mflow">
        <div><small>Bilete vândute</small><b>${nf(t.grossRevenue)}<i>lei</i></b></div><span class="sym">−</span>
        <div><small>Taxe și comision</small><b>${nf(taxSum)}<i>lei</i></b></div><span class="sym">−</span>
        <div><small>Costuri</small><b>${nf(t.cost)}<i>lei</i></b></div><span class="sym">=</span>
        <div class="res${t.profit < 0 ? ' neg' : ''}"><small>Profit înainte de impozit</small><b>${nf(t.profit)}<i>lei</i></b></div>
      </div>
      <h3 class="msub">Pe oraș</h3>
      <div class="legend2"><span style="--k:var(--blue)">încasări nete</span><span style="--k:#cfcabf">costuri</span></div>
      ${rows}
      <h3 class="msub">Unde merg banii din bilete</h3>
      <div class="stack big">${taxStack}</div>
      <ul class="mlist">${taxList}<li class="tot" style="--k:var(--green)"><span>Rămâne la organizator</span><b>${nf(t.revenue)}</b><em>${pc(t.revenue / Math.max(1, t.grossRevenue))}</em></li></ul>
      <h3 class="msub">Pe ce se duc costurile</h3>
      ${costRows.length ? `<div class="stack">${costStack}</div><ul class="mlist">${costList}<li class="tot" style="--k:transparent"><span>Total</span><b>${nf(t.cost)}</b><em></em></li></ul>` : '<p class="muted">Nu sunt costuri încă.</p>'}
      <h3 class="msub">Impozitul organizatorului</h3>
      <ul class="mlist">
        <li style="--k:#ef4444"><span>${esc(inc.label)}</span><b>${nf(inc.incomeTax)}</b><em></em></li>
        <li style="--k:var(--blue)"><span>Profit după impozit</span><b>${nf(inc.profitAfterTax)}</b><em></em></li>
        <li style="--k:#a855f7"><span>Impozit pe dividende</span><b>${nf(inc.dividendTax)}</b><em></em></li>
        <li class="tot" style="--k:var(--green)"><span>Ajunge la asociați</span><b>${nf(inc.netToOwners)}</b><em></em></li>
      </ul>`;
  }

  /* ---------- Setări ---------- */
  function settings(r) {
    const s = r.settings;
    const tx = { ...s.taxes };
    const n = (path, label, v, attrs = '') => `<label>${label}<input type="number" data-s="${path}" value="${v ?? ''}" ${attrs}></label>`;
    const sel = (path, label, v, opts) => `<label>${label}<select data-s="${path}">${opts.map(([k, t]) => `<option value="${k}"${String(v) === String(k) ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    const veh = s.vehicles.map((v, k) => `<div class="vehrow" data-v="${k}">
        ${sel(`vehicles.${k}.type`, 'Vehicul', v.type, [['car', 'mașină'], ['van', 'dubă'], ['minibus', 'microbuz'], ['bus', 'autocar'], ['truck', 'camion']])}
        ${n(`vehicles.${k}.count`, 'Câte', v.count, 'min="0" max="20"')}
        ${n(`vehicles.${k}.lPer100`, 'l/100 km', v.lPer100, 'min="0" max="60" step="0.5"')}
        <button type="button" data-delveh aria-label="Șterge vehiculul">×</button></div>`).join('');
    return `
      <div class="tsec"><h4><span>${ICON.team}</span>Echipa și drumul</h4><div class="tsgrid">
        <label class="full">Plecați din<input data-s="home" id="thome" value="${esc(s.home)}"></label>
        ${n('people', 'Oameni în echipă', s.people, 'min="0" max="200"')}
        ${n('perDiem', 'Diurnă pe om, lei', s.perDiem, 'min="0"')}
        ${veh}
        <p><button type="button" class="addcost" data-addveh>+ adaugă un vehicul</button></p>
        ${n('fuelPrice', 'Motorină, lei/litru', s.fuelPrice, 'min="0" max="50" step="0.1"')}
        <span></span>
        ${n('rooms.single', 'Camere single', s.rooms.single, 'min="0"')}${n('roomPrices.single', 'Preț single', s.roomPrices.single, 'min="0"')}
        ${n('rooms.double', 'Camere duble', s.rooms.double, 'min="0"')}${n('roomPrices.double', 'Preț dublă', s.roomPrices.double, 'min="0"')}
        ${n('rooms.apartment', 'Apartamente', s.rooms.apartment, 'min="0"')}${n('roomPrices.apartment', 'Preț apartament', s.roomPrices.apartment, 'min="0"')}
      </div></div>
      <div class="tsec"><h4><span>${ICON.money}</span>Bani pe show</h4><div class="tsgrid">
        ${n('commissionPct', 'Comision ticketing %', s.commissionPct, 'min="0" max="50" step="0.5"')}
        ${n('productionPerShow', 'Sală și producție pe show, lei', s.productionPerShow, 'min="0"')}
        ${sel('dealType', 'Înțelegerea cu artistul', s.dealType, [['fee', 'onorariu fix'], ['percent', 'procent din încasări'], ['versus', 'cel mai mare dintre ele']])}
        ${n('artistFee', 'Onorariu pe show, lei', s.artistFee, 'min="0"')}
        ${n('artistPct', 'Procent artist %', s.artistPct, 'min="0" max="100"')}
      </div></div>
      <div class="tsec"><h4><span>${ICON.tax}</span>Taxe</h4><div class="tsgrid">
        ${sel('taxes.eventKind', 'Tipul evenimentului', tx.eventKind ?? (r.kind === 'concert' ? 'concert' : 'spectacol'), [['concert', 'concert'], ['festival', 'festival'], ['spectacol', 'spectacol (stand-up, teatru)']])}
        ${sel('taxes.vatPayer', 'Plătitor de TVA', tx.vatPayer ?? true, [['true', 'da'], ['false', 'nu']])}
        ${n('taxes.vatRate', 'TVA %', tx.vatRate ?? 21, 'min="0" max="30"')}
        ${n('taxes.musicStampPct', 'Timbru %', tx.musicStampPct ?? 5, 'min="0" max="10" step="0.5"')}
        ${n('taxes.showTaxPct', 'Impozit pe spectacole implicit %', tx.showTaxPct ?? 2, 'min="0" max="20" step="0.1"')}
        ${sel('taxes.incomeRegime', 'Firma plătește', tx.incomeRegime ?? 'profit', [['profit', 'impozit pe profit'], ['micro', 'impozit pe venit (micro)'], ['none', 'nimic (calculez separat)']])}
        ${n('taxes.profitTaxPct', 'Impozit pe profit %', tx.profitTaxPct ?? 16, 'min="0" max="50"')}
        ${n('taxes.microTaxPct', 'Impozit micro %', tx.microTaxPct ?? 1, 'min="0" max="10" step="0.5"')}
        ${n('taxes.dividendTaxPct', 'Impozit pe dividende %', tx.dividendTaxPct ?? 16, 'min="0" max="50"')}
        <p>Orașele care au propria cotă pentru impozitul pe spectacole o folosesc pe aceea. Restul primesc cota de aici.</p>
      </div></div>
      <div class="tsec"><h4><span>${ICON.cal}</span>Calendar</h4><div class="tsgrid">
        <label>Prima zi posibilă<input type="date" data-s="@start" value="${T.start || ''}"></label>
        ${n('minDaysBetween', 'Minim zile între show-uri', s.minDaysBetween, 'min="1" max="30"')}
        ${sel('weekendsOnly', 'Doar vineri și sâmbătă', s.weekendsOnly, [['true', 'da'], ['false', 'nu, orice zi']])}
      </div></div>`;
  }

  /* ---------- events ---------- */
  function setPath(obj, path, v) {
    const ks = path.split('.');
    let o = obj;
    ks.slice(0, -1).forEach((k, i) => { if (o[k] === undefined) o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[k]; });
    o[ks.at(-1)] = v;
  }
  const numOrUndef = (v) => (v === '' || v === null ? undefined : Number(v));

  function wire(r) {
    $('#tname').onchange = (e) => { T.name = e.target.value.trim() || 'Turneul meu'; save(); saveBtn(); };
    $('#tprice').onchange = (e) => { T.settings.ticketPrice = e.target.value === '' ? null : Number(e.target.value); recompute(); };
    $('#treorder').onclick = () => {
      T.preserveOrder = false;
      T.stops = T.stops.map(({ day: _d, ...rest }) => rest);
      recompute();
    };
    $('#tpdf').onclick = () => { for (const p of $$('.tpanel')) p.hidden = false; print(); setTab(tab); };
    $('#tnew').onclick = () => { T = blank(); save(); window.LR.setRoute('tour', false); render(); };
    $('#tsave').onclick = () => saveTour();
    $('.tmobv', view).onclick = () => saveTour();
    $('.tmobs', view).onclick = () => shareTour();
    $('#tshare').onclick = () => shareTour();
    $('.ttabs').onclick = (e) => { const b = e.target.closest('[data-tt]'); if (b) setTab(b.dataset.tt); };

    const list = $('.stoplist');
    list.addEventListener('change', (e) => {
      const li = e.target.closest('[data-i]');
      if (!li) return;
      const i = Number(li.dataset.i);
      const st = T.stops[i];
      const f = e.target.dataset.f;
      if (f === 'monument') st.monument = e.target.checked || undefined;
      else if (f === 'day' || f === 'departFrom') st[f] = e.target.value || undefined;
      else if (f) st[f] = numOrUndef(e.target.value);
      else if (e.target.dataset.venue !== undefined) {
        st.venueId = e.target.value ? Number(e.target.value) : undefined;
        delete st.capacity;
      } else if (e.target.dataset.cost) {
        const k = Number(e.target.closest('[data-k]').dataset.k);
        st.costs[k][e.target.dataset.cost] = e.target.dataset.cost === 'amount' ? Number(e.target.value) || 0 : e.target.value;
      } else return;
      later();
    });
    list.addEventListener('click', (e) => {
      const li = e.target.closest('[data-i]');
      if (!li) return;
      const i = Number(li.dataset.i);
      if (e.target.closest('[data-del]')) return removeStop(i);
      if (e.target.closest('[data-det]')) {
        const b = e.target.closest('[data-det]');
        const open = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', String(open));
        $('.sdetails', li).hidden = !open;
        return;
      }
      if (e.target.closest('[data-addcost]')) { (T.stops[i].costs ||= []).push({ label: '', amount: 0 }); return render(); }
      if (e.target.closest('[data-delcost]')) { T.stops[i].costs.splice(Number(e.target.closest('[data-k]').dataset.k), 1); return later(); }
    });
    list.addEventListener('focusin', (e) => { if (e.target.dataset.venue !== undefined) fillVenues(e.target, r.stops[Number(e.target.closest('[data-i]').dataset.i)]); });
    list.addEventListener('mouseover', (e) => highlight(e.target.closest('[data-i]')?.dataset.i));
    list.addEventListener('mouseleave', () => highlight(null));

    const add = $('#taddq');
    attachAutocomplete(add, () => CITIES);
    $('#tadd').onsubmit = (e) => { e.preventDefault(); addCity(add.value); };
    for (const b of $$('[data-sugg]')) b.onclick = () => addCity(b.dataset.sugg);

    const set = $('[data-tp="set"]');
    set.addEventListener('change', (e) => {
      const p = e.target.dataset.s;
      if (!p) return;
      if (p === '@start') { T.start = e.target.value || null; return later(); }
      let v = e.target.value;
      if (e.target.type === 'number') v = numOrUndef(v);
      else if (v === 'true' || v === 'false') v = v === 'true';
      if (v === undefined) return;
      if (p.startsWith('vehicles.')) T.settings.vehicles = r.settings.vehicles.map((x) => ({ ...x }));
      if (p.startsWith('rooms.')) T.settings.rooms ||= { ...r.settings.rooms };
      if (p.startsWith('roomPrices.')) T.settings.roomPrices ||= { ...r.settings.roomPrices };
      setPath(T.settings, p, v);
      later();
    });
    set.addEventListener('click', (e) => {
      if (e.target.closest('[data-addveh]')) { T.settings.vehicles = [...r.settings.vehicles, { type: 'car', count: 1, lPer100: 7 }]; return recompute(); }
      const d = e.target.closest('[data-delveh]');
      if (d) { T.settings.vehicles = r.settings.vehicles.filter((_, k) => k !== Number(d.closest('[data-v]').dataset.v)); return recompute(); }
    });
    attachAutocomplete($('#thome'), () => CITIES, (v) => { T.settings.home = v; later(); });
  }

  function setTab(name) {
    tab = name;
    for (const b of $$('.ttabs [data-tt]')) b.setAttribute('aria-selected', String(b.dataset.tt === name));
    for (const p of $$('.tpanel')) p.hidden = p.dataset.tp !== name;
    if (name === 'route') map?.invalidateSize();
  }

  async function fillVenues(selEl, s) {
    if (selEl.dataset.loaded) return;
    selEl.dataset.loaded = '1';
    const q = new URLSearchParams({ city: s.city, kind: T.kind });
    if (T.performer) q.set('performer', T.performer);
    if (T.genre) q.set('genre', T.genre);
    const k = q.toString();
    try {
      const vs = (venueCache[k] ||= await api('/api/tour/venues?' + k));
      const cur = s.venue.id;
      const fit = { potrivită: 'mărime potrivită', mică: 'prea mică', mare: 'prea mare', necunoscut: '' };
      selEl.innerHTML = `<option value=""${cur ? '' : ' selected'}>Sala o aleg eu (fără sală)</option>` + vs.map((v) => `<option value="${v.id}"${v.id === cur ? ' selected' : ''}>${esc(v.name)}${v.capacity ? ` | ${nf(v.capacity)} locuri` : ''}${fit[v.fit] ? ` | ${fit[v.fit]}` : ''}${v.similarShows ? ` | ${v.similarShows} show-uri asemănătoare` : ''}</option>`).join('');
      if (cur && !vs.some((v) => v.id === cur)) selEl.insertAdjacentHTML('afterbegin', `<option value="${cur}" selected>${esc(s.venue.name)}</option>`);
    } catch {
      selEl.lastElementChild.textContent = 'nu am putut încărca sălile';
    }
  }

  function addCity(name) {
    const city = String(name || '').trim();
    if (!city) return;
    if (!T) T = blank();
    if (T.stops.length >= 20) return toast('Un turneu are cel mult 20 de orașe.');
    T.stops.push({ city });
    T.suggestions = (T.suggestions || []).filter((c) => c !== city);
    recompute();
  }

  function removeStop(i) {
    const gone = T.stops.splice(i, 1)[0];
    recompute();
    toast(`Am scos ${gone.city}.`, 'Anulează', () => { T.stops.splice(i, 0, gone); recompute(); });
  }

  /* ---------- saved tours ---------- */
  function saveBtn() {
    const ok = isSaved();
    const b = $('#tsave');
    if (b) {
      b.classList.toggle('done', ok);
      b.querySelector('span').textContent = ok ? 'Salvat' : T.savedId ? 'Salvează modificările' : 'Salvează';
    }
    const m = $('.tmobv', view);
    if (m) { m.classList.toggle('done', ok); m.querySelector('span').textContent = ok ? 'Salvat' : 'Salvează'; }
  }
  function summary() {
    const r = T.result;
    if (!r) return {};
    const days = r.stops.map((s) => s.day).filter(Boolean).sort();
    return { shows: r.totals.shows, km: r.totals.km, tickets: r.totals.tickets, profit: r.totals.profit, first: days[0] || null, last: days.at(-1) || null };
  }
  /** Saves to the account (asks to sign in first). Resolves to the saved id, or null. */
  async function saveTour(quiet) {
    if (!T?.stops.length) return null;
    if (!window.Account?.user) {
      window.Account.openLogin(() => saveTour(quiet));
      return null;
    }
    const b = $('#tsave');
    if (b) b.disabled = true;
    try {
      const r = await api('/api/tours', { id: T.savedId || undefined, name: T.name, performerName: T.result?.performer?.name || T.performerName, tour: body(), suggestions: T.suggestions, summary: summary() });
      T.savedId = r.id;
      T.savedSig = sig();
      T.foreign = false;
      save();
      window.LR.setRoute('tour', true, r.id);
      if (!quiet) toast('Turneul e salvat în contul tău.', 'Turneele mele', () => showView('tours'));
      $('.tforeign')?.remove();
      return r.id;
    } catch (e) {
      toast(e.message);
      return null;
    } finally {
      if (b) b.disabled = false;
      saveBtn();
    }
  }
  async function shareTour() {
    if (!window.Account?.user) return window.Account.openLogin(shareTour);
    const id = isSaved() ? T.savedId : await saveTour(true);
    if (!id) return;
    try {
      await api(`/api/tours/${encodeURIComponent(id)}/share`, { shared: true });
      const link = `${location.origin}/app/turneu/${id}`;
      let copied = false;
      try { await navigator.clipboard.writeText(link); copied = true; } catch { /* no clipboard: show the link */ }
      toast(copied ? 'Link copiat. Oricine îl are vede turneul (fără să-l poată schimba la tine).' : link);
    } catch (e) { toast(e.message); }
  }
  async function openSaved(id) {
    view.innerHTML = SK.tour();
    try {
      const s = await api('/api/tours/' + encodeURIComponent(id));
      T = {
        ...blank(),
        ...s.input,
        name: s.name,
        performerName: s.performerName,
        suggestions: s.suggestions || [],
        settings: s.input.settings || {},
        savedId: s.mine ? s.id : null,
        foreign: !s.mine,
        result: null,
      };
      tab = 'route';
      await recompute();
      if (s.mine) { T.savedSig = sig(); save(); saveBtn(); }
    } catch (e) {
      view.innerHTML = `<div class="tempty"><h2>Turneul nu se poate deschide</h2><p>${esc(e.message)}</p><p><a href="/app/turneu" data-go="tour">Deschide turneul tău</a></p></div>`;
      $('[data-go]', view).onclick = (ev) => { ev.preventDefault(); window.LR.setRoute('tour', false); T = load() || blank(); render(); };
    }
  }

  let toastEl = null;
  function toast(msg, action, fn) {
    toastEl?.remove();
    toastEl = document.createElement('div');
    toastEl.className = 'tundo';
    toastEl.setAttribute('role', 'status');
    toastEl.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
    if (action) toastEl.querySelector('button').onclick = () => { toastEl.remove(); fn(); };
    document.body.appendChild(toastEl);
    const me = toastEl;
    setTimeout(() => me.remove(), 6000);
  }

  /* ---------- map ---------- */
  let pins = [];
  function drawMap(r) {
    const el = $('#tourmap');
    if (!window.L) { el.innerHTML = '<p class="muted" style="padding:16px">Harta are nevoie de internet.</p>'; return; }
    map = L.map(el, { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>', maxZoom: 13, className: 'tiles color' }).addTo(map);
    const css = getComputedStyle(document.documentElement);
    const blue = css.getPropertyValue('--blue').trim();
    const ink = css.getPropertyValue('--ink').trim();
    const pts = [];
    pins = [];
    if (r.home.lat !== null) {
      L.circleMarker([r.home.lat, r.home.lng], { radius: 7, color: ink, fillColor: ink, fillOpacity: 1, weight: 2 }).bindTooltip(`Acasă: ${r.home.city}`).addTo(map);
      pts.push([r.home.lat, r.home.lng]);
    }
    r.stops.forEach((s, i) => {
      const lat = s.venue.lat ?? s.lat;
      const lng = s.venue.lng ?? s.lng;
      if (lat === null) return;
      const mk = L.marker([lat, lng], { icon: L.divIcon({ className: 'tpin', html: `<span>${i + 1}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }) })
        .bindTooltip(`${esc(s.city)} | ${dayShort(s.day)}`, { permanent: true, direction: 'right', offset: [14, 0], className: 'stop-label tlabel' })
        .addTo(map);      mk.on('click', () => {
        const li = $(`.stop[data-i="${i}"]`);
        if (!li) return;
        setTab('route');
        li.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
        highlight(String(i));
      });
      pins[i] = mk;
      pts.push([lat, lng]);
    });
    const line = r.routeShape?.length ? r.routeShape : pts.length > 1 ? [...pts, ...(r.home.lat !== null ? [pts[0]] : [])] : null;
    if (line) L.polyline(line, { color: blue, weight: 3, opacity: 0.8, dashArray: r.routeShape ? null : '6 8' }).addTo(map);
    if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30] });
    else if (pts.length) map.setView(pts[0], 9);
    else map.setView([45.9, 24.9], 6);
  }
  function highlight(i) {
    pins.forEach((p, k) => p?.getElement()?.classList.toggle('hl', String(k) === i));
    for (const li of $$('.stop')) li.classList.toggle('hl', li.dataset.i === i);
  }

  views.tour = (param) => {
    if (param && /^[A-Za-z0-9_-]{6,20}$/.test(param)) {
      if (T?.savedId === param && T.result) render();
      else openSaved(param);
      return;
    }
    if (!T) T = load() || blank();
    if (T.savedId) window.LR.setRoute('tour', true, T.savedId);
    if (T.stops.length && !T.result) recompute();
    else render();
    setTimeout(() => map?.invalidateSize(), 50);
  };

  window.Tour = { openFromPlan, loadCities, addCity, saveTour, get state() { return T; } };
})();
