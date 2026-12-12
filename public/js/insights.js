/* Artiștii mei, the artist page, Oportunități and Alerte. */
(function () {
  'use strict';
  const { $, $$, esc, nf, dec, pc, day, dayNoYear, api, SK, MONTHS_LONG } = window.LR;
  const A = window.Account;
  const COLORS = ['#0a6f50', '#6d28d9', '#c2410c', '#be185d', '#0a8fb0', '#8a5a00'];
  const ICON = {
    opps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
    alerts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
    roster: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  };
  const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
  const later = () => MONTHS_LONG[(new Date().getMonth() + 2) % 12];
  const planFor = (name) => window.Plan.submitAsk(`${name}, ${later()}, turneu de 4 orașe`);
  const notice = (msg) => `<div class="notice">${esc(msg)}</div>`;
  const pct0 = (x) => (x === null || x === undefined ? '—' : Math.round(x * 100) + '%');

  /* ======================= Artiștii mei ======================= */
  let picked = null;
  function delta(own, market, better, neutral) {
    if (own === null || own === undefined || !market) return '';
    const r = (own - market) / market;
    if (Math.abs(r) < 0.05) return '<em class="same">ca piața</em>';
    const good = better === 'up' ? r > 0 : r < 0;
    return `<em class="${neutral ? '' : good ? 'up' : 'down'}">${r > 0 ? '+' : '−'}${Math.round(Math.abs(r) * 100)}% față de piață</em>`;
  }
  function insightTiles(list) {
    if (list.length < 2) return '';
    const used = new Set();
    const best = (val, sample) => {
      const ok = list.filter((r) => val(r.profile) !== null && val(r.profile) !== undefined && sample(r.profile) >= 3).sort((a, b) => val(b.profile) - val(a.profile));
      const pick = ok.find((r) => !used.has(r.profile.key)) || ok[0];
      if (pick) used.add(pick.profile.key);
      return pick?.profile;
    };
    const tiles = [];
    const fast = best((p) => p.medianPerDay, (p) => p.speedSample);
    if (fast) tiles.push(['Vinde cel mai repede', fast.name, `~${dec(fast.medianPerDay)} bilete pe zi, mediană pe ${nf(fast.speedSample)} concerte.`]);
    const full = best((p) => p.medianFill, (p) => p.fillSample);
    if (full) tiles.push(['Umple sala cel mai bine', full.name, `${pct0(full.medianFill)} din locuri vândute${full.market.medianFill ? `, față de ${pct0(full.market.medianFill)} media genului` : ''}.`]);
    const act = best((p) => p.upcoming90, () => 3);
    if (act) tiles.push(['Cel mai activ', act.name, `${nf(act.upcoming90)} concerte anunțate în următoarele 90 de zile, în ${nf(act.cities)} orașe în total.`]);
    return `<div class="rins">${tiles.map(([k, n, p]) => `<div><span class="k">${esc(k)}</span><b>${esc(n)}</b><p>${esc(p)}</p></div>`).join('')}</div>`;
  }
  function rosterRow(r, i) {
    const p = r.profile;
    const own = r.claim === 'approved' ? '<span class="own">al tău</span>' : r.claim === 'pending' ? '<span class="own wait">cerere trimisă</span>' : '';
    const m = (label, val, d) => `<div class="am"><small>${label}</small><b>${val}</b>${d || ''}</div>`;
    return `<article class="arow2" style="--c:${COLORS[i % COLORS.length]}" data-key="${esc(p.key)}" data-rid="${esc(r.rosterId)}">
      <div class="aw"><span class="av">${esc(initials(p.name))}</span><div><h3>${esc(p.name)} ${own}</h3><span class="g">${esc(p.genre)}${p.type === 'trupă' ? ' | trupă de teatru' : ''}</span></div></div>
      ${m('Concerte în 6 luni', nf(p.past6m))}
      ${m('Anunțate', nf(p.upcoming90))}
      ${m('Public obișnuit', nf(p.typicalCapacity))}
      ${m('Bilet', p.medianPrice ? nf(p.medianPrice) + ' lei' : '—', delta(p.medianPrice, p.market.medianPrice, 'up', true))}
      ${m('Sală plină', pct0(p.medianFill), delta(p.medianFill, p.market.medianFill, 'up'))}
      <div class="anext">${p.nextShow ? `<small>Următorul concert</small><b>${esc(day(p.nextShow.day))}</b><span>${esc(p.nextShow.city)}</span>` : '<small>Niciun concert anunțat</small>'}</div>
      <div class="aact">
        ${!r.claim || r.claim === 'rejected' ? '<button type="button" class="btn mine" data-claim title="Cere să vezi și vânzările private ale artistului">E artistul meu</button>' : ''}
        <label class="cmpck"><input type="checkbox" data-cmp ${picked.has(p.key) ? 'checked' : ''}> Compară</label>
        <button type="button" class="btn" data-open>Fișa</button>
        <button type="button" class="btn primary" data-plan>Planifică</button>
        <button type="button" class="btn sq" data-del aria-label="Scoate ${esc(p.name)} din listă" title="Scoate din listă">${ICON.trash}</button>
      </div>
    </article>`;
  }
  function compare(list) {
    const sel = list.filter((r) => picked.has(r.profile.key));
    if (sel.length < 2) return list.length >= 2 ? '<p class="muted">Bifează „Compară” la cel puțin doi artiști.</p>' : '';
    const METRICS = [
      ['Concerte în ultimele 6 luni', 'cât de activ e', (p) => p.past6m, nf],
      ['Concerte anunțate în 90 de zile', 'ce urmează', (p) => p.upcoming90, nf],
      ['Public obișnuit (locuri)', 'mărimea sălilor în care cântă', (p) => p.typicalCapacity, nf],
      ['Sală plină (mediană)', 'cât de bine vinde', (p) => p.medianFill, pct0],
      ['Bilete vândute pe zi', 'cât de repede vinde', (p) => p.medianPerDay, dec],
      ['Preț bilet standard (lei)', 'cât plătește publicul', (p) => p.medianPrice, (v) => nf(v) + ' lei'],
    ];
    const color = (k) => COLORS[list.findIndex((r) => r.profile.key === k) % COLORS.length];
    const blocks = METRICS.map(([t, hint, val, fmt]) => {
      const vals = sel.map((r) => val(r.profile));
      if (vals.every((v) => v === null || v === undefined)) return '';
      const max = Math.max(...vals.filter((v) => v !== null && v !== undefined), 0) || 1;
      return `<h4>${esc(t)} <small>${esc(hint)}</small></h4>` + sel.map((r, i) => {
        const v = vals[i];
        return `<div class="cbar"><span>${esc(r.profile.name)}</span><i><em style="width:${v === null || v === undefined ? 0 : Math.max(2, (100 * v) / max)}%;background:${color(r.profile.key)}"></em></i><b>${v === null || v === undefined ? '—' : fmt(v)}</b></div>`;
      }).join('');
    }).join('');
    return `<div class="block"><h2>Unul lângă altul</h2><p class="lead">Fiecare bară e raportată la cel mai mare dintre artiștii aleși. Cifrele vin din concertele lor de pe site-urile de bilete.</p>${blocks}</div>`;
  }
  async function claim(key) {
    try { await api('/api/claims', { key }); } catch (x) { alert(x.message); }
  }
  A.screen('roster', 'artisti', 'Artiștii mei', 'user', async (el) => {
    el.innerHTML = `<div class="vhead"><span class="kick">Portofoliu</span><h1>Artiștii mei</h1><p>Artiștii pe care îi urmărești, puși unul lângă altul.</p></div>
      <div class="picker"><input id="apick" placeholder="Caută un artist după nume" aria-label="Caută un artist" autocomplete="off" maxlength="80"><ul id="alist" hidden></ul></div>
      <div id="rins"></div><div id="rgrid">${SK.cards(3)}</div><div id="rcmp"></div>`;
    let list = [];
    const draw = () => {
      if (picked === null) picked = new Set();
      if (!picked.size && list.length >= 2) for (const r of list.slice(0, 3)) picked.add(r.profile.key);
      $('#rins', el).innerHTML = insightTiles(list);
      $('#rgrid', el).innerHTML = list.length ? list.map(rosterRow).join('') : '<div class="empty"><h2>Niciun artist încă</h2><p>Caută un artist mai sus și adaugă-l în listă.</p></div>';
      $('#rcmp', el).innerHTML = compare(list);
    };
    const load = async () => {
      try { list = await api('/api/roster'); draw(); } catch (x) { $('#rgrid', el).innerHTML = notice(x.message); }
    };
    // search
    const inp = $('#apick', el);
    const ul = $('#alist', el);
    let t = null;
    let seq = 0;
    inp.addEventListener('input', () => {
      clearTimeout(t);
      const q = inp.value.trim();
      if (q.length < 2) { ul.hidden = true; return; }
      t = setTimeout(async () => {
        const my = ++seq;
        let hits = [];
        try { hits = await api('/api/performers?q=' + encodeURIComponent(q)); } catch { /* keep empty */ }
        if (my !== seq) return;
        ul.innerHTML = hits.length ? hits.map((h) => `<li><button type="button" data-add="${esc(h.key)}">${esc(h.name)} <small>${nf(h.shows)} ${h.shows === 1 ? 'eveniment' : 'evenimente'}${h.type === 'trupă' ? ' | trupă' : ''}</small></button></li>`).join('') : '<li class="muted">Niciun artist găsit.</li>';
        ul.hidden = false;
      }, 200);
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') ul.hidden = true; });
    inp.addEventListener('blur', () => setTimeout(() => (ul.hidden = true), 150));
    ul.addEventListener('mousedown', async (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      e.preventDefault();
      ul.hidden = true;
      inp.value = '';
      try { await api('/api/roster', { key: b.dataset.add }); } catch (x) { alert(x.message); return; }
      picked.add(b.dataset.add);
      await load();
      refreshBadge();
    });
    el.onclick = async (e) => {
      const row = e.target.closest('.arow2');
      if (!row) return;
      const key = row.dataset.key;
      const p = list.find((r) => r.profile.key === key)?.profile;
      if (e.target.closest('[data-claim]')) { await claim(key); return load(); }
      if (e.target.closest('[data-open]')) return window.LR.showView('artist', key);
      if (e.target.closest('[data-plan]')) return planFor(p.name);
      if (e.target.closest('[data-del]')) {
        await A.call('DELETE', '/api/roster/' + encodeURIComponent(row.dataset.rid));
        picked.delete(key);
        return load();
      }
    };
    el.onchange = (e) => {
      const c = e.target.closest('[data-cmp]');
      if (!c) return;
      const key = c.closest('.arow2').dataset.key;
      if (c.checked) picked.add(key); else picked.delete(key);
      $('#rcmp', el).innerHTML = compare(list);
    };
    await load();
  }, 'roster');

  /* ======================= Fișa artistului ======================= */
  function evRow(e, past) {
    const sold = e.fill === null ? '—' : `<span class="fbar"><i style="width:${Math.round(Math.min(1, e.fill) * 100)}%"></i></span>${pc(e.fill)}`;
    const fc = !past && e.forecast ? `<small class="fc">la ritmul de acum: ${pc(e.forecast.lo ?? e.forecast.fill)}–${pc(e.forecast.hi ?? e.forecast.fill)}</small>` : '';
    return `<tr><td class="mono">${esc(day(e.day))}</td><td><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.city)}</a><small>${esc(e.venue || '')}${e.capacity ? ' | ' + nf(e.capacity) + ' locuri' : ''}</small></td><td>${e.priceFrom ? nf(e.priceFrom) + ' lei' : '—'}</td><td>${sold}${fc}</td>`
      + (past ? '<td></td>' : `<td>${e.perDay === null ? '—' : dec(e.perDay)}</td><td>${e.soldOut ? '<span class="tag">sold out</span> ' : ''}<a class="plat" href="${esc(e.url)}" target="_blank" rel="noopener">${e.platforms > 1 ? `pe ${e.platforms} site-uri` : 'bilete'}</a></td>`) + '</tr>';
  }
  function liveBlocks(L, key) {
    if (!L || !L.available) return '';
    let h = '';
    if (L.social.length) {
      const max = Math.max(...L.social.map((s) => s.value));
      h += `<div class="block"><h2>Audiența pe rețele</h2><p class="lead">Urmăritori pe fiecare platformă${L.socialUpdatedAt ? ', actualizat ' + esc(day(L.socialUpdatedAt)) : ''}.</p>${L.social.map((s) => `<div class="cbar"><span>${esc(s.platform)}</span><i><em style="width:${Math.max(2, (100 * s.value) / max)}%"></em></i><b>${nf(s.value)}</b></div>`).join('')}</div>`;
    }
    if (L.curve.length) {
      h += `<div class="block"><h2>Cum se vând biletele</h2><p class="lead">Cât din biletele finale erau vândute cu N zile înainte de concert (mediană pe ${nf(L.curveShows)} concerte măsurate). Spune când trebuie să înceapă promovarea.</p><div class="curve">${L.curve.map((c) => `<div><span class="cv"><i style="height:${Math.round(c.share * 100)}%"></i></span><b>${pc(c.share)}</b><small>${c.days === 1 ? 'cu o zi' : `cu ${c.days} zile`}${c.perDay !== null ? `<br>${dec(c.perDay)}/zi` : ''}</small></div>`).join('')}</div></div>`;
    }
    if (L.priceWeeks.length >= 3) {
      const ps = L.priceWeeks.map((w) => w.price);
      const lo = Math.min(...ps);
      const hi = Math.max(...ps);
      const pts = L.priceWeeks.map((w, i) => `${Math.round((i / (ps.length - 1)) * 580 + 10)},${Math.round(125 - ((w.price - lo) / (hi - lo || 1)) * 105)}`).join(' ');
      h += `<div class="block"><h2>Prețul în timp</h2><p class="lead">Cel mai ieftin bilet pe săptămână, mediană pe concertele artistului (ultimele 26 de săptămâni): de la ${nf(ps[0])} la ${nf(ps.at(-1))} lei.</p><svg class="spark" viewBox="0 0 600 140" role="img" aria-label="Prețul pe săptămâni"><polyline points="${pts}" fill="none" stroke="var(--blue)" stroke-width="3" stroke-linejoin="round"/><text x="10" y="138">${esc(dayNoYear(L.priceWeeks[0].week))}</text><text x="590" y="138" text-anchor="end">${esc(dayNoYear(L.priceWeeks.at(-1).week))}</text></svg></div>`;
    }
    const ps = L.privateSales;
    if (ps && ps.kpis && ps.kpis.tickets > 0) {
      const k = ps.kpis;
      h += `<div class="block"><h2>Vânzările artistului</h2><p class="lead">Din sistemul de ticketing, doar pentru tine.</p><div class="pstats light">${[['Bilete', nf(k.tickets)], ['Cumpărători', nf(k.buyers)], ['Evenimente', nf(k.events)], ['Bilete / eveniment', nf(k.perEvent)], ['Preț mediu', nf(k.avgPrice) + ' lei'], ['Sală plină', ps.sellThroughPct === null ? '—' : Math.round(ps.sellThroughPct) + '%']].map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>`
        + (ps.topCities.length ? `<h4>Unde sunt cumpărătorii</h4>${ps.topCities.map((c) => `<div class="crow"><span>${esc(c.city)}</span><b>${nf(c.tickets)} bilete | ${nf(c.buyers)} cumpărători</b></div>`).join('')}` : '') + '</div>';
    } else if (L.owns === false) {
      h += `<div class="block lockb"><h2>Vânzările artistului</h2><p>Bilete, cumpărători și orașe exacte apar după ce confirmăm că artistul e al tău.</p><button type="button" class="btn mine" data-pclaim="${esc(key)}">E artistul meu</button></div>`;
    }
    return h;
  }
  A.screen('artist', 'artist', 'Artiștii mei', null, async (el, key) => {
    if (!key) return window.LR.showView('roster');
    el.innerHTML = SK.band() + SK.tiles(6, true) + SK.cards(2);
    let p;
    try { p = await api('/api/artist?id=' + encodeURIComponent(key)); } catch (x) { el.innerHTML = notice(x.message); return; }
    document.title = `${p.name} | LiRa`;
    const sub = [p.genre, p.cities ? `cântă în ${nf(p.cities)} orașe` : '', p.lastShow ? `ultimul concert: ${p.lastShow.city}, ${day(p.lastShow.day)}` : ''].filter(Boolean).join(' | ');
    const st = (label, val, note, neon) => `<div><small>${label}</small><b${neon ? ' class="n"' : ''}>${val}</b>${note ? `<span>${note}</span>` : ''}</div>`;
    el.innerHTML = `<div class="night phero">
        <button type="button" class="back" data-back>← ${A.user ? 'Înapoi la Artiștii mei' : 'Înapoi'}</button>
        <h1>${esc(p.name)}</h1><p>${esc(sub)}</p>
        <div class="pact">${p.onList ? '' : '<button type="button" class="btn ghost" data-padd>Adaugă în Artiștii mei</button>'}<button type="button" class="btn neon" data-pplan>Planifică turneu</button></div>
        <div class="pstats">
          ${st('Concerte, 6 luni', nf(p.past6m))}
          ${st('Anunțate', nf(p.upcoming), `${nf(p.upcoming90)} în 90 de zile`)}
          ${st('Public obișnuit', nf(p.typicalCapacity), p.capacitySample ? `din ${nf(p.capacitySample)} săli` : '')}
          ${st('Preț bilet', p.medianPrice ? nf(p.medianPrice) + ' lei' : '—', p.market.medianPrice ? `media genului: ${nf(p.market.medianPrice)} lei` : '')}
          ${st('Sală plină', pct0(p.medianFill), p.market.medianFill ? `media genului: ${pct0(p.market.medianFill)}` : '', true)}
          ${st('Bilete pe zi', p.medianPerDay === null ? '—' : dec(p.medianPerDay), p.speedSample ? `mediană, ${nf(p.speedSample)} concerte` : '')}
        </div>
      </div>
      <div class="block"><h2>Concerte anunțate</h2><p class="lead">Unde se vând biletele și cât s-a vândut până acum. Linkurile duc direct la evenimente.</p>
        ${p.upcomingList.length ? `<div class="tscroll"><table class="ptab"><thead><tr><th>Data</th><th>Oraș și sală</th><th>Preț de la</th><th>Vândut până acum</th><th>Bilete/zi</th><th>Bilete pe</th></tr></thead><tbody>${p.upcomingList.map((e) => evRow(e, false)).join('')}</tbody></table></div>` : '<p class="muted">Niciun concert anunțat.</p>'}</div>
      <div class="block"><h2>Ultimele 6 luni</h2><p class="lead">Cât de plină a fost sala la final, unde avem măsurători.</p>
        ${p.pastList.length ? `<div class="tscroll"><table class="ptab"><thead><tr><th>Data</th><th>Oraș și sală</th><th>Preț de la</th><th>Sală plină</th><th></th></tr></thead><tbody>${p.pastList.map((e) => evRow(e, true)).join('')}</tbody></table></div>` : '<p class="muted">Niciun concert în ultimele 6 luni.</p>'}</div>
      <div id="plive"></div>
      ${p.topCities.length ? `<div class="block"><h2>Unde cântă cel mai des</h2><div class="chips2">${p.topCities.map((c) => `<span>${esc(c.city)} <b>${nf(c.n)}</b></span>`).join('')}</div></div>` : ''}`;
    el.onclick = async (e) => {
      if (e.target.closest('[data-back]')) return window.LR.showView(A.user ? 'roster' : 'plan');
      if (e.target.closest('[data-pplan]')) return planFor(p.name);
      if (e.target.closest('[data-padd]')) {
        const add = async () => { try { await api('/api/roster', { key }); refreshBadge(); window.LR.views.artist(key); } catch (x) { alert(x.message); } };
        return A.user ? add() : A.openLogin(add);
      }
      const c = e.target.closest('[data-pclaim]');
      if (c) {
        if (!A.user) return A.openLogin(() => window.LR.views.artist(key));
        c.disabled = true;
        await claim(key);
        c.textContent = 'Cerere trimisă';
      }
    };
    try {
      const L = await api('/api/artist/live?id=' + encodeURIComponent(key));
      if (location.pathname.endsWith('/' + encodeURIComponent(key))) $('#plive', el).innerHTML = liveBlocks(L, key);
    } catch { /* the page stands without it */ }
  }, 'roster');

  /* ======================= Oportunități ======================= */
  const F = { genre: '', city: '', tab: 'where' };
  let O = null;
  const times = (a, b) => { const r = a / b; return r >= 1.95 ? `de ${Math.round(r)} ori` : `cu ${Math.round((r - 1) * 100)}%`; };
  const rank = (i) => `<span class="orank">${String(i + 1).padStart(2, '0')}</span>`;
  const metric = (cls, big, small, bar) => `<div class="omet ${cls}"><b>${big}</b><small>${small}</small><span class="mbar"><i style="width:${Math.max(0, Math.min(100, bar))}%"></i></span></div>`;
  function oppList() {
    const o = O;
    const ev = (e) => `<h3><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a></h3><p class="iwhere">${esc(e.city)} | ${esc(dayNoYear(e.day))}${e.venue ? ' | ' + esc(e.venue) : ''}</p>`;
    if (F.tab === 'where') {
      const g = o.gaps.slice(0, 12);
      return '<p class="olead">Aici sălile s-au umplut bine, iar în următoarele două luni s-a anunțat puțin. Un concert nou are public și puțină concurență.</p>'
        + (g.length ? g.map((x, i) => `<article class="oitem">${rank(i)}<div><h3>${esc(x.city)} | <span class="gn">${esc(x.genre)}</span></h3><p>Ultimele ${nf(x.past)} concerte s-au umplut în medie ${pc(x.fill)}. Pentru următoarele 60 de zile ${x.ahead === 0 ? 'nu e anunțat niciunul' : x.ahead === 1 ? 'e anunțat unul singur' : `sunt anunțate ${x.ahead}`}.</p><div class="ochips"><span class="hot">${nf(x.past)} concerte comparabile</span><span>${x.ahead === 0 ? 'zero concurență anunțată' : x.ahead === 1 ? 'unul anunțat în 60 de zile' : `${x.ahead} anunțate în 60 de zile`}</span>${window.LR.evidence(x.evidence, `${x.genre} în ${x.city}`)}</div></div>${metric('pos', pc(x.fill), 'umplere medie', x.fill * 100)}<button type="button" class="btn primary" data-here="${esc(`concert ${x.genre.split(' / ')[0]} în ${x.city}, ${later()}`)}">Planifică aici</button></article>`).join('')
          : '<p class="muted">Pentru filtrele alese nu iese niciun loc clar.</p>');
    }
    if (F.tab === 'hot') {
      return '<p class="olead">Concertele care vând cele mai multe bilete pe zi, acum.</p>'
        + (o.hot.length ? o.hot.map((e, i) => `<article class="oitem">${rank(i)}<div>${ev(e)}<div class="ochips">${e.fill !== null ? `<span class="hot">sala ${pc(e.fill)} plină</span>` : ''}${e.etaDays !== null ? `<span>${e.etaDays < 2 ? 'sold out în sub 2 zile' : `sold out în ~${nf(e.etaDays)} zile`}</span>` : ''}${e.price ? `<span>de la ${nf(e.price)} lei</span>` : ''}</div></div>${metric('pos', nf(e.perDay), 'bilete pe zi', (e.fill ?? 0) * 100)}<span></span></article>`).join('') : '<p class="muted">Nimic pentru filtrele alese.</p>');
    }
    if (F.tab === 'risk') {
      return '<p class="olead">Concerte din următoarele trei săptămâni care n-au vândut nici jumătate din sală. Dacă e al tău, acum e momentul să-l promovezi.</p>'
        + (o.atRisk.length ? o.atRisk.map((e, i) => `<article class="oitem">${rank(i)}<div>${ev(e)}<div class="ochips"><span class="warn">${e.daysTo <= 1 ? 'mai e o zi' : `mai sunt ${e.daysTo} zile`}</span>${e.price ? `<span>de la ${nf(e.price)} lei</span>` : ''}</div></div>${metric('neg', pc(e.fill), 'din sală vândut', e.fill * 100)}<span></span></article>`).join('') : '<p class="muted">Niciun concert în pericol pentru filtrele alese.</p>');
    }
    const col = (list, cheap) => (list.length ? list.slice(0, 8).map((e, i) => `<article class="oitem small">${rank(i)}<div>${ev(e)}<p>${times(cheap ? e.cohortMedian : e.price, cheap ? e.price : e.cohortMedian)} mai ${cheap ? 'ieftin' : 'scump'} decât se cere de obicei la ${esc(e.genre || 'concerte')} în ${esc(e.city)} (${nf(e.cohortMedian)} lei, din ${nf(e.cohort)} concerte).</p></div>${metric(cheap ? 'pos' : 'amb', nf(e.price) + ' lei', `față de ${nf(e.cohortMedian)} lei`, cheap ? e.index : 100)}</article>`).join('') : '<p class="muted">Nimic.</p>');
    return '<p class="olead">Concerte cu bilete mult mai ieftine sau mult mai scumpe decât de obicei, pentru același gen și același oraș.</p>'
      + `<div class="ocols"><div><h4>Mult mai ieftine decât de obicei</h4>${col(o.underpriced, true)}</div><div><h4>Mult mai scumpe decât de obicei</h4>${col(o.overpriced, false)}</div></div>`;
  }
  function drawOpps(el) {
    const o = O;
    const tiles = [['where', 'Unde ar merge un concert', o.gaps.length, 'Săli pline, puțină concurență'], ['hot', 'Ce se vinde bine acum', o.hot.length, 'Cele mai multe bilete pe zi'], ['risk', 'Concerte care se vând greu', o.atRisk.length, 'Sub jumătate din sală, aproape de dată'], ['price', 'Prețuri ieșite din comun', o.underpriced.length + o.overpriced.length, 'Mult sub sau peste piață']];
    $('#obody', el).innerHTML = `<div class="otiles" role="tablist">${tiles.map(([k, t, n, d]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${F.tab === k}"><b>${nf(n)}</b><span>${t}</span><small>${d}</small></button>`).join('')}</div><div class="olist">${oppList()}</div>`;
  }
  A.screen('opps', 'oportunitati', 'Oportunități', null, async (el) => {
    el.innerHTML = `<div class="ohead"><div><h1>Oportunități</h1><p>Ce se întâmplă acum pe piața concertelor, în patru întrebări.</p></div><div class="ofilters"><label>Gen<select id="ofg"><option value="">toate genurile</option></select></label><label>Oraș<select id="ofc"><option value="">toate orașele</option></select></label></div></div><div id="obody">${SK.tiles(4) + SK.cards(3)}</div>`;
    const load = async () => {
      try {
        O = await api(`/api/opportunities?genre=${encodeURIComponent(F.genre)}&city=${encodeURIComponent(F.city)}`);
      } catch (x) { $('#obody', el).innerHTML = notice(x.message); return; }
      const g = $('#ofg', el);
      const c = $('#ofc', el);
      if (g.options.length === 1) {
        g.insertAdjacentHTML('beforeend', O.filters.genres.map((x) => `<option value="${esc(x.key)}">${esc(x.label)}</option>`).join(''));
        c.insertAdjacentHTML('beforeend', O.filters.cities.map((x) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join(''));
      }
      g.value = F.genre;
      c.value = F.city;
      drawOpps(el);
    };
    el.onchange = (e) => {
      if (e.target.id === 'ofg') F.genre = e.target.value;
      else if (e.target.id === 'ofc') F.city = e.target.value;
      else return;
      $('#obody', el).innerHTML = SK.tiles(4) + SK.cards(3);
      load();
    };
    el.onclick = (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { F.tab = t.dataset.tab; drawOpps(el); return; }
      const h = e.target.closest('[data-here]');
      if (h) window.Plan.submitAsk(h.dataset.here);
    };
    await load();
  }, 'opps');

  /* ======================= Alerte ======================= */
  const SEV = { high: ['important', '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'], medium: ['de urmărit', '<path d="M12 19V6M6 11l6-6 6 6"/>'], info: ['informare', '<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8v.5"/>'] };
  const hm = (iso) => new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
  const localDay = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let unread = 0;
  function setUnread(n) {
    unread = n;
    A.setBadge('alerts', n);
  }
  async function refreshBadge() {
    if (!A.user) return setUnread(0);
    try { setUnread((await api('/api/alerts/count')).unread); } catch { /* next time */ }
  }
  A.screen('alerts', 'alerte', 'Alerte', 'user', async (el) => {
    el.innerHTML = SK.band() + SK.tiles(4) + SK.cards(3);
    let d;
    try { d = await api('/api/alerts'); } catch (x) { el.innerHTML = notice(x.message); return; }
    setUnread(d.unread);
    window.__aobs?.disconnect();
    if (!d.alerts.length) {
      el.innerHTML = '<div class="ohead"><div><h1>Alerte</h1></div></div><div class="empty"><h2>Nicio alertă</h2><p>Adaugă un artist în „Artiștii mei” și te anunțăm când apare un concert concurent, când un concert de-al lui se vinde greu sau aproape s-a umplut.</p><button type="button" class="btn primary" data-go-roster>Artiștii mei</button></div>';
      el.onclick = (e) => { if (e.target.closest('[data-go-roster]')) window.LR.showView('roster'); };
      return;
    }
    const n = (s) => d.alerts.filter((a) => a.severity === s).length;
    const groups = new Map();
    for (const a of d.alerts) { const k = localDay(a.createdAt); groups.set(k, [...(groups.get(k) || []), a]); }
    el.innerHTML = `<div class="ohead"><div><h1>Alerte</h1><p>Ce s-a schimbat pentru artiștii tăi. Fiecare alertă apare o singură dată.</p></div>${d.unread ? `<button type="button" class="btn" id="aread">Marchează toate ca citite (${d.unread})</button>` : ''}</div>
      <div class="asum"><div class="u"><b>${nf(d.unread)}</b>necitite</div><div class="h"><b>${nf(n('high'))}</b>importante</div><div class="m"><b>${nf(n('medium'))}</b>de urmărit</div><div><b>${nf(n('info'))}</b>informări</div></div>
      ${[...groups].map(([k, list]) => `<section class="agroup"><h3>${esc(day(k))}<small>${list.length} ${list.length === 1 ? 'alertă' : 'alerte'}</small></h3><div>${list.map((a) => `
        <article class="arow ${a.readAt ? 'read' : 'unread'}" data-id="${esc(a.id)}">
          <span class="aic ${a.severity}" title="${SEV[a.severity][0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SEV[a.severity][1]}</svg></span>
          <div><div class="at">${esc(a.title)}</div><div class="ab">${esc(a.body)}</div><div class="meta"><span class="who" data-artist="${esc(a.artistKey)}">${esc(a.artistName)}</span>${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">Vezi evenimentul →</a>` : ''}</div></div>
          <time class="mono">${esc(hm(a.createdAt))}</time>
        </article>`).join('')}</div></section>`).join('')}`;
    const markDone = (ids) => {
      for (const id of ids) { const r = el.querySelector(`.arow[data-id="${CSS.escape(id)}"]`); if (r) { r.classList.remove('unread'); r.classList.add('read', 'justread'); } }
      const left = Math.max(0, unread - ids.length);
      setUnread(left);
      const u = $('.asum .u b', el);
      if (u) u.textContent = nf(left);
      const b = $('#aread', el);
      if (b) { if (left) b.textContent = `Marchează toate ca citite (${left})`; else b.remove(); }
    };
    el.onclick = async (e) => {
      if (e.target.closest('#aread')) { await api('/api/alerts/read', {}); return window.LR.views.alerts(); }
      const w = e.target.closest('[data-artist]');
      if (w) window.LR.showView('artist', w.dataset.artist);
    };
    // Auto-read: 500 ms at half visible, or scrolled past the top; sent in one batch.
    const pending = new Set();
    const timers = new Map();
    const seen = new Set();
    let flush = null;
    const mark = (id) => {
      if (pending.has(id)) return;
      pending.add(id);
      obs.unobserve(el.querySelector(`.arow[data-id="${CSS.escape(id)}"]`));
      flush ??= setTimeout(async () => {
        const ids = [...pending];
        pending.clear();
        flush = null;
        try { await api('/api/alerts/read', { ids }); markDone(ids); } catch { /* left unread */ }
      }, 500);
    };
    const obs = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const id = en.target.dataset.id;
        if (en.intersectionRatio >= 0.5) {
          seen.add(id);
          if (!timers.has(id)) timers.set(id, setTimeout(() => mark(id), 500));
        } else {
          clearTimeout(timers.get(id));
          timers.delete(id);
          const top = en.rootBounds ? en.rootBounds.top : 0;
          if (seen.has(id) && !en.isIntersecting && en.boundingClientRect.bottom <= top + 1) mark(id);
        }
      }
    }, { threshold: [0, 0.5, 1] });
    window.__aobs = obs;
    for (const r of $$('.arow.unread', el)) obs.observe(r);
  }, 'alerts');

  A.addTab({ slot: 'market', view: 'opps', label: 'Oportunități', icon: ICON.opps });
  A.addTab({ slot: 'market', view: 'alerts', label: 'Alerte', icon: ICON.alerts, need: 'user', badge: true });
  A.addTab({ slot: 'folio', view: 'roster', label: 'Artiștii mei', icon: ICON.roster, need: 'user', order: 1 });
  A.onChange(() => refreshBadge());
  setInterval(refreshBadge, 120_000);
  window.Insights = { refreshBadge };
})();
