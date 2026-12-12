/* Accounts: sign in, the account menu, password change, search history and the users screen (admins). */
(function () {
  'use strict';
  const { $, $$, esc, nf, api } = window.LR;
  const A = { user: null };
  const ICON = {
    hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .8 3.2 2.5 3.5 5.2"/></svg>',
  };

  async function call(method, path, body) {
    const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let data = null;
    try { data = await r.json(); } catch { /* empty */ }
    if (!r.ok) throw new Error((data && data.error) || 'serverul a răspuns ' + r.status);
    return data;
  }
  const when = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
  };
  const initials = (u) => (u.name || u.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

  /* ---------- sidebar tabs added by modules; "need" hides a tab until the right account signs in ---------- */
  const TABS = [];
  function addTab(t) { TABS.push(t); drawTabs(); }
  function allowed(need) { return !need || (need === 'user' && A.user) || (need === 'admin' && A.user?.role === 'admin'); }
  function drawTabs() {
    for (const slot of $$('.tabslot')) {
      const mine = TABS.filter((t) => t.slot === slot.dataset.slot && allowed(t.need)).sort((a, b) => (a.order ?? 9) - (b.order ?? 9));
      const grp = slot.dataset.grp;
      slot.innerHTML = (mine.length && grp ? `<span class="grp">${esc(grp)}</span>` : '') + mine.map((t) => `<button type="button" data-view="${t.view}">${t.icon}${esc(t.label)}${t.badge ? '<i class="tbadge" data-badge="' + t.view + '" hidden></i>' : ''}</button>`).join('');
    }
    window.LR.light();
  }
  function setBadge(view, n) {
    for (const i of $$(`[data-badge="${view}"]`)) { i.hidden = !n; i.textContent = n > 99 ? '99+' : String(n); }
  }

  /* ---------- the account button and its menu ---------- */
  function drawButton() {
    for (const b of $$('.acctbtn')) {
      const side = b.classList.contains('side');
      if (!A.user) {
        b.innerHTML = side ? `<span class="av off">${ICON.key}</span><span class="nm"><b>Intră în cont</b><small>turnee salvate, artiști, alerte</small></span>` : '<span>Intră în cont</span>';
        b.classList.remove('in');
        b.setAttribute('aria-label', 'Intră în cont');
        continue;
      }
      b.innerHTML = side
        ? `<span class="av">${esc(initials(A.user))}</span><span class="nm"><b>${esc(A.user.name || 'Contul tău')}</b><small>setări și ieșire</small></span>`
        : `<span class="av">${esc(initials(A.user))}</span><span class="nm">${esc(A.user.name || A.user.email)}</span>`;
      b.classList.add('in');
      b.setAttribute('aria-label', 'Contul meu');
    }
  }
  let menu = null;
  function closeMenu() { menu?.remove(); menu = null; }
  function openMenu(btn) {
    closeMenu();
    const u = A.user;
    const admin = u.role === 'admin';
    menu = document.createElement('div');
    menu.className = 'acctmenu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = `<div class="amh"><b>${esc(u.name || u.email)}</b><small>${esc(u.email)}${admin ? ' · administrator' : ''}</small></div>`
      + '<button type="button" role="menuitem" data-act="v:tours">Turneele mele</button>'
      + '<button type="button" role="menuitem" data-act="v:roster">Artiștii mei</button>'
      + '<button type="button" role="menuitem" data-act="history">Istoric</button>'
      + '<button type="button" role="menuitem" data-act="password">Schimbă parola</button>'
      + (admin ? '<span class="amg">Administrare</span>' + MENU_ADMIN.map((m) => `<button type="button" role="menuitem" data-act="v:${m.view}">${esc(m.label)}</button>`).join('') : '')
      + '<button type="button" role="menuitem" data-act="logout" class="amout">Ieșire</button>';
    document.body.appendChild(menu);
    const r = btn.getBoundingClientRect();
    if (r.top > innerHeight / 2) {
      // a button low on the screen (sidebar, mobile): the menu opens upwards
      menu.style.bottom = innerHeight - r.top + 8 + 'px';
      menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.classList.add('up');
    } else {
      menu.style.top = r.bottom + 8 + 'px';
      menu.style.right = Math.max(8, innerWidth - r.right) + 'px';
    }
    menu.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      closeMenu();
      if (act === 'logout') await signOut();
      else if (act === 'password') openPassword();
      else if (act === 'history') window.LR.showView('history');
      else if (act.startsWith('v:')) window.LR.showView(act.slice(2));
    });
    menu.querySelector('button')?.focus();
  }
  const MENU_ADMIN = [{ view: 'users', label: 'Utilizatori' }, { view: 'prec', label: 'Cât de bine estimăm' }];
  function addAdminItem(view, label) { MENU_ADMIN.push({ view, label }); }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.acctbtn');
    if (b) { e.stopPropagation(); if (!A.user) openLogin(); else if (menu) closeMenu(); else openMenu(b); return; }
    if (menu && !e.target.closest('.acctmenu')) closeMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  /* ---------- dialogs ---------- */
  function dialog(id, inner) {
    let d = document.getElementById(id);
    if (!d) {
      d = document.createElement('dialog');
      d.id = id;
      d.className = 'adlg';
      document.body.appendChild(d);
      d.addEventListener('click', (e) => e.target === d && d.close());
    }
    d.innerHTML = `<form method="dialog" class="abox" novalidate><button type="button" class="ax" aria-label="Închide">×</button>${inner}</form>`;
    $('.ax', d).onclick = () => d.close();
    return d;
  }
  function busy(form, on) { for (const el of $$('button, input, select', form)) el.disabled = on; }

  let afterLogin = null;
  function openLogin(then) {
    afterLogin = then || null;
    const d = dialog('logindlg', `
      <span class="kick"><span class="ldot"></span>Contul tău LiRa</span>
      <h2>Intră în cont</h2>
      <p class="ahl">Cu un cont îți păstrezi artiștii, istoricul căutărilor și alertele. Conturile le face echipa LiRa.</p>
      <label>Email<input name="email" type="email" autocomplete="username" required maxlength="200"></label>
      <label>Parolă<input name="password" type="password" autocomplete="current-password" required maxlength="200"></label>
      <p class="aerr" role="alert" hidden></p>
      <button type="submit" class="ago">Intră</button>`);
    const f = $('form', d);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = $('.aerr', f);
      err.hidden = true;
      busy(f, true);
      try {
        A.user = await api('/api/login', { email: f.email.value.trim(), password: f.password.value });
        d.close();
        changed();
        const go = afterLogin;
        afterLogin = null;
        if (go) go();
      } catch (x) {
        err.textContent = x.message;
        err.hidden = false;
        busy(f, false);
        f.password.select();
      }
    };
    d.showModal();
    f.email.focus();
  }
  function openPassword() {
    const d = dialog('pwdlg', `
      <span class="kick"><span class="ldot"></span>Securitate</span>
      <h2>Schimbă parola</h2>
      <label>Parola de acum<input name="current" type="password" autocomplete="current-password" required></label>
      <label>Parola nouă<input name="next" type="password" autocomplete="new-password" minlength="10" required><small>Cel puțin 10 caractere.</small></label>
      <label>Încă o dată<input name="again" type="password" autocomplete="new-password" required></label>
      <p class="aerr" role="alert" hidden></p>
      <button type="submit" class="ago">Schimbă parola</button>`);
    const f = $('form', d);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = $('.aerr', f);
      const fail = (m) => { err.textContent = m; err.hidden = false; };
      err.hidden = true;
      if (f.next.value !== f.again.value) return fail('Parolele noi nu sunt la fel.');
      busy(f, true);
      try {
        await api('/api/me/password', { current: f.current.value, next: f.next.value });
        f.innerHTML = '<span class="kick"><span class="ldot"></span>Gata</span><h2>Parola e schimbată</h2><p class="ahl">Celelalte sesiuni deschise cu vechea parolă s-au închis.</p><button type="submit" class="ago">Bine</button>';
        f.onsubmit = null;
      } catch (x) { fail(x.message); busy(f, false); }
    };
    d.showModal();
    f.current.focus();
  }
  async function signOut() {
    try { await api('/api/logout', {}); } catch { /* the cookie is gone anyway */ }
    A.user = null;
    changed();
    window.LR.showView('plan');
  }

  /** Called after sign in or out: redraw the button and tabs, rerun the screen on show. */
  const listeners = [];
  function changed() {
    drawButton();
    drawTabs();
    for (const f of listeners) { try { f(A.user); } catch (e) { console.error(e); } }
    const name = window.LR.current();
    if (GATED[name]) window.LR.views[name]?.(currentParam());
  }
  const currentParam = () => { const p = location.pathname.replace(/^\/app\/?/, '').split('/').filter(Boolean)[1]; return p ? decodeURIComponent(p) : undefined; };

  /* ---------- screens that need an account ---------- */
  const GATED = {};
  /** Registers a screen; with need set it shows a sign-in card until the right account is in. */
  function screen(name, slug, title, need, render, tab) {
    window.LR.addView(name, slug, title, tab);
    if (need) GATED[name] = need;
    window.LR.views[name] = (param) => {
      const el = $('#view-' + name);
      if (need && !allowed(need)) {
        const admin = need === 'admin' && A.user;
        el.innerHTML = `<div class="vhead"><span class="kick">${esc(title)}</span><h1>${admin ? 'Doar pentru administratori' : 'Intră în cont'}</h1><p>${admin ? 'Ecranul acesta e pentru echipa LiRa.' : 'Ecranul acesta ține de contul tău: artiștii tăi, căutările și alertele.'}</p></div>`
          + (admin ? '' : '<div class="gate"><button type="button" class="btn primary" data-login>Intră în cont</button><p class="muted small">Planificarea și turneul merg și fără cont.</p></div>');
        return;
      }
      render(el, param);
    };
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-login]')) openLogin(); });

  /* ---------- Istoric ---------- */
  screen('history', 'istoric', 'Istoric', 'user', async (el) => {
    el.innerHTML = '<div class="vhead"><span class="kick">Contul meu</span><h1>Istoric</h1><p>Ce ai întrebat LiRa, cu răspunsul pe scurt. Deschide oricare din nou: cifrele se recalculează pe datele de azi.</p></div>' + window.LR.SK.cards(3);
    let rows;
    try { rows = await api('/api/history'); } catch (x) { el.lastElementChild.outerHTML = `<p class="aerr">${esc(x.message)}</p>`; return; }
    const list = () => rows.length
      ? `<div class="htools"><span class="muted small">${nf(rows.length)} ${rows.length === 1 ? 'căutare' : 'căutări'}</span><button type="button" class="btn" data-hclear>Șterge tot istoricul</button></div><div class="hlist">${rows.map((h) => `
        <article class="hrow" data-id="${esc(h.id)}">
          <div class="hm"><b>${esc(h.q)}</b><small>${esc(when(h.at))}</small></div>
          <div class="hs">${h.artist ? `<span>${esc(h.artist)}</span>` : ''}${h.month ? `<span>${esc(window.LR.monthName(h.month))}</span>` : ''}${h.cities.length ? `<span>${esc(h.cities.join(', '))}</span>` : ''}${h.price ? `<span>${esc(h.price)}</span>` : ''}</div>
          <div class="ha"><button type="button" class="btn primary" data-hopen>Deschide din nou</button><button type="button" class="btn" data-hdel aria-label="Șterge din istoric">Șterge</button></div>
        </article>`).join('')}</div>`
      : '<div class="gate"><p>Încă nu ai căutări salvate. Tot ce întrebi pe ecranul Planifică ajunge aici.</p><button type="button" class="btn primary" data-view-go="plan">Planifică un show</button></div>';
    const draw = () => { el.lastElementChild.outerHTML = `<div class="hwrap">${list()}</div>`; };
    draw();
    el.onclick = async (e) => {
      const row = e.target.closest('.hrow');
      if (e.target.closest('[data-hopen]') && row) return window.Plan.submitAsk(rows.find((h) => h.id === row.dataset.id).q, false);
      if (e.target.closest('[data-hdel]') && row) {
        await call('DELETE', '/api/history/' + encodeURIComponent(row.dataset.id));
        rows = rows.filter((h) => h.id !== row.dataset.id);
        return draw();
      }
      if (e.target.closest('[data-hclear]') && confirm('Ștergi tot istoricul? Nu se mai poate recupera.')) {
        await call('DELETE', '/api/history');
        rows = [];
        return draw();
      }
      const go = e.target.closest('[data-view-go]');
      if (go) window.LR.showView(go.dataset.viewGo);
    };
  });

  /* ---------- Utilizatori (admin) ---------- */
  const KINDS = { artist: 'Artist', agentie: 'Agenție de booking', organizator: 'Organizator', altul: 'Altul' };
  screen('users', 'utilizatori', 'Utilizatori', 'admin', async (el) => {
    el.innerHTML = `<div class="vhead"><span class="kick">Administrare</span><h1>Utilizatori</h1><p>Conturile le faci tu. Parola se arată o singură dată: trimite-o omului pe un canal sigur.</p></div>
      <form class="ucreate" id="ucreate" novalidate>
        <label>Email<input name="email" type="email" required maxlength="200"></label>
        <label>Nume<input name="name" maxlength="120"></label>
        <label>Tip<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label>Rol<select name="role"><option value="user">Utilizator</option><option value="admin">Administrator</option></select></label>
        <button type="submit" class="btn primary">Fă contul</button>
      </form>
      <div id="upw"></div>
      <div id="ulist">${window.LR.SK.cards(2)}</div>
      <div class="block" id="uclaims"><h2>Cereri „artistul meu”</h2><p class="lead">Un utilizator vede vânzările private ale unui artist doar după ce aprobi aici.</p><div id="uclist"></div></div>`;
    const f = $('#ucreate', el);
    const out = $('#upw', el);
    const showPw = (email, pw, what) => {
      out.innerHTML = `<div class="pwbox" role="status"><div><b>${esc(what)} pentru ${esc(email)}</b><small>Parola apare doar acum. După ce o copiezi, închide caseta.</small></div><code>${esc(pw)}</code><button type="button" class="btn" data-copy="${esc(pw)}">Copiază</button><button type="button" class="btn" data-pwx>Închide</button></div>`;
    };
    let list = [];
    const draw = () => {
      $('#ulist', el).innerHTML = `<div class="utable" role="table"><div class="ur uh" role="row"><span>Cont</span><span>Tip</span><span>Ultima intrare</span><span></span></div>${list.map((u) => `
        <div class="ur${u.disabled ? ' off' : ''}" role="row" data-id="${esc(u.id)}">
          <span><b>${esc(u.name || '—')}</b><small>${esc(u.email)}${u.role === 'admin' ? ' · administrator' : ''}${u.disabled ? ' · oprit' : ''}</small></span>
          <span>${esc(KINDS[u.kind] || u.kind)}</span>
          <span class="mono small">${u.lastLoginAt ? esc(when(u.lastLoginAt)) : 'niciodată'}</span>
          <span class="ua">${u.id === A.user.id ? '<small class="muted">tu</small>' : `<button type="button" class="btn" data-ureset>Parolă nouă</button><button type="button" class="btn" data-utoggle>${u.disabled ? 'Pornește' : 'Oprește'}</button>`}</span>
        </div>`).join('')}</div>`;
    };
    const drawClaims = (rows) => {
      const open = rows.filter((c) => c.status === 'pending');
      const ok = rows.filter((c) => c.status === 'approved');
      $('#uclist', el).innerHTML = (open.length ? open.map((c) => `
        <article class="crow2" data-cid="${esc(c.id)}"><span class="cstar" aria-hidden="true">★</span>
          <div><b>${esc(c.artistName)}</b><small>${esc(c.userName || c.userEmail)} · ${esc(c.userEmail)} · ${esc(when(c.at))}</small></div>
          <div class="ua"><button type="button" class="btn primary" data-decide="approved">Aprobă</button><button type="button" class="btn" data-decide="rejected">Respinge</button></div>
        </article>`).join('') : '<p class="muted">Nicio cerere nouă.</p>')
        + (ok.length ? `<p class="muted small">Aprobate: ${ok.map((c) => `${esc(c.artistName)} (${esc(c.userName || c.userEmail)})`).join(', ')}</p>` : '');
    };
    const loadClaims = async () => { try { drawClaims(await api('/api/claims')); } catch (x) { $('#uclist', el).innerHTML = `<p class="aerr">${esc(x.message)}</p>`; } };
    const load = async () => { list = await api('/api/users'); draw(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      busy(f, true);
      try {
        const r = await api('/api/users', { email: f.email.value.trim(), name: f.elements.name.value.trim(), kind: f.kind.value, role: f.role.value });
        showPw(r.user.email, r.password, 'Cont nou');
        f.reset();
        await load();
      } catch (x) { out.innerHTML = `<p class="aerr">${esc(x.message)}</p>`; }
      busy(f, false);
    };
    el.onclick = async (e) => {
      const c = e.target.closest('[data-copy]');
      if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); c.textContent = 'Copiată'; } catch { /* select by hand */ } return; }
      if (e.target.closest('[data-pwx]')) { out.innerHTML = ''; return; }
      const dec = e.target.closest('[data-decide]');
      if (dec) {
        try { await api(`/api/claims/${dec.closest('[data-cid]').dataset.cid}/decide`, { status: dec.dataset.decide }); } catch (x) { alert(x.message); }
        return loadClaims();
      }
      const row = e.target.closest('.ur[data-id]');
      if (!row) return;
      const u = list.find((x) => x.id === row.dataset.id);
      try {
        if (e.target.closest('[data-ureset]') && confirm(`Faci o parolă nouă pentru ${u.email}? Cea veche nu mai merge și sesiunile lui se închid.`)) {
          const r = await api(`/api/users/${u.id}/reset`, {});
          showPw(u.email, r.password, 'Parolă nouă');
        } else if (e.target.closest('[data-utoggle]')) {
          await api(`/api/users/${u.id}/${u.disabled ? 'enable' : 'disable'}`, {});
          await load();
        }
      } catch (x) { out.innerHTML = `<p class="aerr">${esc(x.message)}</p>`; }
    };
    try { await load(); } catch (x) { $('#ulist', el).innerHTML = `<p class="aerr">${esc(x.message)}</p>`; }
    await loadClaims();
  });

  addTab({ slot: 'folio', view: 'history', label: 'Istoric', icon: ICON.hist, need: 'user', order: 2 });

  async function boot() {
    try { A.user = await api('/api/me'); } catch { A.user = null; }
    drawButton();
    drawTabs();
    for (const f of listeners) { try { f(A.user); } catch (e) { console.error(e); } }
  }

  Object.assign(A, { boot, openLogin, addTab, setBadge, screen, addAdminItem, onChange: (f) => listeners.push(f), call, when, allowed, ICON });
  window.Account = A;
})();
