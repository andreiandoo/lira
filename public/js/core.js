/* LiRa shell: helpers, routing, skeletons, the sources drawer, tooltips and autocomplete. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const nf = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : Math.round(n).toLocaleString('ro-RO'));
  const dec = (n, d = 1) => (n === null || n === undefined ? '—' : String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ','));
  const lei = (n) => nf(n) + ' lei';
  const pc = (x) => (x === null || x === undefined ? '—' : Math.round(x * 100) + '%');
  const MONTHS = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'noi', 'dec'];
  const MONTHS_LONG = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
  const WD = ['dum', 'lun', 'mar', 'mie', 'joi', 'vin', 'sâm'];
  const parts = (d) => d.split('-').map(Number);
  const wd = (d) => { const [y, m, dd] = parts(d); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); };
  const day = (d) => { if (!d) return '—'; const [y, m, dd] = parts(d); return `${dd} ${MONTHS[m - 1]} ${y}`; };
  const dayShort = (d) => { if (!d) return '—'; const [, m, dd] = parts(d); return `${WD[wd(d)]} ${dd} ${MONTHS[m - 1]}`; };
  const dayNoYear = (d) => { if (!d) return '—'; const [, m, dd] = parts(d); return `${dd} ${MONTHS[m - 1]}`; };
  const monthName = (ym) => { const [y, m] = parts(ym); return `${MONTHS_LONG[m - 1]} ${y}`; };
  const addDays = (d, n) => { const [y, m, dd] = parts(d); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** JSON API call; errors carry the server's own (safe) message. */
  async function api(path, body) {
    const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data = null;
    try { data = await r.json(); } catch { /* not JSON */ }
    if (!r.ok) throw new Error((data && data.error) || 'serverul a răspuns ' + r.status);
    return data;
  }

  const SK = {
    band: () => '<div class="vhead skband"><div><span class="sk sk-h1"></span><span class="sk sk-p"></span></div></div>',
    tiles: (n = 4, six = false) => `<div class="sk-tiles${six ? ' six' : ''}">${'<span class="sk sk-tile"></span>'.repeat(n)}</div>`,
    cards: (n = 3) => `<div class="sk-cards">${'<div class="sk-card"><span class="sk sk-t"></span><span class="sk sk-s"></span><span class="sk sk-s w60"></span><span class="sk sk-blk"></span></div>'.repeat(n)}</div>`,
    plan: () => '<div class="rtop"><div class="rsum"><span class="sk sk-s w40 dk"></span><span class="sk sk-h1 dk"></span><span class="sk sk-s dk"></span><span class="sk sk-blk dk"></span><span class="sk sk-blk dk"></span><span class="sk sk-blk dk"></span></div><div class="rmap"><span class="sk sk-map"></span></div></div>',
    tour: () => SK.band() + SK.tiles(6, true) + '<div class="sk-two"><div class="sk-cards">' + '<div class="sk-card"><span class="sk sk-t"></span><span class="sk sk-s"></span><span class="sk sk-blk"></span></div>'.repeat(3) + '</div><span class="sk sk-map"></span></div>',
  };

  /* ---------- routing ---------- */
  const SLUG = { plan: '', tour: 'turneu', prec: 'precizie' };
  const VIEW_OF = { turneu: 'tour', precizie: 'prec' };
  const TITLES = { plan: 'Planifică', tour: 'Turneu', prec: 'Cât de bine estimăm' };
  /** Which sidebar tab is lit for a screen without its own tab (an artist page lights "Artiștii mei"). */
  const TAB_OF = {};
  const views = {};
  let routing = false;
  let current = 'plan';
  /** Lights the sidebar tab of the screen on show (also after tabs are redrawn). */
  function light() {
    const lit = TAB_OF[current] || current;
    for (const b of $$('.tabs button')) {
      if (b.dataset.view === lit) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
  }
  /** Screens added by other modules; the <section id="view-<name>"> is created when missing. */
  function addView(name, slug, title, tab) {
    SLUG[name] = slug;
    VIEW_OF[slug] = name;
    TITLES[name] = title;
    if (tab) TAB_OF[name] = tab;
    if (!document.getElementById('view-' + name)) {
      const s = document.createElement('section');
      s.id = 'view-' + name;
      s.hidden = true;
      $('main').appendChild(s);
    }
  }
  function setRoute(name, replace, param) {
    const u = '/app' + (SLUG[name] ? '/' + SLUG[name] : '') + (param ? '/' + encodeURIComponent(param) : '');
    if (location.pathname !== u) history[replace ? 'replaceState' : 'pushState']({}, '', u);
  }
  function showView(name, param) {
    if (!TITLES[name]) name = 'plan';
    for (const v of Object.keys(TITLES)) { const el = $('#view-' + v); if (el) el.hidden = v !== name; }
    current = name;
    light();
    document.title = `${TITLES[name]} | LiRa`;
    document.body.classList.toggle('plan-empty', name === 'plan' && !$('#out').children.length);
    if (!routing) setRoute(name, false, param);
    if (views[name]) views[name](param);
    window.scrollTo({ top: 0 });
  }
  function routeFromUrl() {
    const [seg, param] = location.pathname.replace(/^\/app\/?/, '').split('/').filter(Boolean);
    routing = true;
    try { showView(VIEW_OF[seg] || 'plan', param ? decodeURIComponent(param) : undefined); } finally { routing = false; }
  }
  addEventListener('popstate', routeFromUrl);

  /* ---------- sources drawer ("De unde vine") ---------- */
  let EV = {};
  const plural = (n) => `${nf(n)} ${n === 1 ? 'spectacol' : 'spectacole'}`;
  function evidence(ids, label = 'De unde vine') {
    const ok = (ids || []).filter((id) => EV[id]);
    if (!ok.length) return '';
    return `<button type="button" class="srcbtn" data-src="${ok.join(',')}" data-label="${esc(label)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>${plural(ok.length)}</button>`;
  }
  const KINDS = { concert: 'concert', standup: 'stand-up', theater: 'teatru', festival: 'festival', other: 'alt eveniment' };
  function evCard(id) {
    const e = EV[id];
    const tags = [`<span>${esc(KINDS[e.kind] || e.kind || '')}</span>`];
    tags.push(e.perDay !== null && e.perDay !== undefined ? `<span>${dec(e.perDay)} bilete pe zi</span>` : '<span>fără vânzări măsurate</span>');
    if (e.fill !== null && e.fill !== undefined) tags.push(`<span data-tip="${esc(e.fillMethod || '')}">ocupare ${pc(e.fill)}</span>`);
    if (e.soldOut) tags.push('<span class="so">sold out</span>');
    return `<article class="evc"><a class="evt" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a><div class="evm"><span>${esc(e.city)}</span><span>${day(e.day)}</span>${e.venue ? `<span>${esc(e.venue)}</span>` : ''}</div><div class="evs">${tags.join('')}</div></article>`;
  }
  let dlg;
  function drawer() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'srcdlg';
    dlg.setAttribute('aria-labelledby', 'srct');
    dlg.innerHTML = '<div class="sdh"><div><h3 id="srct"></h3><small id="srcn"></small></div><button type="button" class="srcx" id="srcx" aria-label="Închide">×</button></div><input id="srcq" placeholder="Caută după titlu, oraș sau sală" autocomplete="off" aria-label="Caută în listă"><div id="srclist"></div>';
    document.body.appendChild(dlg);
    $('#srcx', dlg).onclick = () => dlg.close();
    dlg.addEventListener('click', (e) => e.target === dlg && dlg.close());
    return dlg;
  }
  function openSources(ids, label) {
    const d = drawer();
    const PAGE = 40;
    $('#srct', d).textContent = label;
    $('#srcn', d).textContent = plural(ids.length) + (ids.length > PAGE ? ', le arătăm câte 40' : '');
    const q = $('#srcq', d);
    q.value = '';
    q.hidden = ids.length < 10;
    const list = $('#srclist', d);
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const hits = ids.filter((id) => !t || `${EV[id].title} ${EV[id].city} ${EV[id].venue || ''}`.toLowerCase().includes(t));
      let shown = 0;
      list.innerHTML = '';
      const more = () => {
        list.querySelector('.srcmore')?.remove();
        list.insertAdjacentHTML('beforeend', hits.slice(shown, shown + PAGE).map(evCard).join(''));
        shown += PAGE;
        if (shown < hits.length) {
          const left = hits.length - shown;
          const b = document.createElement('button');
          b.className = 'srcmore';
          b.type = 'button';
          b.textContent = `Arată încă ${Math.min(PAGE, left)} (mai sunt ${nf(left)})`;
          b.onclick = more;
          list.appendChild(b);
        }
      };
      if (!hits.length) list.innerHTML = '<p class="muted small">Niciun spectacol nu se potrivește.</p>';
      else more();
    };
    q.oninput = draw;
    draw();
    d.showModal();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.srcbtn');
    if (!b) return;
    openSources(b.dataset.src.split(',').filter((id) => EV[id]), b.dataset.label);
  });

  /* ---------- tooltip ---------- */
  const tip = document.createElement('div');
  tip.className = 'ftip';
  tip.hidden = true;
  document.body.appendChild(tip);
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest('[data-tip]');
    if (!t) return (tip.hidden = true);
    tip.textContent = t.dataset.tip;
    tip.hidden = false;
  });
  document.addEventListener('mousemove', (e) => {
    if (tip.hidden) return;
    const w = tip.offsetWidth;
    tip.style.left = (e.clientX + 14 + w > innerWidth - 8 ? e.clientX - w - 14 : e.clientX + 14) + 'px';
    tip.style.top = Math.max(8, e.clientY - 42) + 'px';
  });
  addEventListener('scroll', () => (tip.hidden = true), { capture: true, passive: true });

  /* ---------- autocomplete for inputs with data-ac (list of names) ---------- */
  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  let pop = null;
  function closePop() { pop?.remove(); pop = null; }
  function attachAutocomplete(input, getList, onPick) {
    let sel = -1;
    let items = [];
    const render = () => {
      const t = fold(input.value.trim());
      items = t ? getList().filter((n) => fold(n).includes(t)).sort((a, b) => Number(fold(b).startsWith(t)) - Number(fold(a).startsWith(t)) || a.localeCompare(b, 'ro')).slice(0, 8) : [];
      closePop();
      if (!items.length || (items.length === 1 && fold(items[0]) === t)) return;
      pop = document.createElement('div');
      pop.className = 'acpop';
      pop.setAttribute('role', 'listbox');
      const r = input.getBoundingClientRect();
      Object.assign(pop.style, { left: r.left + 'px', top: r.bottom + 6 + 'px', width: Math.max(220, r.width) + 'px' });
      pop.innerHTML = items.map((n, i) => {
        const k = fold(n).indexOf(t);
        const h = k < 0 ? esc(n) : esc(n.slice(0, k)) + '<mark>' + esc(n.slice(k, k + t.length)) + '</mark>' + esc(n.slice(k + t.length));
        return `<button type="button" role="option" aria-selected="${i === sel}" data-i="${i}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg><span>${h}</span></button>`;
      }).join('');
      pop.addEventListener('mousedown', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        e.preventDefault();
        input.value = items[Number(b.dataset.i)];
        closePop();
        onPick?.(input.value);
      });
      document.body.appendChild(pop);
    };
    input.setAttribute('autocomplete', 'off');
    input.addEventListener('input', () => { sel = -1; render(); });
    input.addEventListener('blur', () => setTimeout(closePop, 120));
    input.addEventListener('keydown', (e) => {
      if (!pop) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        $$('button', pop).forEach((b, i) => b.setAttribute('aria-selected', String(i === sel)));
      } else if (e.key === 'Enter' && sel >= 0) {
        e.preventDefault();
        input.value = items[sel];
        closePop();
        onPick?.(input.value);
      } else if (e.key === 'Escape') closePop();
    });
  }

  /* ---------- "how we calculate" dialog, top bar ---------- */
  const how = $('#howdlg');
  function openHow() { how.showModal ? how.showModal() : how.setAttribute('open', ''); }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-how]')) { e.preventDefault(); openHow(); }
  });
  $('#howclose').onclick = () => how.close();
  how.addEventListener('click', (e) => e.target === how && how.close());
  const solid = () => $('.topbar').classList.toggle('solid', scrollY > 60);
  addEventListener('scroll', solid, { passive: true });
  solid();
  document.addEventListener('click', (e) => { const b = e.target.closest('.tabs button[data-view]'); if (b) showView(b.dataset.view); });

  window.LR = {
    $, $$, esc, md, nf, dec, lei, pc, MONTHS, MONTHS_LONG, WD, wd, day, dayShort, dayNoYear, monthName, addDays, reduced,
    api, SK, views, showView, addView, light, current: () => current, routeFromUrl, setRoute, evidence, setEvidence: (e) => (EV = { ...EV, ...e }), attachAutocomplete, openHow,
    status: { text: 'date live' },
  };
})();
