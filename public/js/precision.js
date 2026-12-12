/* Accuracy page: how far the occupancy estimate was from what really sold, on shows it had not seen. */
(function () {
  'use strict';
  const { $, esc, nf, dec, pc, day, api, SK, views } = window.LR;
  const view = $('#view-prec');
  let loaded = false;

  const head = '<div class="vhead"><div><span class="kick">Cât de bine estimăm</span><h1>Am testat estimarea pe spectacole pe care nu le-a văzut</h1><p class="lead">Pentru fiecare concert terminat am comparat cât am estimat că se vinde cu cât s-a vândut de fapt. Diferența e în puncte de ocupare: 60% estimat și 70% vândut înseamnă 10 puncte.</p></div></div>';
  const pts = (x) => `${dec(x)} puncte`;

  async function load() {
    if (loaded) return;
    loaded = true;
    view.innerHTML = SK.band() + SK.tiles(2) + SK.cards(3);
    try {
      render(await api('/api/precision'));
    } catch (e) {
      loaded = false;
      view.innerHTML = head + `<div class="pr-card"><h2>Nu am putut încărca testul</h2><p class="muted">${esc(e.message)}</p></div>`;
    }
  }

  function scatter(points, band) {
    const S = 432, P = 36, W = S - 2 * P;
    const x = (v) => P + v * W;
    const y = (v) => S - P - v * W;
    const b = (band ?? 15) / 100;
    const dots = points.map(([e, a]) => `<circle cx="${x(Math.min(1, e)).toFixed(1)}" cy="${y(Math.min(1, a)).toFixed(1)}" r="2.6" fill="var(--blue)" fill-opacity=".35"/>`).join('');
    const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => `<line x1="${x(t)}" y1="${y(0)}" x2="${x(t)}" y2="${y(1)}" stroke="var(--line)"/><line x1="${x(0)}" y1="${y(t)}" x2="${x(1)}" y2="${y(t)}" stroke="var(--line)"/><text x="${x(t)}" y="${S - 14}" font-size="11" text-anchor="middle" fill="var(--ink-3)">${t * 100}%</text><text x="${P - 6}" y="${y(t) + 4}" font-size="11" text-anchor="end" fill="var(--ink-3)">${t * 100}%</text>`).join('');
    const bandPoly = `${x(0)},${y(b)} ${x(1 - b)},${y(1)} ${x(1)},${y(1)} ${x(1)},${y(1 - b)} ${x(b)},${y(0)} ${x(0)},${y(0)}`;
    return `<svg viewBox="0 0 ${S} ${S}" role="img" aria-label="Estimat față de vândut, ${points.length} spectacole">
      ${grid}<polygon points="${bandPoly}" fill="var(--neon)" fill-opacity=".14"/>
      <line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="var(--ink)" stroke-dasharray="4 5"/>
      ${dots}
      <text x="${x(0.5)}" y="${S - 1}" font-size="12" text-anchor="middle" fill="var(--ink-2)">estimat</text>
      <text x="12" y="${y(0.5)}" font-size="12" text-anchor="middle" fill="var(--ink-2)" transform="rotate(-90 12 ${y(0.5)})">vândut</text></svg>`;
  }

  function groups(title, rows) {
    if (!rows.length) return '';
    const max = Math.max(...rows.map((r) => r.error), 1);
    return `<div><h3>${esc(title)}</h3>${rows.map((r) => `<div class="grow"><span>${esc(r.label)} <small>${nf(r.n)}</small></span><span><i style="width:${(100 * r.error) / max}%;background:var(--blue)"></i></span><b>${dec(r.error)}</b></div>`).join('')}</div>`;
  }

  function exampleCard(e) {
    const t = { plin: 'a ghicit sala plină', 'prea mare': 'a ghicit sala goală', ratat: 'cea mai mare greșeală' }[e.kind];
    return `<article class="ex${e.kind === 'ratat' ? ' miss' : ''}"><span class="t">${t}</span>
      <h4>${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title)}</h4>
      <div>${esc([e.city, e.venue, day(e.day)].filter(Boolean).join(' | '))}${e.capacity ? ` | ${nf(e.capacity)} locuri` : ''}</div>
      <div class="bars"><div><small>estimat</small><span><i style="width:${Math.min(100, e.estimate * 100)}%"></i></span><b>${pc(e.estimate)}</b></div><div><small>vândut</small><span><i style="width:${Math.min(100, e.actual * 100)}%"></i></span><b>${pc(e.actual)}</b></div></div></article>`;
  }

  function render(p) {
    if (!p.available) {
      view.innerHTML = head + `<div class="pr-card"><h2>Testul nu e disponibil acum</h2><p class="muted">Raportul de test al estimării nu a putut fi citit.${p.formula ? ` Formula de rezervă greșește în medie cu <b>${pts(p.formula.error)}</b> pe ${nf(p.formula.n)} spectacole.` : ''} Până revine, estimările folosesc formula pe sală, oraș și țară, cu o eroare mai mare.</p></div>`;
      return;
    }
    const h = p.headline;
    const maxM = Math.max(...p.methods.map((m) => m.error), 1);
    const methods = p.methods.map((m) => `<div class="mbar"><small>${esc(m.label)}</small><div><i class="${m.shown ? 'on' : ''}" style="width:${(100 * m.error) / maxM}%"></i><b>${dec(m.error)}</b></div></div>`).join('');
    const better = p.methods.find((m) => m.key === 'naiv');
    const bias = p.band.bias;
    const biasTxt = Math.abs(bias) < 2 ? 'nu umflă și nu subestimează sistematic' : bias > 0 ? `tinde să estimeze cu ${dec(bias)} puncte peste` : `tinde să estimeze cu ${dec(-bias)} puncte sub`;
    const nowcast = p.nowcast.length ? `<div class="pr-card"><h2>Pe măsură ce se apropie concertul</h2><p class="muted">Cu vânzările de până atunci, estimarea se strânge.</p>
      <div class="grp3" style="grid-template-columns:repeat(${p.nowcast.length},1fr)">${p.nowcast.map((n) => `<div class="pr-facts"><p><b>${n.model === null ? '—' : dec(n.model)}</b>puncte eroare cu ${n.days} zile înainte${n.stays === null ? '' : `, față de ${dec(n.stays)} dacă presupunem că vânzările rămân pe loc`}</p></div>`).join('')}</div></div>` : '';
    const prices = p.prices.length ? `<div class="pr-card"><h2>Prețul obișnuit al biletului</h2><div class="grp3">${p.prices.map((x) => `<div class="pr-facts"><p><b>${dec(x.ours)}%</b>eroare la bilete ${esc(x.kind)}, față de ${dec(x.genre)}% dacă luăm media genului (${nf(x.n)} teste)</p></div>`).join('')}</div></div>` : '';
    const sources = p.bySource.length ? groups('După platforma de bilete', p.bySource.map((s) => ({ label: s.label, n: s.n, error: s.error }))) : '';
    view.innerHTML = head + `<div class="pr">
      <div class="pr-hero">
        <div class="pr-card pr-big"><span class="k">EROARE MEDIE</span><div class="fig">±${dec(h.error)}<small>puncte</small></div>
          <p>Pe <b>${nf(h.tested)}</b> concerte între ${day(h.from)} și ${day(h.to)}. La jumătate dintre ele diferența a fost sub <b>${h.medianDiff} puncte</b>. Pe ultimele 20: <b>${dec(h.recent)}</b>.</p>
          <div class="pills"><span>${p.band.inBand}% în ±${dec(h.error)}</span><span>${p.band.within15}% în ±15 puncte</span>${p.version ? `<span>model ${esc(p.version)}</span>` : ''}</div></div>
        <div class="pr-card"><h2>Față de alte metode</h2><p class="muted">Eroarea medie, în puncte. Mai scurt e mai bine.</p>${methods}
          ${better ? `<p class="small muted" style="margin-top:14px">O singură medie pentru toate concertele ar greși cu ${dec(better.error)} puncte.</p>` : ''}</div>
      </div>
      <div class="pr-card pr-two">${scatter(p.points, h.error)}
        <div class="pr-facts"><h2>Estimat față de vândut</h2>
          <p>Fiecare punct e un concert. Pe linia punctată estimarea a fost exactă, banda verde e ±${dec(h.error)} puncte.</p>
          <p><b>${p.band.inBand}%</b>din concerte cad în bandă</p>
          <p><b>${dec(Math.abs(bias))}</b>puncte abatere medie: estimarea ${biasTxt}</p></div></div>
      ${p.examples.length ? `<div class="pr-card"><h2>Exemple</h2><div class="exgrid">${p.examples.map(exampleCard).join('')}</div></div>` : ''}
      <div class="pr-card"><h2>Unde greșește mai mult</h2><p class="muted">Eroarea medie în puncte, pe grupe. Cifra mică e numărul de concerte.</p>
        <div class="grp3">${groups('Ce știm dinainte', p.byKnown)}${groups('Mărimea sălii', p.bySize)}${groups('Genul', p.byGenre)}</div>
        ${sources ? `<div class="grp3">${sources}</div>` : ''}</div>
      ${nowcast}${prices}
      ${p.biggestMisses.length ? `<details class="pr-card"><summary><b>Cele mai mari 10 greșeli</b></summary><div class="exgrid">${p.biggestMisses.map(exampleCard).join('')}</div></details>` : ''}
    </div>`;
  }

  views.prec = load;
  window.Precision = { load, render };
})();
