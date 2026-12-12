/* Admin screens: hall capacities, resources and licences. */
(function () {
  'use strict';
  const { $, $$, esc, nf, api, SK } = window.LR;
  const A = window.Account;
  const notice = (msg) => `<div class="notice">${esc(msg)}</div>`;
  const SRC = { mine: ['pusă de tine', 'g'], manual: ['din fișa tics.ro', 'b'], seatmap: ['din harta de locuri', 'b'], 'hartă locuri': ['din harta de locuri', 'b'], stock: ['estimată din bilete', ''], 'estimat din stoc': ['estimată din bilete', ''] };

  /* ---------- Capacitatea sălilor ---------- */
  A.screen('venues', 'sali', 'Capacitatea sălilor', 'admin', async (el) => {
    el.innerHTML = '<div class="vhead"><span class="kick">Administrare</span><h1>Capacitatea sălilor</h1><p>Unde știi câte locuri are sala, scrie aici. LiRa folosește cifra ta peste tot.</p></div>' + SK.tiles(3) + SK.cards(4);
    let rows;
    try { rows = await api('/api/venues/review'); } catch (x) { el.lastElementChild.outerHTML = notice(x.message); return; }
    const head = el.querySelector('.vhead').outerHTML;
    const map = (v) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.lat && v.lng ? `${v.lat},${v.lng}` : `${v.name}, ${v.city || ''}, România`);
    el.innerHTML = head + `
      <div class="hsum"><div><b>${nf(rows.length)}</b> săli cu concerte</div><div><b>${nf(rows.filter((v) => v.capacity).length)}</b> cu capacitate știută</div><div><b>${nf(rows.filter((v) => v.mine).length)}</b> puse de tine aici</div></div>
      <div class="vfilter"><input id="vq" placeholder="Caută o sală sau un oraș" aria-label="Caută o sală" autocomplete="off"><label class="cmpck"><input type="checkbox" id="vmiss"> Doar fără capacitate</label></div>
      <div class="vlist">${rows.map((v) => {
        const src = SRC[v.source] || (v.source ? [v.source, ''] : null);
        return `<article class="vrow3" data-q="${esc(`${v.name} ${v.city || ''}`.toLowerCase())}" data-miss="${v.capacity ? 0 : 1}">
          <div class="vn"><b>${esc(v.name)}</b><small>${esc(v.city || '—')} | ${nf(v.musicEvents)} ${v.musicEvents === 1 ? 'concert' : 'concerte'} în 6 luni</small>
            <span class="vlinks"><a href="https://tics.ro/locatie/${v.id}" target="_blank" rel="noopener">Pagina pe tics.ro</a><a href="${esc(map(v))}" target="_blank" rel="noopener">Google Maps</a></span>
            ${v.stock ? `<small class="vst">Din bilete: ~${nf(v.stock.median)} locuri (mediană pe ${nf(v.stock.events)} ${v.stock.events === 1 ? 'concert' : 'concerte'})</small>` : ''}</div>
          <div class="vc"><small>Acum</small><b>${v.capacity ? nf(v.capacity) + ' locuri' : 'necunoscută'}</b>${src ? `<span class="vsrc ${src[1]}">${esc(src[0])}</span>` : ''}</div>
          <label class="vin"><span>Locuri reale</span><input type="number" min="10" max="100000" placeholder="ex: 600" aria-label="Capacitatea pentru ${esc(v.name)}" data-vid="${v.id}" value="${v.mine && v.capacity ? v.capacity : ''}"><em class="vok" hidden>Salvat</em></label>
        </article>`;
      }).join('')}</div>`;
    const filter = () => {
      const q = $('#vq', el).value.trim().toLowerCase();
      const miss = $('#vmiss', el).checked;
      for (const r of $$('.vrow3', el)) r.hidden = (q && !r.dataset.q.includes(q)) || (miss && r.dataset.miss !== '1');
    };
    $('#vq', el).oninput = filter;
    $('#vmiss', el).onchange = filter;
    el.addEventListener('change', async (e) => {
      const inp = e.target.closest('[data-vid]');
      if (!inp) return;
      inp.disabled = true;
      try {
        await api(`/api/venues/${inp.dataset.vid}/capacity`, { capacity: inp.value === '' ? null : Number(inp.value) });
        const ok = inp.parentElement.querySelector('.vok');
        ok.hidden = false;
        setTimeout(() => (ok.hidden = true), 1800);
      } catch (x) { alert(x.message); }
      inp.disabled = false;
    });
  });

  /* ---------- Resurse și licențe ---------- */
  A.screen('res', 'resurse', 'Resurse și licențe', 'admin', async (el) => {
    el.innerHTML = '<div class="vhead"><span class="kick">Administrare</span><h1>Resurse și licențe</h1><p>Pagină internă, doar pentru administratori. Tot ce folosește LiRa: date, servicii, biblioteci, fonturi și unelte, cu licența fiecăruia și ce ne obligă să facem.</p></div>' + SK.tiles(4) + SK.cards(3);
    let r;
    try { r = await api('/api/resources'); } catch (x) { el.lastElementChild.outerHTML = notice(x.message); return; }
    const head = el.querySelector('.vhead').outerHTML;
    const g = (k) => r.groups.find((x) => x.key === k)?.items.length ?? 0;
    const risks = r.groups.flatMap((x) => x.items).filter((i) => i.risk).length;
    const app = r.npm.filter((p) => !p.dev).length;
    el.innerHTML = head + `
      <div class="hsum four"><div><b>${nf(g('date'))}</b> surse de date</div><div><b>${nf(g('servicii'))}</b> servicii externe la rulare</div><div><b>${nf(r.npm.length)}</b> pachete npm (${nf(app)} în aplicație, restul doar la dezvoltare)</div><div><b>${nf(risks)}</b> lucruri de urmărit sau de reparat</div></div>
      ${r.groups.map((grp) => `<div class="block rsgrp"><h2>${esc(grp.title)}</h2>${grp.note ? `<p class="lead">${esc(grp.note)}</p>` : ''}${grp.items.map((i) => `
        <div class="rsit"><div><b>${esc(i.name)}</b><p>${esc(i.what)}</p><small>Unde: ${esc(i.where)}</small></div>
        <div>${i.url ? `<a class="lic" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.license)}</a>` : `<span class="lic">${esc(i.license)}</span>`}${i.duty ? `<p class="duty">✓ ${esc(i.duty)}</p>` : ''}${i.risk ? `<p class="risk">! ${esc(i.risk)}</p>` : ''}</div></div>`).join('')}</div>`).join('')}
      <div class="block rsgrp"><h2>Pachete npm</h2><p class="lead">${esc(r.note)}</p>
        <div class="chips2">${r.npmByLicense.map((l) => `<span>${esc(l.license)} <b>${nf(l.n)}</b></span>`).join('')}</div>
        <div class="tscroll"><table class="ptab"><thead><tr><th>Pachet</th><th>Versiune</th><th>Licență</th><th>Folosit</th></tr></thead><tbody>${r.npm.map((p) => `<tr><td>${p.direct ? `<b>${esc(p.name)}</b>` : esc(p.name)}</td><td class="mono">${esc(p.version)}</td><td>${esc(p.license)}</td><td>${p.dev ? 'la dezvoltare' : 'în aplicație'}${p.direct ? ', direct' : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
  });

  A.addAdminItem('venues', 'Capacitatea sălilor');
  A.addAdminItem('res', 'Resurse și licențe');
})();
