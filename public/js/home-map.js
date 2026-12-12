/* Front page map: Romania as a ridgeline relief on a canvas, drawn by hand (no libraries). */
(function () {
  'use strict';

  // code, county, seat, lon, lat, 3-letter tag
  const COUNTIES = [
    ['B', 'București', 'București', 26.10, 44.43, 'BUC'], ['CJ', 'Cluj', 'Cluj-Napoca', 23.59, 46.77, 'CLJ'], ['TM', 'Timiș', 'Timișoara', 21.23, 45.75, 'TIM'],
    ['IS', 'Iași', 'Iași', 27.59, 47.16, 'IAS'], ['CT', 'Constanța', 'Constanța', 28.63, 44.17, 'CTA'], ['BV', 'Brașov', 'Brașov', 25.60, 45.65, 'BRV'],
    ['SB', 'Sibiu', 'Sibiu', 24.15, 45.79, 'SBZ'], ['BH', 'Bihor', 'Oradea', 21.92, 47.07, 'ORD'], ['DJ', 'Dolj', 'Craiova', 23.80, 44.32, 'CRA'],
    ['GL', 'Galați', 'Galați', 28.04, 45.44, 'GAL'], ['MS', 'Mureș', 'Târgu Mureș', 24.56, 46.54, 'TGM'], ['AR', 'Arad', 'Arad', 21.31, 46.18, 'ARD'],
    ['SV', 'Suceava', 'Suceava', 26.25, 47.65, 'SCV'], ['BC', 'Bacău', 'Bacău', 26.91, 46.57, 'BCM'], ['PH', 'Prahova', 'Ploiești', 26.02, 44.94, 'PLO'],
    ['MM', 'Maramureș', 'Baia Mare', 23.58, 47.66, 'BAY'], ['AG', 'Argeș', 'Pitești', 24.87, 44.86, 'PIT'], ['IF', 'Ilfov', 'Buftea', 25.95, 44.57, 'BFT'],
    ['AB', 'Alba', 'Alba Iulia', 23.58, 46.07, 'ALB'], ['BN', 'Bistrița-Năsăud', 'Bistrița', 24.50, 47.13, 'BIS'], ['BT', 'Botoșani', 'Botoșani', 26.67, 47.75, 'BOT'],
    ['BR', 'Brăila', 'Brăila', 27.97, 45.27, 'BRA'], ['BZ', 'Buzău', 'Buzău', 26.82, 45.15, 'BZU'], ['CS', 'Caraș-Severin', 'Reșița', 21.89, 45.30, 'RES'],
    ['CL', 'Călărași', 'Călărași', 27.33, 44.20, 'CLR'], ['CV', 'Covasna', 'Sfântu Gheorghe', 25.79, 45.86, 'SFG'], ['DB', 'Dâmbovița', 'Târgoviște', 25.46, 44.93, 'TGV'],
    ['GR', 'Giurgiu', 'Giurgiu', 25.97, 43.90, 'GRG'], ['GJ', 'Gorj', 'Târgu Jiu', 23.27, 45.04, 'TGJ'], ['HR', 'Harghita', 'Miercurea Ciuc', 25.80, 46.36, 'MCU'],
    ['HD', 'Hunedoara', 'Deva', 22.90, 45.88, 'DVA'], ['IL', 'Ialomița', 'Slobozia', 27.37, 44.56, 'SLB'], ['MH', 'Mehedinți', 'Drobeta-Turnu Severin', 22.66, 44.63, 'DTS'],
    ['NT', 'Neamț', 'Piatra Neamț', 26.37, 46.93, 'PNT'], ['OT', 'Olt', 'Slatina', 24.37, 44.43, 'SLT'], ['SM', 'Satu Mare', 'Satu Mare', 22.88, 47.79, 'SMR'],
    ['SJ', 'Sălaj', 'Zalău', 23.06, 47.19, 'ZAL'], ['TR', 'Teleorman', 'Alexandria', 25.33, 43.97, 'ALX'], ['TL', 'Tulcea', 'Tulcea', 28.80, 45.18, 'TCE'],
    ['VS', 'Vaslui', 'Vaslui', 27.73, 46.64, 'VSL'], ['VL', 'Vâlcea', 'Râmnicu Vâlcea', 24.37, 45.10, 'RMV'], ['VN', 'Vrancea', 'Focșani', 27.18, 45.70, 'FCS'],
  ].map(([code, county, seat, lon, lat, tag]) => ({ code, county, seat, lon, lat, tag }));

  // Simplified outline of Romania, clockwise from the western tip (lon, lat).
  const BORDER = [
    [20.26, 46.13], [20.76, 46.27], [21.10, 46.40], [21.33, 46.63], [21.60, 46.93], [21.85, 47.25], [22.00, 47.40], [22.30, 47.75], [22.88, 47.95],
    [23.50, 47.98], [24.15, 47.92], [24.90, 47.73], [25.50, 47.90], [26.20, 48.00], [26.65, 48.26], [27.25, 48.10], [27.60, 47.75], [27.85, 47.15],
    [28.20, 46.80], [28.10, 46.45], [28.20, 45.95], [28.15, 45.45], [28.75, 45.25], [29.40, 45.40], [29.70, 45.20], [29.65, 44.80], [29.00, 44.55],
    [28.65, 44.15], [28.58, 43.74], [28.00, 43.85], [27.27, 44.12], [26.40, 44.05], [25.40, 43.63], [24.50, 43.72], [23.30, 43.85], [22.70, 44.25],
    [22.45, 44.70], [21.40, 44.78], [20.80, 45.47], [20.72, 45.80],
  ];

  const COS = Math.cos((46 * Math.PI) / 180);
  const U = 1000 / ((29.8 - 20.15) * COS);
  const proj = (lon, lat) => [(lon - 20.15) * COS * U, (48.35 - lat) * U];
  const MW = 1000;
  const MH = (48.35 - 43.6) * U;
  const POLY = BORDER.map(([lo, la]) => proj(lo, la));
  for (const c of COUNTIES) [c.x, c.y] = proj(c.lon, c.lat);
  const N = COUNTIES.length;
  const HMAX = 230;
  const DIST = 1700;

  function inside(x, y) {
    let ins = false;
    for (let i = 0, j = POLY.length - 1; i < POLY.length; j = i++) {
      const [xi, yi] = POLY[i];
      const [xj, yj] = POLY[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }

  /** Grid of points inside the outline, each with its weights towards the nearby counties. */
  function buildGrid(rowStep, colStep) {
    const rows = [];
    for (let y = 0; y <= MH; y += rowStep) {
      const segs = [];
      let cur = null;
      for (let x = -colStep; x <= MW + colStep; x += colStep) {
        if (inside(x, y)) {
          if (!cur) segs.push((cur = []));
          const inf = [];
          let best = 0;
          let bd = Infinity;
          for (let c = 0; c < N; c++) {
            const dx = x - COUNTIES[c].x;
            const dy = y - COUNTIES[c].y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bd) { bd = d2; best = c; }
            if (d2 > 170 * 170) continue;
            const w = 0.65 * Math.exp(-d2 / (2 * 40 * 40)) + 0.35 * Math.exp(-d2 / (2 * 70 * 70));
            if (w > 0.01) inf.push(c, w);
          }
          cur.push({ x, y, inf, near: best, xn: x / MW });
        } else cur = null;
      }
      if (segs.length) rows.push({ y, segs });
    }
    return rows;
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, S0 = 1, cx = 0, cy = 0, mobile = false;
    let rows = [];
    const LB = [];

    function resize() {
      dpr = Math.min(1.75, devicePixelRatio || 1);
      W = innerWidth;
      H = innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      mobile = W <= 900;
      if (mobile) {
        S0 = Math.min((W * 0.98) / 1000, (H * 0.5) / MH);
        cx = W * 0.5;
        cy = H * 0.32;
      } else {
        const CL = W * 0.3;
        const CW = W - CL;
        S0 = Math.min((CW * 0.66) / 1000, (H * 0.86) / MH);
        cx = CL + CW * 0.575;
        cy = H * 0.52;
      }
      rows = buildGrid(Math.max(7, 7 / S0), Math.max(3.5, 3.2 / S0));
    }

    let cam = { tilt: 0.62, yaw: 0, zoom: 1, fx: 0, fy: 0 };
    let ct = 0, st = 1, cyw = 1, sy = 0, S = 1;
    function setCam(c) {
      cam = c;
      ct = Math.cos(c.tilt); st = Math.sin(c.tilt);
      cyw = Math.cos(c.yaw); sy = Math.sin(c.yaw);
      S = S0 * c.zoom;
    }
    /** map (x, y, height) -> screen [x, y, scale] */
    function P(x, y, z) {
      const dx = x - (MW / 2 + cam.fx);
      const dy = y - (MH / 2 + cam.fy);
      const rx = dx * cyw - dy * sy;
      const ry = dx * sy + dy * cyw;
      const yy = ry * ct - z * st;
      const depth = ry * st + z * ct;
      const p = DIST / (DIST - depth * 0.6);
      return [cx + rx * p * S, cy + yy * p * S, p];
    }

    const heights = new Map();
    let lastV = [];
    function heightAt(pt, v, pulse) {
      let h = 0;
      for (let i = 0; i < pt.inf.length; i += 2) h += v[pt.inf[i]] * pt.inf[i + 1];
      return HMAX * Math.min(1.15, h) * pulse;
    }
    /** Height at a county seat (for labels and markers). */
    function seatHeight(c, v, pulse) {
      let h = 0;
      const cc = COUNTIES[c];
      for (let k = 0; k < N; k++) {
        const dx = cc.x - COUNTIES[k].x;
        const dy = cc.y - COUNTIES[k].y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 170 * 170) continue;
        h += v[k] * (0.65 * Math.exp(-d2 / 3200) + 0.35 * Math.exp(-d2 / 9800));
      }
      return HMAX * Math.min(1.15, h) * pulse;
    }

    /** Draw one frame. f = {cam, v[N], rgb[N][3], alpha, reveal, sweep, t, ...extras} */
    function draw(f) {
      setCam(f.cam);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const pulse = f.still ? 1 : 1 + 0.04 * Math.sin(f.t * 0.0012);

      // faint background grid
      ctx.strokeStyle = 'rgba(160,190,230,.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -200; x <= MW + 200; x += 100) { const a = P(x, -150, 0); const b = P(x, MH + 150, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      for (let y = -150; y <= MH + 150; y += 100) { const a = P(-200, y, 0); const b = P(MW + 200, y, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();

      if (f.sweep) drawSweep(f);

      const revealY = f.reveal ?? Infinity;
      ctx.lineJoin = 'round';
      for (const row of rows) {
        if (row.y > revealY) break;
        for (const seg of row.segs) {
          const top = new Array(seg.length);
          const base = new Array(seg.length);
          for (let i = 0; i < seg.length; i++) {
            const pt = seg[i];
            const h = heightAt(pt, f.v, pulse);
            top[i] = P(pt.x, pt.y, h);
            base[i] = P(pt.x, pt.y, 0);
          }
          // occlude what is behind
          ctx.beginPath();
          ctx.moveTo(top[0][0], top[0][1]);
          for (let i = 1; i < top.length; i++) ctx.lineTo(top[i][0], top[i][1]);
          for (let i = base.length - 1; i >= 0; i--) ctx.lineTo(base[i][0], base[i][1] + 2);
          ctx.closePath();
          ctx.fillStyle = 'rgba(5,8,13,.96)';
          ctx.fill();
          // the line itself, coloured by the nearest county
          let i = 0;
          while (i < seg.length - 1) {
            const c = seg[i].near;
            let j = i + 1;
            while (j < seg.length - 1 && seg[j].near === c) j++;
            const [r, g, b] = f.rgb[c];
            const a = f.alpha * (0.38 + 0.62 * Math.min(1, f.v[c] * 1.35)) * (f.dim ? f.dim[c] : 1);
            ctx.strokeStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(top[i][0], top[i][1]);
            for (let k = i + 1; k <= j; k++) ctx.lineTo(top[k][0], top[k][1]);
            ctx.stroke();
            i = j;
          }
        }
      }
      if (f.reveal !== undefined && f.reveal < MH) {
        const a = P(-50, f.reveal, 0);
        const b = P(MW + 50, f.reveal, 0);
        ctx.strokeStyle = 'rgba(61,220,151,.8)';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#3ddc97';
        ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.shadowBlur = 0;
      }

      lastV = f.v;
      heights.clear();
      for (let c = 0; c < N; c++) heights.set(c, seatHeight(c, f.v, pulse));
      if (f.roads) drawRoads(f.roads);
      if (f.arcs) drawArcs(f.arcs);
      if (f.boxes) drawBoxes(f.boxes);
      if (f.rings !== undefined && f.rings !== null) drawRings(f.rings, f.t, f.ringAlpha ?? 1);
      LB.length = 0;
      if (f.labels && f.labelAlpha > 0.02) for (const l of f.labels) label(l, f.labelAlpha);
    }

    function drawSweep(f) {
      const c = COUNTIES[0];
      const o = P(c.x - 40, c.y - 200, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 130; r <= 650; r += 130) {
        ctx.strokeStyle = `rgba(61,220,151,${(0.08 * f.sweep).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(o[0], o[1], r * S, r * S * ct, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const ang = (f.t * 0.0006) % (Math.PI * 2);
      for (let k = 0; k < 24; k++) {
        const a = ang - k * 0.02;
        ctx.strokeStyle = `rgba(61,220,151,${((0.22 * (1 - k / 24)) * f.sweep).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(o[0], o[1]);
        ctx.lineTo(o[0] + Math.cos(a) * 650 * S, o[1] + Math.sin(a) * 650 * S * ct);
        ctx.stroke();
      }
      ctx.restore();
    }

    const seatTop = (c, lift = 0) => { const cc = COUNTIES[c]; return P(cc.x, cc.y, (heights.get(c) ?? 0) + lift); };

    /** Arcs between stops, drawn up to `prog` (0..1). a = {stops:[c...], prog, color, alpha} */
    function drawArcs(a) {
      const pts = a.stops;
      const total = pts.length - 1;
      ctx.save();
      ctx.strokeStyle = a.color;
      ctx.globalAlpha = a.alpha;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = a.color;
      ctx.shadowBlur = 10;
      for (let i = 0; i < total; i++) {
        const local = Math.max(0, Math.min(1, a.prog * total - i));
        if (!local) break;
        const A = COUNTIES[pts[i]];
        const B = COUNTIES[pts[i + 1]];
        const ha = heights.get(pts[i]) ?? 0;
        const hb = heights.get(pts[i + 1]) ?? 0;
        const d = Math.hypot(A.x - B.x, A.y - B.y);
        ctx.beginPath();
        for (let k = 0; k <= 30 * local; k++) {
          const t = k / 30;
          const z = ha + (hb - ha) * t + Math.sin(Math.PI * t) * (40 + d * 0.35);
          const p = P(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, z);
          k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
        }
        ctx.stroke();
      }
      ctx.restore();
      for (const c of pts) {
        const p = seatTop(c);
        ctx.fillStyle = a.color;
        ctx.globalAlpha = a.alpha;
        ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    /** Flat roads: r = {naive:[c...], lira:[c...], prog, alpha} (both start and end at home). */
    function drawRoads(r) {
      const path = (list, prog, style, dash, width) => {
        const n = list.length - 1;
        ctx.save();
        ctx.globalAlpha = r.alpha;
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        ctx.shadowColor = style;
        ctx.shadowBlur = dash.length ? 0 : 12;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const local = Math.max(0, Math.min(1, prog * n - i));
          if (!local) break;
          const A = COUNTIES[list[i]];
          const B = COUNTIES[list[i + 1]];
          const a = P(A.x, A.y, 2);
          const b = P(A.x + (B.x - A.x) * local, A.y + (B.y - A.y) * local, 2);
          if (i === 0) ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
        }
        ctx.stroke();
        ctx.restore();
      };
      path(r.naive, r.prog, '#ff5f78', [6, 7], 2);
      path(r.lira, r.prog, '#3ddc97', [], 3);
      const h = P(COUNTIES[r.lira[0]].x, COUNTIES[r.lira[0]].y, 2);
      ctx.save();
      ctx.globalAlpha = r.alpha;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(h[0], h[1], 5 + Math.sin(performance.now() / 300) * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    /** Cost stacks and net revenue columns per stop: b = {items:[{c, stack:[[lei,color]...], net, cost}], scale, alpha, be} */
    function drawBoxes(b) {
      for (const it of b.items) {
        const cc = COUNTIES[it.c];
        const base = P(cc.x - 8, cc.y, 0);
        const baseN = P(cc.x + 8, cc.y, 0);
        const w = 12 * S0 * cam.zoom * base[2];
        let y = base[1];
        ctx.save();
        ctx.globalAlpha = b.alpha;
        for (const [lei, col] of it.stack) {
          const hgt = lei * b.scale * base[2];
          ctx.fillStyle = col;
          ctx.fillRect(base[0] - w / 2, y - hgt, w, hgt);
          ctx.fillStyle = 'rgba(0,0,0,.25)';
          ctx.fillRect(base[0] + w / 2, y - hgt + 3, 4, hgt);
          y -= hgt;
        }
        const nh = it.net * b.scale * baseN[2];
        ctx.fillStyle = '#3ddc97';
        ctx.shadowColor = '#3ddc97';
        ctx.shadowBlur = 14;
        ctx.fillRect(baseN[0] - w / 2, baseN[1] - nh, w, nh);
        ctx.shadowBlur = 0;
        if (b.be) {
          const ch = it.cost * b.scale * baseN[2];
          ctx.strokeStyle = '#fff';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(base[0] - w, baseN[1] - ch);
          ctx.lineTo(baseN[0] + w, baseN[1] - ch);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawRings(c, t, alpha) {
      const p = seatTop(c);
      for (let k = 0; k < 3; k++) {
        const ph = ((t / 1400 + k / 3) % 1);
        ctx.strokeStyle = `rgba(255,95,120,${((1 - ph) * 0.8 * alpha).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], (14 + ph * 60) * cam.zoom, (14 + ph * 60) * cam.zoom * ct, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    /** Label with a leader line; moves up when it would cover another one. l = {c, text, color, big, first} */
    function label(l, alpha) {
      const p = seatTop(l.c);
      const fs = mobile ? 11 : l.big ? 13 : 12;
      ctx.font = `600 ${fs}px "JetBrains Mono", monospace`;
      const text = l.text.toLocaleUpperCase('ro-RO');
      const tw = ctx.measureText(text).width;
      const bw = tw + 16;
      const bh = fs + 12;
      let bx = Math.max(8, Math.min(W - bw - 8, p[0] - bw / 2));
      let by = p[1] - 34 - bh;
      for (let k = 0; k < 6 && LB.some((r) => bx < r[0] + r[2] && bx + bw > r[0] && by < r[1] + r[3] && by + bh > r[1]); k++) by -= bh + 6;
      if (l.skipOverlap && LB.some((r) => bx < r[0] + r[2] && bx + bw > r[0] && by < r[1] + r[3] && by + bh > r[1])) return;
      if (mobile) by = Math.max(74, by);
      LB.push([bx, by, bw, bh]);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = l.color || 'rgba(241,245,249,.55)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], by + bh); ctx.stroke();
      ctx.fillStyle = 'rgba(5,8,13,.86)';
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 7); ctx.fill();
      ctx.strokeStyle = l.color || 'rgba(214,232,255,.25)';
      ctx.stroke();
      ctx.fillStyle = l.color || '#f1f5f9';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 8, by + bh / 2 + 1);
      ctx.fillStyle = l.color || '#f1f5f9';
      ctx.beginPath(); ctx.arc(p[0], p[1], 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    /** County nearest to a screen point (by its relief peak), within 26px. */
    function pick(mx, my) {
      let best = -1;
      let bd = Infinity;
      for (let c = 0; c < N; c++) {
        const p = seatTop(c);
        const d = (p[0] - mx) ** 2 + (p[1] - my) ** 2;
        if (d > 26 * 26) continue;
        const score = d / (1 + 3 * (lastV[c] || 0)) ** 2; // two close peaks: the taller one wins
        if (score < bd) { bd = score; best = c; }
      }
      return best;
    }

    resize();
    addEventListener('resize', resize);
    return { draw, pick, get mobile() { return mobile; } };
  }

  /** Straight-line km between two counties' seats. */
  function km(a, b) {
    const A = COUNTIES[a], B = COUNTIES[b];
    const R = 6371, t = Math.PI / 180;
    const dLat = (B.lat - A.lat) * t, dLon = (B.lon - A.lon) * t;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(A.lat * t) * Math.cos(B.lat * t) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  window.LiraMap = { COUNTIES, MH, create, km };
})();
