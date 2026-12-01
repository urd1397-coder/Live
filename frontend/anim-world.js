'use strict';
/* anim-world.js — خلفيات بطبقات (سماء/جبال أو مباني/أرض بمنظور) وإنفوغرافيك مرسوم برمجياً (ساعة، بطارية، مخطط، حرارة، عدّاد، خريطة، قائمة). */
const World = (() => {
  const S = Math.sin, C = Math.cos;
  const GY = .72;   // خط الأرض كنسبة من الارتفاع
  const rnd = (i, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  const toLat = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const num = v => { const m = toLat(v).replace(/[,٬]/g, '').match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  const lin = (ctx, y0, y1, a, b) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  const ENVS = {
    dark: { sky: ['#04070d', '#132238'], gnd: ['#1a2431', '#090d13'], far: '#0c1522', mid: '#0f1b2b', kind: 'night' },
    snow: { sky: ['#7d97ac', '#e3ecf2'], gnd: ['#f4f8fb', '#c5d3de'], far: '#9db3c4', mid: '#bccbd8', kind: 'snow' },
    sea: { sky: ['#0a2033', '#4b93b3'], gnd: ['#126283', '#06283c'], far: '#0e4660', mid: '#0b3a52', kind: 'sea' },
    interior: { sky: ['#2b3038', '#434a55'], gnd: ['#6b5642', '#3a2d22'], far: '#2b3038', mid: '#2b3038', kind: 'room' },
    desert: { sky: ['#d98a42', '#f8dca0'], gnd: ['#e0ad67', '#a9742f'], far: '#c98a4c', mid: '#d79d58', kind: 'desert' },
    city: { sky: ['#171c35', '#6a5584'], gnd: ['#2b2e38', '#14161c'], far: '#1d2140', mid: '#141730', kind: 'city' },
    prison: { sky: ['#2a3038', '#46505b'], gnd: ['#59606a', '#2b3037'], far: '#2a3038', mid: '#2a3038', kind: 'room' },
    forest: { sky: ['#0a141d', '#16293b'], gnd: ['#2b4a2f', '#10200f'], far: '#1c3a2a', mid: '#15301f', kind: 'forest' }
  };
  function ridge(ctx, W, y, amp, col, seed, off, f = 1) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-10, y + 10);
    for (let x = -10; x <= W + 10; x += 12) { const xx = x + off; ctx.lineTo(x, y - amp * (.55 + .3 * S(xx * .004 * f + seed) + .22 * S(xx * .011 * f + seed * 2.1) + .1 * S(xx * .027 * f + seed * 3.3))); }
    ctx.lineTo(W + 10, y + 10); ctx.closePath(); ctx.fill();
  }
  function pines(ctx, W, gy, col, size, seed, off, density) {
    ctx.fillStyle = col; for (let i = 0; i < density; i++) { const x = ((rnd(i, seed) * (W + 200) - off * 1) % (W + 200) + W + 200) % (W + 200) - 100, s = size * (.6 + rnd(i, seed + 4) * .8), y = gy - rnd(i, seed + 7) * size * .15;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x, y - s * (1.05 + k * .38)); ctx.lineTo(x - s * (.5 - k * .09), y - s * (k * .38)); ctx.lineTo(x + s * (.5 - k * .09), y - s * (k * .38)); ctx.closePath(); ctx.fill(); } ctx.fillRect(x - s * .05, y - s * .05, s * .1, s * .1); }
  }
  function skyline(ctx, W, gy, col, hMax, seed, off, win, age) {
    let x = -((off % 1000) + 1000) % 1000 - 40; let i = 0; while (x < W + 40) { const w = 70 + rnd(i, seed) * 90, h = hMax * (.35 + rnd(i, seed + 3) * .65); ctx.fillStyle = col; ctx.fillRect(x, gy - h, w, h + 4);
      if (win) { for (let wy = gy - h + 18; wy < gy - 14; wy += 26) for (let wx = x + 10; wx < x + w - 14; wx += 20) { const on = rnd(wx * .1 + wy, seed + i) > .55; if (on) { ctx.fillStyle = `rgba(255,214,120,${.55 + .35 * S(age * 2 + wx)})`; ctx.fillRect(wx, wy, 9, 13); } } }
      x += w + 4 + rnd(i, seed + 9) * 14; i++; }
  }
  /* الخلفية الكاملة: تُرجع y لخط الأرض */
  const SKY = [['#5b5a8c', '#ffb27a'], ['#3d86d6', '#bfe2ff'], ['#2c2a5e', '#ff7a4a'], ['#04070f', '#122238']];
  const mixc = (a, b, k) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')'; };
  const skyAt = tod => { const t = ((tod % 1) + 1) % 1 * 4, i = Math.floor(t) % 4, k = t - Math.floor(t), a = SKY[i], b = SKY[(i + 1) % 4]; return [mixc(a[0], b[0], k), mixc(a[1], b[1], k)]; };
  const nightOf = tod => .5 - .5 * Math.cos((tod - .25) * Math.PI * 2);
  function celestial(ctx, W, H, gy, tod, nf) {
    const t = ((tod % 1) + 1) % 1; for (let i = 0; i < 70 && nf > .3; i++) { const tw = .4 + .6 * Math.abs(S(i * 3 + t * 40)); ctx.fillStyle = `rgba(255,255,255,${tw * nf * nf * .85})`; ctx.fillRect(rnd(i) * W, rnd(i, 2) * gy * .62, 2 + rnd(i, 3) * 2, 2 + rnd(i, 3) * 2); }
    const body = (p, moon) => { if (p < -.03 || p > 1.03) return; const x = W * (.08 + .84 * p), y = gy - Math.sin(Math.max(0, Math.min(1, p)) * Math.PI) * H * .5 - H * .02, r = W * (moon ? .05 : .06);
      const g = ctx.createRadialGradient(x, y, r * .3, x, y, r * 5); g.addColorStop(0, moon ? 'rgba(200,220,255,.5)' : 'rgba(255,230,160,.65)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
      ctx.fillStyle = moon ? '#e9effb' : '#fff3c4'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); if (moon) { ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.beginPath(); ctx.arc(x - r * .3, y + r * .25, r * .3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x + r * .35, y - r * .3, r * .2, 0, 7); ctx.fill(); } };
    body(t / .5, false); body((t - .5) / .5, true);
  }
  function bg(ctx, W, H, env, age, pan, gyO, tod) {
    const E = ENVS[env] || ENVS.dark, gy = gyO != null ? gyO : H * GY, off = age * 10 + (pan || 0), hasT = typeof tod === 'number', nf = hasT ? nightOf(tod) : (E.kind === 'night' || E.kind === 'city' ? 1 : 0);
    if (E.kind === 'room') { room(ctx, W, H, gy, age, pan || 0, env === 'prison'); return gy; }
    const sk = hasT ? skyAt(tod) : E.sky; ctx.fillStyle = lin(ctx, 0, gy, sk[0], sk[1]); ctx.fillRect(0, 0, W, gy + 2);
    if (hasT) { celestial(ctx, W, H, gy, tod, nf); }
    if (!hasT && (E.kind === 'night' || E.kind === 'city')) { for (let i = 0; i < 55; i++) { const tw = .35 + .65 * Math.abs(S(age * 1.4 + i)); ctx.fillStyle = `rgba(255,255,255,${tw * .8})`; ctx.fillRect(rnd(i) * W, rnd(i, 2) * gy * .6, 2 + rnd(i, 3) * 2, 2 + rnd(i, 3) * 2); } }
    if (!hasT && (E.kind === 'night' || E.kind === 'sea')) { const mx = W * .78, my = H * .13; const g = ctx.createRadialGradient(mx, my, 10, mx, my, W * .3); g.addColorStop(0, 'rgba(210,225,255,.45)'); g.addColorStop(1, 'rgba(210,225,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, gy); ctx.fillStyle = '#e8eefb'; ctx.beginPath(); ctx.arc(mx, my, W * .055, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.beginPath(); ctx.arc(mx - W * .012, my + W * .01, W * .012, 0, 7); ctx.fill(); }
    if (!hasT && E.kind === 'desert') { const g = ctx.createRadialGradient(W * .3, gy - H * .06, 10, W * .3, gy - H * .06, W * .5); g.addColorStop(0, 'rgba(255,240,190,.9)'); g.addColorStop(1, 'rgba(255,200,120,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, gy); ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(W * .3, gy - H * .06, W * .08, 0, 7); ctx.fill(); }
    if (!hasT && E.kind === 'snow') { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(W * .72, H * .14, W * .05, 0, 7); ctx.fill(); }
    if (E.kind === 'city') { const g = ctx.createLinearGradient(0, gy - H * .3, 0, gy); g.addColorStop(0, 'rgba(255,150,120,0)'); g.addColorStop(1, 'rgba(255,150,120,.35)'); ctx.fillStyle = g; ctx.fillRect(0, gy - H * .3, W, H * .3); }
    // طبقات بعيدة ومتوسطة
    if (E.kind === 'city') { skyline(ctx, W, gy, E.far, H * .3, 1, off * .15, false, age); skyline(ctx, W, gy, E.mid, H * .22, 5, off * .5, true, age); }
    else if (E.kind === 'sea') { ridge(ctx, W, gy, H * .05, E.far, 2, off * .1); }
    else if (E.kind === 'desert') { ridge(ctx, W, gy, H * .12, E.far, 3, off * .15, .6); ridge(ctx, W, gy + 6, H * .07, E.mid, 7, off * .4, .9); }
    else if (E.kind === 'forest') { ridge(ctx, W, gy, H * .16, E.far, 6, off * .15, .7); pines(ctx, W, gy + 8, E.mid, H * .16, 11, off * .5, 16); pines(ctx, W, gy + 14, '#0d2016', H * .2, 5, off * .9, 9); }
    else { ridge(ctx, W, gy, H * .2, E.far, 4, off * .15, .7); ridge(ctx, W, gy + 4, H * .11, E.mid, 9, off * .4); pines(ctx, W, gy + 8, E.kind === 'snow' ? '#3a5568' : '#07101a', H * .11, 3, off * .9, 14); }
    // الأرض
    ctx.fillStyle = lin(ctx, gy, H, E.gnd[0], E.gnd[1]); ctx.fillRect(0, gy, W, H - gy);
    if (E.kind === 'sea') { for (let r = 0; r < 12; r++) { const k = r / 12, y = gy + Math.pow(k, 1.6) * (H - gy), amp = 3 + k * 16; ctx.strokeStyle = `rgba(255,255,255,${.06 + k * .16})`; ctx.lineWidth = 1.5 + k * 3; ctx.beginPath(); for (let x = 0; x <= W; x += 16) { const yy = y + S(x * (.012 - k * .006) + age * (1 + k) + r) * amp; x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); } ctx.stroke(); } }
    else if (E.kind === 'city') { ctx.fillStyle = 'rgba(255,255,255,.55)'; for (let i = -1; i < 8; i++) { const k = ((i + (off * .006) % 1) / 7), y = gy + Math.pow(Math.max(0, k), 2) * (H - gy) * .98; if (y > gy && y < H) { const wd = 8 + k * 40, hh = 3 + k * 18; ctx.fillRect(W / 2 - wd / 2, y, wd, hh); } } ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(0, gy, W, 5); }
    else { for (let i = 0; i < 9; i++) { const k = i / 9, y = gy + Math.pow(k, 1.7) * (H - gy); ctx.fillStyle = E.kind === 'snow' ? `rgba(120,150,175,${.05 + k * .08})` : `rgba(0,0,0,${.05 + k * .08})`; ctx.fillRect(0, y, W, 2 + k * 6); } if (E.kind === 'snow') { ctx.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 10; i++) { const x = rnd(i, 5) * W, y = gy + 14 + rnd(i, 6) * (H - gy) * .8; ctx.beginPath(); ctx.ellipse(x, y, 60 + rnd(i, 8) * 120, 8 + rnd(i, 9) * 16, 0, 0, 7); ctx.fill(); } } }
    const f = ctx.createLinearGradient(0, gy - H * .06, 0, gy + H * .05); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(.5, E.kind === 'snow' ? 'rgba(255,255,255,.55)' : 'rgba(180,200,230,.12)'); f.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = f; ctx.fillRect(0, gy - H * .06, W, H * .11);
    return gy;
  }
  function room(ctx, W, H, gy, age, pan, prison) {
    const px = -((pan || 0) * .9 % 1e6); ctx.fillStyle = lin(ctx, 0, gy, prison ? '#4d5560' : '#2a2f37', prison ? '#707a86' : '#434a56'); ctx.fillRect(0, 0, W, gy);
    ctx.strokeStyle = 'rgba(0,0,0,.14)'; ctx.lineWidth = 3; const bh = prison ? 70 : 0; if (bh) { for (let y = 0; y < gy; y += bh) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); for (let x = ((px % 180) + 180) % 180 - 180 + ((y / bh) % 2) * 90; x < W; x += 180) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + bh); ctx.stroke(); } } }
    else { ctx.strokeStyle = 'rgba(255,255,255,.04)'; for (let x = ((px % (W / 6)) + W / 6) % (W / 6) - W / 6; x < W; x += W / 6) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, gy); ctx.stroke(); } }
    const wx = ((W * .1 + px * 1.0) % (W * 1.6) + W * 1.6) % (W * 1.6) - W * .3, wy = H * .12, ww = W * .34, wh = H * .3;
    if (prison) { ctx.fillStyle = '#1d2228'; ctx.fillRect(wx, wy, ww * .8, wh * .7); ctx.fillStyle = '#0c0f12'; for (let i = 0; i < 7; i++) ctx.fillRect(wx + 8, wy + 10 + i * wh * .095, ww * .8 - 16, 10); ctx.strokeStyle = '#8c9199'; ctx.lineWidth = 8; ctx.strokeRect(wx, wy, ww * .8, wh * .7); }
    else { ctx.fillStyle = lin(ctx, wy, wy + wh, '#0b1830', '#27446d'); ctx.fillRect(wx, wy, ww, wh); ctx.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { ctx.globalAlpha = .4 + .5 * Math.abs(S(age + i)); ctx.fillRect(wx + rnd(i, 1) * ww, wy + rnd(i, 2) * wh * .7, 3, 3); } ctx.globalAlpha = 1; ctx.strokeStyle = '#161a20'; ctx.lineWidth = 12; ctx.strokeRect(wx, wy, ww, wh); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke(); }
    const lx = ((W * .74 + px * 1.0) % (W * 1.6) + W * 1.6) % (W * 1.6) - W * .3, g = ctx.createRadialGradient(lx, H * .2, 6, lx, H * .2, W * .5); g.addColorStop(0, 'rgba(255,214,140,.5)'); g.addColorStop(1, 'rgba(255,214,140,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, H * .15); ctx.stroke(); ctx.fillStyle = '#e9c27a'; ctx.beginPath(); ctx.moveTo(lx - 38, H * .19); ctx.lineTo(lx + 38, H * .19); ctx.lineTo(lx + 16, H * .15); ctx.lineTo(lx - 16, H * .15); ctx.fill();
    ctx.fillStyle = '#1b1d22'; ctx.fillRect(0, gy - 14, W, 14); ctx.fillStyle = lin(ctx, gy, H, prison ? '#5c626b' : '#6d5844', prison ? '#2a2e34' : '#2e231a'); ctx.fillRect(0, gy, W, H - gy);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; for (let x = ((px * 1.3 % 160) + 160) % 160 - 160; x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, H); ctx.stroke(); }
  }
  let grain = null;
  function addGrain(ctx, W, H, age) { if (!grain) { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'), d = x.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); grain = c; } ctx.save(); ctx.globalAlpha = .07; ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = ctx.createPattern(grain, 'repeat'); ctx.translate(Math.floor(age * 37) % 160, Math.floor(age * 53) % 160); ctx.fillRect(-160, -160, W + 320, H + 320); ctx.restore(); }
  function vignette(ctx, W, H) { const g = ctx.createRadialGradient(W / 2, H * .5, H * .3, W / 2, H * .5, H * .78); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }

  /* ---------- الإنفوغرافيك ---------- */
  const eo = t => { t = Math.max(0, Math.min(1, t)); return 1 - Math.pow(1 - t, 3); };
  const INK = '#23272f', RED = '#d6362b', GRN = '#2f9e5b', ORG = '#e8902b', BLU = '#2f6fe4';
  function txt(ctx, s, x, y, size, col, align, weight) { s = String(s); ctx.fillStyle = col || INK; ctx.font = `${weight || 900} ${size}px Cairo, Tajawal, sans-serif`; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.direction = /[؀-ۿ]/.test(s) ? 'rtl' : 'ltr'; ctx.fillText(s, x, y); }
  const KIND_BY_UNIT = [[/%|٪|بطاري|شحن|نسبة/, 'battery'], [/درجة|°|حرارة|برد|سخون/, 'thermo'], [/ثاني|دقيق|ساع|يوم|أيام|أسبوع|شهر|سنة|سنين|مهلة|موعد/, 'clock'], [/كم|كيلو|متر|ميل|مسافة|طريق/, 'map'], [/دولار|ريال|مال|ثمن|ألف|مليون|ذهب|\$/, 'bar']];
  const guessKind = text => { const t = String(text); const k = KIND_BY_UNIT.find(x => x[0].test(t)); return k ? k[1] : 'counter'; };
  const draws = {
    clock(ctx, w, h, I, k) {
      const r = Math.min(w, h) * .34, cy = -h * .06, v = num(I.value), turn = (isNaN(v) ? 3 : Math.min(v, 12)) * Math.PI * 2 * eo(k) * .35;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = r * .09; ctx.beginPath(); ctx.arc(0, cy, r, 0, 7); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.lineWidth = r * .045; ctx.beginPath(); ctx.moveTo(S(a) * r * .84, cy - C(a) * r * .84); ctx.lineTo(S(a) * r * .94, cy - C(a) * r * .94); ctx.stroke(); }
      ctx.fillStyle = 'rgba(214,54,43,.22)'; ctx.beginPath(); ctx.moveTo(0, cy); ctx.arc(0, cy, r * .8, -Math.PI / 2, -Math.PI / 2 + Math.min(turn, Math.PI * 2), false); ctx.fill();
      ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = r * .08; ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(S(turn / 12) * r * .5, cy - C(turn / 12) * r * .5); ctx.stroke(); ctx.strokeStyle = RED; ctx.lineWidth = r * .05; ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(S(turn) * r * .78, cy - C(turn) * r * .78); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, cy, r * .07, 0, 7); ctx.fill();
      txt(ctx, I.label || I.value, 0, h * .38, Math.min(w * .12, h * .17), RED);
    },
    battery(ctx, w, h, I, k) {
      const v = Math.max(0, Math.min(100, isNaN(num(I.value)) ? 20 : num(I.value))), cur = 100 + (v - 100) * eo(k), bw = w * .66, bh = h * .34, x = -bw / 2 - w * .03, y = -h * .2, col = cur > 50 ? GRN : cur > 20 ? ORG : RED, blink = cur <= 20 && S(k * 40 + 1) > 0;
      ctx.fillStyle = '#e6e6e6'; ctx.strokeStyle = INK; ctx.lineWidth = bh * .09; rr(ctx, x, y, bw, bh, bh * .14); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; rr(ctx, x + bw + 4, y + bh * .3, w * .035, bh * .4, 4); ctx.fill();
      ctx.fillStyle = blink ? '#ff8a80' : col; rr(ctx, x + bh * .08, y + bh * .08, Math.max(0, (bw - bh * .16) * cur / 100), bh * .84, bh * .1); ctx.fill();
      txt(ctx, Math.round(cur) + '%', 0, h * .3, Math.min(w * .2, h * .24), col === GRN ? GRN : RED); 
    },
    bar(ctx, w, h, I, k) {
      const d = (I.data && I.data.length ? I.data : (isNaN(num(I.value)) ? [3, 5, 8] : [num(I.value) * .3, num(I.value) * .55, num(I.value)])).slice(0, 6).map(Number), mx = Math.max(...d, 1), bw = w * .62 / d.length, base = h * .3, top = -h * .3;
      ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-w * .36, top - 10); ctx.lineTo(-w * .36, base); ctx.lineTo(w * .36, base); ctx.stroke();
      d.forEach((v, i) => { const kk = eo(k * 1.4 - i * .18), bh = (base - top) * (v / mx) * kk, x = -w * .31 + i * (bw + w * .02); ctx.fillStyle = i === d.length - 1 ? RED : BLU; rr(ctx, x, base - bh, bw * .86, bh, 6); ctx.fill(); });
      txt(ctx, I.label || I.value, 0, h * .42, Math.min(w * .11, h * .14), INK);
    },
    line(ctx, w, h, I, k) {
      const d = (I.data && I.data.length > 1 ? I.data : [5, 7, 6, 9, 4, 2]).map(Number), mx = Math.max(...d), mn = Math.min(...d), L = -w * .36, R = w * .36, T = -h * .3, B = h * .26, n = d.length;
      ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const y = T + (B - T) * i / 4; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); }
      const pt = i => [L + (R - L) * i / (n - 1), B - (B - T) * ((d[i] - mn) / ((mx - mn) || 1))], prog = eo(k) * (n - 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = d[n - 1] < d[0] ? RED : GRN; ctx.lineWidth = 9; ctx.beginPath(); let last = pt(0); ctx.moveTo(...last);
      for (let i = 1; i <= Math.ceil(prog); i++) { const p = pt(i), f = Math.min(1, prog - (i - 1)), q = pt(i - 1); last = [q[0] + (p[0] - q[0]) * f, q[1] + (p[1] - q[1]) * f]; ctx.lineTo(...last); } ctx.stroke(); ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(last[0], last[1], 14, 0, 7); ctx.fill();
      txt(ctx, I.label || I.value, 0, h * .4, Math.min(w * .11, h * .14), INK);
    },
    thermo(ctx, w, h, I, k) {
      const v = isNaN(num(I.value)) ? -20 : num(I.value), p = Math.max(0, Math.min(1, (v + 50) / 100)), tw = w * .12, th = h * .62, y0 = -h * .34, cur = (.5 + (p - .5) * eo(k)), cold = v < 10;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 5; rr(ctx, -tw / 2, y0, tw, th, tw / 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, y0 + th, tw * .95, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = cold ? BLU : RED; ctx.beginPath(); ctx.arc(0, y0 + th, tw * .72, 0, 7); ctx.fill(); const fh = th * cur; ctx.fillRect(-tw * .22, y0 + th - fh, tw * .44, fh);
      ctx.strokeStyle = INK; ctx.lineWidth = 3; for (let i = 0; i <= 8; i++) { const y = y0 + th * i / 8; ctx.beginPath(); ctx.moveTo(tw * .65, y); ctx.lineTo(tw * (i % 2 ? .95 : 1.25), y); ctx.stroke(); }
      txt(ctx, (Math.round(v) + '°'), w * .2, y0 + th * (1 - cur), Math.min(w * .17, h * .22), cold ? BLU : RED, 'left');
    },
    counter(ctx, w, h, I, k) {
      const v = num(I.value), hasN = !isNaN(v), shown = hasN ? (Number.isInteger(v) ? Math.round(v * eo(k)) : (v * eo(k)).toFixed(1)) : String(I.value || '');
      txt(ctx, shown, 0, -h * .06, Math.min(w * .3, h * .42), RED); ctx.fillStyle = INK; ctx.fillRect(-w * .3, h * .17, w * .6 * eo(k * 1.2), 8);
      if (I.label) txt(ctx, I.label, 0, h * .3, Math.min(w * .1, h * .13), INK);
    },
    map(ctx, w, h, I, k) {
      const A = [-w * .28, h * .2], B = [w * .28, -h * .2]; ctx.strokeStyle = 'rgba(0,0,0,.1)'; ctx.lineWidth = 2; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * w * .12, -h * .36); ctx.lineTo(i * w * .12, h * .36); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-w * .4, i * h * .1); ctx.lineTo(w * .4, i * h * .1); ctx.stroke(); }
      ctx.setLineDash([16, 14]); ctx.lineDashOffset = -k * 80; ctx.strokeStyle = RED; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...A); const cx = (A[0] + B[0]) / 2, cy = (A[1] + B[1]) / 2 - h * .25; ctx.quadraticCurveTo(cx, cy, A[0] + (B[0] - A[0]) * eo(k), A[1] + (B[1] - A[1]) * eo(k) - h * .0); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = BLU; ctx.beginPath(); ctx.arc(A[0], A[1], 16, 0, 7); ctx.fill(); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(B[0], B[1] - 14, 18, Math.PI * .85, Math.PI * .15 + Math.PI * 2); ctx.lineTo(B[0], B[1] + 18); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(B[0], B[1] - 14, 7, 0, 7); ctx.fill();
      txt(ctx, I.label || I.value, 0, h * .4, Math.min(w * .11, h * .14), INK);
    },
    check(ctx, w, h, I, k) {
      const items = (I.items && I.items.length ? I.items : [I.label || I.value || '—']).slice(0, 5), gap = Math.min(h * .17, (h * .74) / items.length), y0 = -((items.length - 1) * gap) / 2;
      items.forEach((it, i) => { const kk = eo(k * 1.6 - i * .25); if (kk <= 0) return; ctx.globalAlpha = Math.min(1, kk * 1.5); const y = y0 + i * gap, bad = /^[✗×x-]|بلا|لا |ناقص|نفد/.test(String(it)); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(w * .27, y - 18, 36, 36); ctx.strokeStyle = bad ? RED : GRN; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); if (bad) { ctx.moveTo(w * .27 + 6, y - 12); ctx.lineTo(w * .27 + 30, y + 12); ctx.moveTo(w * .27 + 30, y - 12); ctx.lineTo(w * .27 + 6, y + 12); } else { ctx.moveTo(w * .27 + 5, y); ctx.lineTo(w * .27 + 16, y + 12); ctx.lineTo(w * .27 + 36, y - 16); } ctx.stroke(); txt(ctx, it, w * .22, y, Math.min(w * .09, gap * .62), INK, 'right'); }); ctx.globalAlpha = 1;
    }
  };
  const KINDS = { clock: 'ساعة/مهلة', battery: 'بطارية', bar: 'أعمدة', line: 'منحنى', thermo: 'حرارة', counter: 'رقم كبير', map: 'خريطة/مسافة', check: 'قائمة' };
  /* لوحة ورقية فيها الرسم؛ cx,cy مركزها، scale للتصغير (ملصق عائم) */
  function info(ctx, W, H, I, age, cx, cy, scale) {
    if (!I || !I.kind || !draws[I.kind]) return; const k = Math.max(0, Math.min(1, (age - .15) / 1.7)), pop = eo(age / .4), cw = W * .8, ch = Math.min(H * .34, cw * .9);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.025 + (I.kind.length % 3) * .018); ctx.scale((scale || 1) * (.8 + .2 * pop), (scale || 1) * (.8 + .2 * pop)); ctx.globalAlpha = Math.min(1, age / .15);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = W * .03; ctx.shadowOffsetY = W * .012; ctx.fillStyle = '#f0eadc'; rr(ctx, -cw / 2, -ch / 2, cw, ch, W * .016); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(0,0,0,.035)'; for (let i = 0; i < 22; i++) ctx.fillRect(-cw / 2 + rnd(i, 3) * cw, -ch / 2 + rnd(i, 4) * ch, 2, 2);
    ctx.fillStyle = 'rgba(255,236,150,.8)'; [[-cw * .42, -ch / 2], [cw * .42, -ch / 2]].forEach(([x, y]) => { ctx.save(); ctx.translate(x, y); ctx.rotate(x < 0 ? -.5 : .5); ctx.fillRect(-W * .05, -W * .014, W * .1, W * .028); ctx.restore(); });
    ctx.save(); ctx.beginPath(); rr(ctx, -cw / 2, -ch / 2, cw, ch, W * .016); ctx.clip(); draws[I.kind](ctx, cw, ch, I, k); ctx.restore(); ctx.restore();
  }
  return { bg, info, vignette, addGrain, nightOf, skyAt, GY, KINDS, guessKind, num, ENVS };
})();
