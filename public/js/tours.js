/* Turneele mele: the tours saved in the account, with open, share and delete. */
(function () {
  'use strict';
  const { $, esc, nf, lei, dayNoYear, api, SK, showView } = window.LR;
  const A = window.Account;
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16v14H4z"/><path d="M4 9h16M9 5v4M15 5v4"/><circle cx="9" cy="14" r="1.3" fill="currentColor"/><circle cx="15" cy="14" r="1.3" fill="currentColor"/></svg>';

  const span = (s) => (s.first ? (s.first === s.last ? dayNoYear(s.first) : `${dayNoYear(s.first)} – ${dayNoYear(s.last)}`) + ' ' + s.first.slice(0, 4) : 'fără date');

  A.screen('tours', 'turnee', 'Turneele mele', 'user', async (el) => {
    el.innerHTML = '<div class="vhead"><span class="kick">Contul meu</span><h1>Turneele mele</h1><p>Turneele salvate. Când deschizi unul, cifrele se recalculează pe datele de azi.</p></div>' + SK.cards(3);
    let rows;
    try { rows = await api('/api/tours'); } catch (x) { el.lastElementChild.outerHTML = `<p class="aerr">${esc(x.message)}</p>`; return; }
    const draw = () => {
      const body = rows.length
        ? `<div class="trlist">${rows.map((t) => {
          const s = t.summary;
          return `<article class="trcard" data-id="${esc(t.id)}">
            <button type="button" class="trmain" data-open aria-label="Deschide ${esc(t.name)}">
              <span class="trtop"><b>${esc(t.name)}</b>${t.shared ? '<em class="trshared">trimis prin link</em>' : ''}</span>
              <span class="trsub">${t.performerName ? esc(t.performerName) + ' · ' : ''}${esc(span(s))}</span>
              <span class="trroute">${s.cities.map((c, i) => `<i>${i + 1}</i>${esc(c)}`).join('<s></s>')}</span>
              <span class="trnums"><span><b>${s.shows}</b> show-uri</span><span><b>${nf(s.km)}</b> km</span><span><b>${nf(s.tickets)}</b> bilete</span><span class="${s.profit < 0 ? 'neg' : 'pos'}"><b>${s.profit > 0 ? '+' : ''}${lei(s.profit)}</b></span></span>
            </button>
            <div class="tracts">
              <button type="button" class="btn" data-share>${t.shared ? 'Oprește linkul' : 'Copiază linkul'}</button>
              <button type="button" class="btn" data-del>Șterge</button>
            </div>
          </article>`;
        }).join('')}</div>`
        : `<div class="gate"><p>Încă nu ai turnee salvate. Fă unul pe ecranul Turneu și apasă „Salvează”.</p><button type="button" class="btn primary" data-go>Deschide Turneu</button></div>`;
      el.lastElementChild.outerHTML = `<div class="trwrap">${body}</div>`;
    };
    draw();
    el.onclick = async (e) => {
      if (e.target.closest('[data-go]')) return showView('tour');
      const card = e.target.closest('.trcard');
      if (!card) return;
      const t = rows.find((x) => x.id === card.dataset.id);
      if (e.target.closest('[data-open]')) return showView('tour', t.id);
      try {
        if (e.target.closest('[data-share]')) {
          const on = !t.shared;
          await api(`/api/tours/${encodeURIComponent(t.id)}/share`, { shared: on });
          t.shared = on;
          if (on) { try { await navigator.clipboard.writeText(`${location.origin}/app/turneu/${t.id}`); } catch { /* shown below */ } }
          draw();
          if (on) card.ownerDocument.querySelector(`.trcard[data-id="${t.id}"] .tracts`)?.insertAdjacentHTML('beforeend', `<small class="trlink">Link copiat: <code>${esc(location.origin)}/app/turneu/${esc(t.id)}</code></small>`);
        } else if (e.target.closest('[data-del]') && confirm(`Ștergi „${t.name}”? Nu se mai poate recupera.`)) {
          await A.call('DELETE', '/api/tours/' + encodeURIComponent(t.id));
          rows = rows.filter((x) => x.id !== t.id);
          const st = window.Tour.state;
          if (st?.savedId === t.id) { st.savedId = null; st.savedSig = null; }
          draw();
        }
      } catch (x) { alert(x.message); }
    };
  }, 'tours');

  A.addTab({ slot: 'plan', view: 'tours', label: 'Turneele mele', icon: ICON, need: 'user', order: 1 });
})();
