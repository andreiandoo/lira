/* Guided demo: LiRa plans a tour on its own and points at each screen. 5 steps. */
(function () {
  'use strict';
  const { $, $$, esc, reduced } = window.LR;
  const Q = 'Direcția 5, septembrie, turneu de 4 orașe';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (sel, ms = 15000) => {
    for (let t = 0; t < ms; t += 150) {
      const el = $(sel);
      if (el) return el;
      await wait(150);
    }
    return null;
  };

  const STEPS = [
    {
      title: 'Întrebi ca pe un om',
      text: 'Scrii artistul, luna și câte orașe vrei. LiRa caută spectacolele de același fel din ultimii ani și orașele unde s-au vândut cel mai bine.',
      async run() {
        window.LR.showView('plan');
        const q = $('#q');
        q.value = '';
        q.focus();
        for (const ch of Q) { q.value += ch; await wait(reduced() ? 0 : 28); }
        await wait(300);
        window.Plan.submitAsk(Q);
        return until('.rsum h2');
      },
      target: '.rsum',
    },
    {
      title: 'Seara potrivită în fiecare oraș',
      text: 'Pentru fiecare oraș alegem o vineri sau o sâmbătă fără alt spectacol de același fel la ±2 zile. Zilele roșii sunt deja ocupate.',
      async run() { $('[data-rt="cal"]')?.click(); return $('[data-rp="cal"]'); },
      target: '[data-rp="cal"]',
    },
    {
      title: 'Din propunere, un turneu cu bani',
      text: 'Un clic și propunerea devine turneu: drum, cazare, taxe, comision și câte bilete estimăm că se vând în fiecare sală.',
      async run() { $('[data-build]')?.click(); return until('.tkpis'); },
      target: '.tkpis',
    },
    {
      title: 'Fiecare oprire se poate schimba',
      text: 'Schimbi data, sala, prețul sau costurile și totul se recalculează. Linia neagră de pe bară e pragul de la care show-ul iese pe zero.',
      async run() { $('[data-tt="route"]')?.click(); return until('.stop'); },
      target: '.stop',
    },
    {
      title: 'Unde merg banii',
      text: 'Din fiecare bilet pleacă timbrul, comisionul, TVA, drepturile de autor și impozitul pe spectacole. Ce rămâne plătește drumul, iar la final vezi profitul.',
      async run() { $('[data-tt="money"]')?.click(); return until('.mflow'); },
      target: '.mflow',
      last: true,
    },
  ];

  let box = null;
  let step = -1;
  let running = false;
  function clearHl() { for (const el of $$('.demo-hl')) el.classList.remove('demo-hl'); }
  function stop() {
    clearHl();
    box?.remove();
    box = null;
    step = -1;
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') stop(); }

  function panel(i, busy) {
    const s = STEPS[i];
    if (!box) {
      box = document.createElement('div');
      box.className = 'demo';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-live', 'polite');
      box.setAttribute('aria-label', 'Tur ghidat');
      document.body.appendChild(box);
      box.addEventListener('click', (e) => {
        if (e.target.closest('[data-dx]')) stop();
        else if (e.target.closest('[data-dn]')) go(step + 1);
        else if (e.target.closest('[data-dp]')) { stop(); window.LR.showView('prec'); }
      });
      document.addEventListener('keydown', onKey);
    }
    box.innerHTML = `
      <div class="dtop"><span>Pasul ${i + 1} din ${STEPS.length}</span><button type="button" data-dx aria-label="Închide turul">×</button></div>
      <div class="dbar">${STEPS.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>
      <h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>
      <div class="dact">${busy ? '<span class="dwait">LiRa lucrează…</span>' : s.last ? '<button type="button" class="btn" data-dp>Cât de bine estimăm</button><button type="button" class="btn primary" data-dx>Gata</button>' : '<button type="button" class="btn primary" data-dn>Mai departe →</button>'}</div>`;
  }

  async function go(i) {
    if (running || i >= STEPS.length) return i >= STEPS.length && stop();
    running = true;
    step = i;
    clearHl();
    panel(i, true);
    try {
      const el = await STEPS[i].run();
      if (step !== i || !box) return;
      const t = $(STEPS[i].target) || el;
      if (t) {
        t.classList.add('demo-hl');
        t.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
      }
      panel(i, false);
      $('[data-dn], [data-dx]', box)?.focus({ preventScroll: true });
    } finally {
      running = false;
    }
  }

  function start() {
    $('#howdlg')?.open && $('#howdlg').close();
    stop();
    go(0);
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-demo], #howdemo')) { e.preventDefault(); start(); }
  });
  window.Demo = { start, stop };
})();
