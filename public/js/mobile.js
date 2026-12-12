/* Phones: a bottom bar with the four most used screens and a "Mai mult" sheet for the rest. */
(function () {
  'use strict';
  const { $, $$, esc } = window.LR;
  const A = window.Account;
  const SHORT = { tours: 'Turnee', opps: 'Piață', roster: 'Artiști', prec: 'Precizie' };
  const PRIORITY =['plan', 'tour', 'tours', 'alerts', 'opps', 'roster', 'history', 'prec'];
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="3.25"/></svg>';
  const tabs = $('.side .tabs');
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'moretab';
  more.setAttribute('aria-haspopup', 'dialog');
  more.innerHTML = ICON + 'Mai mult';
  tabs.appendChild(more);
  let primary = [];

  function mark() {
    const btns = $$('.tabs button[data-view]');
    const have = btns.map((b) => b.dataset.view);
    primary = PRIORITY.filter((v) => have.includes(v)).slice(0, 4);
    for (const b of btns) {
      b.classList.toggle('mob', primary.includes(b.dataset.view));
      if (SHORT[b.dataset.view]) b.dataset.short = SHORT[b.dataset.view];
      b.style.setProperty('--o', String(primary.indexOf(b.dataset.view)));
    }
    lit();
  }
  /** "Mai mult" lights up when the screen on show is not one of the four. */
  function lit() {
    // change the attribute only when it differs: the observer below watches it
    const want = $$('.tabs button.mob[aria-current="page"]').length === 0;
    if (want !== more.hasAttribute('aria-current')) {
      if (want) more.setAttribute('aria-current', 'page');
      else more.removeAttribute('aria-current');
    }
    const n = $$('.tabs button[data-view]:not(.mob) .tbadge:not([hidden])').map((i) => Number(i.textContent) || 0).reduce((a, b) => a + b, 0);
    more.classList.toggle('dot', n > 0);
  }
  new MutationObserver((list) => { if (list.some((m) => m.target !== more)) lit(); }).observe(tabs, { subtree: true, attributes: true, attributeFilter: ['aria-current', 'hidden'] });

  /* ---------- the sheet ---------- */
  let sheet = null;
  function open() {
    if (!sheet) {
      sheet = document.createElement('dialog');
      sheet.className = 'msheet';
      sheet.setAttribute('aria-label', 'Toate ecranele');
      document.body.appendChild(sheet);
      sheet.addEventListener('click', (e) => {
        if (e.target === sheet) return close();
        const v = e.target.closest('[data-goto]');
        if (v) { close(); window.LR.showView(v.dataset.goto); return; }
        if (e.target.closest('[data-acct]')) { close(); setTimeout(() => $('.acctbtn.mob')?.click(), 60); return; }
        if (e.target.closest('[data-how2]')) { close(); window.LR.openHow(); return; }
        if (e.target.closest('[data-x]')) close();
      });
    }
    const u = A.user;
    const rest = $$('.tabs button[data-view]:not(.mob)');
    const cur = window.LR.current();
    sheet.innerHTML = `
      <div class="msgrab" aria-hidden="true"></div>
      <div class="mshead"><b>Toate ecranele</b><button type="button" class="msx" data-x aria-label="Închide">×</button></div>
      <div class="msgrid">${rest.map((b) => {
        const badge = b.querySelector('.tbadge:not([hidden])');
        return `<button type="button" data-goto="${esc(b.dataset.view)}"${b.dataset.view === cur ? ' aria-current="page"' : ''}>${b.querySelector('svg')?.outerHTML || ''}<span>${esc(b.textContent.trim().replace(/\d+\+?$/, '').trim())}</span>${badge ? `<i>${esc(badge.textContent)}</i>` : ''}</button>`;
      }).join('')}
        <button type="button" data-how2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6"/></svg><span>Cum calculăm</span></button>
      </div>
      <button type="button" class="msacct" data-acct>
        ${u ? `<span class="av">${esc((u.name || u.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''))}</span><span><b>${esc(u.name || u.email)}</b><small>${esc(u.email)}${u.role === 'admin' ? ' · administrator' : ''}</small></span><em>Contul meu</em>`
          : '<span class="av off">→</span><span><b>Intră în cont</b><small>Turnee salvate, artiștii tăi, alerte</small></span><em>Intră</em>'}
      </button>`;
    sheet.showModal();
    document.body.classList.add('sheet-open');
  }
  function close() {
    if (!sheet?.open) return;
    sheet.classList.add('closing');
    setTimeout(() => { sheet.close(); sheet.classList.remove('closing'); document.body.classList.remove('sheet-open'); }, 180);
  }
  more.addEventListener('click', open);
  addEventListener('popstate', close);

  A.onChange(mark);
  mark();
})();
