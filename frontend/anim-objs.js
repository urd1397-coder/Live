'use strict';
/* anim-objs.js — عناصر العالم المرسومة برمجياً (منظر جانبي): الأرض عند y=0 والأعلى سالب.
   حالة العنصر: x, open (باب 0..1), depth (حفرة 0..1), rot (دوران العجلات), reveal (قبو مكشوف 0..1), moving. */
const Objs = (() => {
  const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };
  const rnd = (i, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  const LABEL = { car: 'سيارة', house: 'بيت', cellar: 'قبو/مخزن', hole: 'حفرة', boat: 'قارب', tent: 'خيمة', tree: 'شجرة', pine: 'صنوبر', lamp: 'عمود إنارة', campfire: 'نار مخيم', crate: 'صندوق', barrel: 'برميل', sack: 'كيس', bed: 'سرير', table: 'طاولة', rock: 'صخرة', bench: 'مقعد', cell: 'زنزانة', icon: 'أيقونة' };
  const SIZE = { car: 880, house: 720, cellar: 240, hole: 240, boat: 640, tent: 420, tree: 300, pine: 220, lamp: 80, campfire: 140, crate: 150, barrel: 120, sack: 120, bed: 380, table: 300, rock: 200, bench: 300, cell: 620, icon: 220 };
  const doorOff = o => o.t === 'car' ? 60 : o.t === 'house' ? 115 : 0;
  function wheel(ctx, x, y, r, rot) {
    ctx.fillStyle = '#16171b'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#8d949e'; ctx.beginPath(); ctx.arc(x, y, r * .55, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3b3f47'; ctx.lineWidth = r * .09; for (let i = 0; i < 5; i++) { const a = rot + i * TAU / 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + C(a) * r * .55, y + S(a) * r * .55); ctx.stroke(); } ctx.fillStyle = '#c9ced6'; ctx.beginPath(); ctx.arc(x, y, r * .14, 0, TAU); ctx.fill();
  }
  function glowAt(ctx, x, y, r, rgb, a) { const g = ctx.createRadialGradient(x, y, 2, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }

  /* السيارة: تُرسم على مرحلتين حتى يظهر السائق من النافذة: back ثم (السائق) ثم front */
  function carBack(ctx, o, age) {
    const col = o.col || '#c0392b', bob = o.moving ? S(age * 14) * 2.2 : 0; ctx.save(); ctx.translate(0, bob);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, 6 - bob, 470, 20, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-440, -80); ctx.lineTo(-440, -165); ctx.quadraticCurveTo(-440, -190, -400, -192); ctx.lineTo(-250, -200); ctx.lineTo(-170, -285); ctx.quadraticCurveTo(-150, -305, -110, -305); ctx.lineTo(120, -305); ctx.quadraticCurveTo(160, -305, 185, -280); ctx.lineTo(270, -200); ctx.lineTo(400, -185); ctx.quadraticCurveTo(445, -178, 445, -140); ctx.lineTo(445, -80); ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(0, -305, 0, -60); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = '#101216'; ctx.fillRect(-445, -92, 890, 22);
    ctx.fillStyle = '#27323d'; poly(ctx, [[-150, -270], [-110, -292], [110, -292], [150, -270], [235, -205], [-235, -205]]); ctx.fill();   // فتحة النافذة (داخل داكن)
    ctx.fillStyle = '#3a2f2a'; rr(ctx, -150, -160, 120, 100, 14); ctx.fill();   // مقعد
    ctx.restore();
  }
  function carFront(ctx, o, age, night) {
    const bob = o.moving ? S(age * 14) * 2.2 : 0, col = o.col || '#c0392b'; ctx.save(); ctx.translate(0, bob);
    ctx.fillStyle = 'rgba(190,225,255,.22)'; poly(ctx, [[-150, -270], [-110, -292], [110, -292], [150, -270], [235, -205], [-235, -205]]); ctx.fill();   // زجاج
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-235, -205); ctx.lineTo(235, -205); ctx.moveTo(10, -292); ctx.lineTo(10, -205); ctx.stroke();
    const k = o.open || 0;   // الباب: عرضه يضيق نحو المفصل عند الفتح ويظهر سطحه الداخلي
    const hx = 130, w = 270 * (1 - .78 * k), x0 = hx - w, sk = k * 24;
    if (k > 0) { ctx.fillStyle = '#1c1f24'; poly(ctx, [[-140, -200], [hx, -200], [hx, -88], [-140, -88]]); ctx.fill(); }
    ctx.fillStyle = k > 0 ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,0)'; ctx.fillStyle = col; poly(ctx, [[x0, -200 - sk], [hx, -200], [hx, -88], [x0, -88 + sk]]); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 4; ctx.stroke();
    if (k < .5) { ctx.fillStyle = '#d9dde3'; rr(ctx, x0 + 22, -176, 42, 9, 4); ctx.fill(); }
    ctx.fillStyle = '#fff4c6'; rr(ctx, 405, -160, 40, 28, 8); ctx.fill(); ctx.fillStyle = '#ff5a4d'; rr(ctx, -445, -165, 22, 26, 6); ctx.fill();
    wheel(ctx, -290, -75, 75, o.rot || 0); wheel(ctx, 290, -75, 75, o.rot || 0);
    ctx.restore();
    o._lights = night > .15 ? [[440, -146 + bob]] : null;
  }
  function house(ctx, o, age, night) {
    const col = o.col || '#d9c7a1', open = o.open || 0; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 6, 400, 18, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.fillRect(-360, -460, 720, 460); const g = ctx.createLinearGradient(-360, 0, 360, 0); g.addColorStop(0, 'rgba(0,0,0,.18)'); g.addColorStop(.5, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.22)'); ctx.fillStyle = g; ctx.fillRect(-360, -460, 720, 460);
    ctx.fillStyle = '#7b3b2c'; poly(ctx, [[-420, -455], [0, -720], [420, -455]]); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.18)'; poly(ctx, [[0, -720], [420, -455], [0, -455]]); ctx.fill();
    ctx.fillStyle = '#5b3a2e'; ctx.fillRect(210, -640, 60, 120);
    if (night > .1 || true) { const lit = night > .25; [-250, -120].forEach((wx, i) => { ctx.fillStyle = lit ? '#ffd27a' : '#9ec3d9'; rr(ctx, wx - 45, -330, 90, 100, 6); ctx.fill(); ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = 8; ctx.stroke(); ctx.beginPath(); ctx.moveTo(wx, -330); ctx.lineTo(wx, -230); ctx.moveTo(wx - 45, -280); ctx.lineTo(wx + 45, -280); ctx.stroke(); }); }
    const dx = 115; ctx.fillStyle = open > 0 ? '#2a1d14' : '#6b4a35'; ctx.fillRect(dx - 60, -285, 120, 285);
    if (open > 0) { glowAt(ctx, dx, -150, 160, '255,205,120', .55 * open); }
    const w = 120 * (1 - .8 * open); ctx.fillStyle = '#6b4a35'; ctx.fillRect(dx - 60, -285, w, 285); ctx.strokeStyle = '#3d2a1d'; ctx.lineWidth = 5; ctx.strokeRect(dx - 60, -285, w, 285); ctx.fillStyle = '#e0b84a'; ctx.beginPath(); ctx.arc(dx - 60 + w - 14, -140, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a8f96'; ctx.fillRect(-340, -12, 680, 12);
    for (let i = 0; i < 3; i++) { const t = (age * .25 + i * .33) % 1; ctx.fillStyle = `rgba(210,215,225,${.5 * (1 - t)})`; ctx.beginPath(); ctx.arc(240 + S(t * 5 + i) * 18, -740 - t * 140, 22 + t * 34, 0, TAU); ctx.fill(); }
    if (night > .25) glowAt(ctx, -185, -280, 200, '255,200,110', .35 * night);
  }
  function cellarHatch(ctx, o) {
    const k = o.open || 0; ctx.fillStyle = '#5a4630'; poly(ctx, [[-110, 0], [110, 0], [90, -34], [-90, -34]]); ctx.fill();
    ctx.fillStyle = '#2a2018'; poly(ctx, [[-90, -34], [90, -34], [70, -50], [-70, -50]]); if (k > 0) ctx.fill();
    ctx.fillStyle = '#7a6040'; const lift = k * 40; poly(ctx, [[-110, 0], [-110 + lift, -34 - lift], [-10 + lift, -34 - lift], [-10, 0]]); ctx.fill(); poly(ctx, [[110, 0], [110 - lift, -34 - lift], [10 - lift, -34 - lift], [10, 0]]); ctx.fill();
    ctx.strokeStyle = '#2e2216'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
  }
  /* مقطع القبو تحت الأرض (يُرسم فوق الأرض قبل الشخصيات) */
  function cellarCut(ctx, o, age) {
    const r = o.reveal || 0; if (r <= 0) return; ctx.save(); ctx.globalAlpha = Math.min(1, r * 1.4); const L = -140, R = 760, B = 470;
    const g = ctx.createLinearGradient(0, 0, 0, B); g.addColorStop(0, '#2c2620'); g.addColorStop(1, '#14110e'); ctx.fillStyle = g; ctx.fillRect(L, 0, R - L, B);
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 3; for (let y = 40; y < B; y += 44) { ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); for (let x = L + ((y / 44) % 2) * 60; x < R; x += 120) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 44); ctx.stroke(); } }
    ctx.fillStyle = '#3a2f26'; ctx.fillRect(L, B - 24, R - L, 24); ctx.fillStyle = '#1a1511'; ctx.fillRect(L - 30, 0, 30, B); ctx.fillRect(R, 0, 30, B);
    // درج
    ctx.fillStyle = '#6b5236'; for (let i = 0; i < 12; i++) { const x = 60 + i * 28, y = 30 + i * 36; ctx.fillRect(x, y, 70, 12); ctx.fillStyle = '#4a3825'; ctx.fillRect(x, y + 12, 8, 24); ctx.fillStyle = '#6b5236'; }
    // رفوف ومخازن
    ctx.fillStyle = '#4a3825'; for (let s = 0; s < 3; s++) { ctx.fillRect(470, 90 + s * 110, 250, 14); for (let j = 0; j < 5; j++) { const c = ['#b5523b', '#6b8e4e', '#c9a227', '#4a7aa5'][(j + s) % 4]; ctx.fillStyle = c; rr(ctx, 485 + j * 46, 40 + s * 110 + (j % 2) * 8, 32, 50 - (j % 2) * 8, 6); ctx.fill(); ctx.fillStyle = '#4a3825'; } }
    ctx.fillStyle = '#7a5a3a'; rr(ctx, 520, B - 130, 120, 106, 6); ctx.fill(); ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 5; ctx.strokeRect(520, B - 130, 120, 106); rr(ctx, 650, B - 90, 90, 66, 6); ctx.fillStyle = '#6a4d30'; ctx.fill(); ctx.strokeRect(650, B - 90, 90, 66);
    glowAt(ctx, 300, 120, 360, '255,200,120', .28 + .04 * S(age * 9)); ctx.fillStyle = '#e8c35a'; ctx.beginPath(); ctx.arc(300, 120, 14, 0, TAU); ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(300, 0); ctx.lineTo(300, 106); ctx.stroke();
    ctx.restore();
  }
  function hole(ctx, o) {
    const d = Math.max(0, Math.min(1, o.depth || 0)); if (d <= 0) return; const w = 100 + d * 40;
    ctx.fillStyle = '#1a120c'; poly(ctx, [[-w, 0], [w, 0], [w * .8, 22 + d * 190], [-w * .8, 22 + d * 190]]); ctx.fill();
    ctx.fillStyle = '#4a3320'; poly(ctx, [[-w, 0], [-w * .8, 22 + d * 190], [-w * .8 + 18, 22 + d * 190], [-w + 16, 0]]); ctx.fill();
    ctx.fillStyle = '#6b4a30'; ctx.beginPath(); ctx.moveTo(w + 20, 0); ctx.quadraticCurveTo(w + 120, -20 - d * 110, w + 250, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.moveTo(w + 130, 0); ctx.quadraticCurveTo(w + 180, -10 - d * 60, w + 250, 0); ctx.closePath(); ctx.fill();
  }
  function boat(ctx, o, age) {
    const b = S(age * 1.6 + (o.x || 0) * .01) * 6; ctx.save(); ctx.translate(0, b); ctx.rotate(S(age * 1.3) * .03);
    ctx.fillStyle = '#7a4b2a'; ctx.beginPath(); ctx.moveTo(-320, -90); ctx.quadraticCurveTo(-280, 0, -150, 0); ctx.lineTo(180, 0); ctx.quadraticCurveTo(290, 0, 340, -100); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#a56a3b'; ctx.fillRect(-320, -98, 660, 14);
    ctx.fillStyle = '#4a2f1c'; ctx.fillRect(-10, -380, 10, 290); ctx.fillStyle = '#f1ebdc'; poly(ctx, [[10, -370], [10, -130], [200, -130]]); ctx.fill(); ctx.fillStyle = '#e8dfc8'; poly(ctx, [[-14, -340], [-14, -130], [-150, -130]]); ctx.fill(); ctx.restore();
  }
  function tent(ctx, o) { ctx.fillStyle = o.col || '#c46a2f'; poly(ctx, [[-210, 0], [0, -300], [210, 0]]); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.2)'; poly(ctx, [[0, -300], [210, 0], [0, 0]]); ctx.fill(); ctx.fillStyle = '#1a120c'; poly(ctx, [[-50, 0], [0, -150], [50, 0]]); ctx.fill(); }
  function tree(ctx, o, age) { const sw = S(age * 1.2 + o.x) * 4; ctx.fillStyle = '#4b3524'; poly(ctx, [[-22, 0], [22, 0], [14, -230], [-14, -230]]); ctx.fill(); [['#3f7a43', 0, -310, 150], ['#4a8c4e', -80, -250, 110], ['#356b3a', 85, -250, 105]].forEach(([c, x, y, r]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + sw, y, r, 0, TAU); ctx.fill(); }); }
  function pine(ctx, o) { ctx.fillStyle = '#4b3524'; ctx.fillRect(-14, -50, 28, 50); for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#2f6a45' : '#37784e'; poly(ctx, [[-110 + k * 14, -40 - k * 80], [110 - k * 14, -40 - k * 80], [0, -150 - k * 80]]); ctx.fill(); } }
  function lamp(ctx, o, age, night) { ctx.fillStyle = '#2b2f36'; ctx.fillRect(-7, -420, 14, 420); ctx.fillRect(-7, -420, 70, 10); ctx.fillStyle = '#ffe9a6'; rr(ctx, 40, -412, 46, 20, 8); ctx.fill(); o._light = [63, -400]; if (night > .1) { glowAt(ctx, 63, -400, 300, '255,225,150', .55 * night); } }
  function campfire(ctx, o, age) { ctx.fillStyle = '#4a3220'; ctx.save(); ctx.rotate(.3); ctx.fillRect(-60, -16, 120, 18); ctx.rotate(-.6); ctx.fillRect(-60, -16, 120, 18); ctx.restore(); for (let i = 0; i < 3; i++) { const h = 90 + S(age * 12 + i * 2) * 22 - i * 20; ctx.fillStyle = ['#e8541d', '#f6a21e', '#ffe58a'][i]; ctx.beginPath(); ctx.moveTo(-34 + i * 8, -10); ctx.quadraticCurveTo(-10 + S(age * 9 + i) * 8, -h * .6, 0, -h); ctx.quadraticCurveTo(14, -h * .5, 34 - i * 8, -10); ctx.closePath(); ctx.fill(); } glowAt(ctx, 0, -50, 340, '255,170,70', .5 + .08 * S(age * 11)); }
  function crate(ctx, o) { const s = 140; ctx.fillStyle = '#9a6b3c'; ctx.fillRect(-s / 2, -s, s, s); ctx.strokeStyle = '#5a3d1f'; ctx.lineWidth = 7; ctx.strokeRect(-s / 2, -s, s, s); ctx.beginPath(); ctx.moveTo(-s / 2, -s); ctx.lineTo(s / 2, 0); ctx.moveTo(s / 2, -s); ctx.lineTo(-s / 2, 0); ctx.stroke(); }
  function barrel(ctx) { ctx.fillStyle = '#6b4a2e'; ctx.beginPath(); ctx.moveTo(-50, 0); ctx.quadraticCurveTo(-68, -60, -50, -120); ctx.lineTo(50, -120); ctx.quadraticCurveTo(68, -60, 50, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#2e2216'; ctx.lineWidth = 6; [-95, -25].forEach(y => { ctx.beginPath(); ctx.moveTo(-58, y); ctx.lineTo(58, y); ctx.stroke(); }); }
  function sack(ctx) { ctx.fillStyle = '#b79b6a'; ctx.beginPath(); ctx.moveTo(-50, 0); ctx.quadraticCurveTo(-70, -60, -30, -105); ctx.lineTo(30, -105); ctx.quadraticCurveTo(70, -60, 50, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#6b5632'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-28, -100); ctx.lineTo(28, -100); ctx.stroke(); }
  function bed(ctx) { ctx.fillStyle = '#5b4333'; ctx.fillRect(-190, -70, 380, 24); ctx.fillRect(-190, -150, 16, 150); ctx.fillRect(174, -100, 16, 100); ctx.fillStyle = '#d9d4c6'; rr(ctx, -180, -105, 355, 40, 12); ctx.fill(); ctx.fillStyle = '#4a6fa5'; rr(ctx, -60, -112, 235, 46, 12); ctx.fill(); ctx.fillStyle = '#efeadb'; rr(ctx, -178, -122, 90, 30, 14); ctx.fill(); }
  function table(ctx) { ctx.fillStyle = '#7a5a3a'; ctx.fillRect(-150, -130, 300, 18); ctx.fillRect(-130, -112, 16, 112); ctx.fillRect(114, -112, 16, 112); }
  function rock(ctx, o) { ctx.fillStyle = '#7b828b'; ctx.beginPath(); ctx.moveTo(-100, 0); ctx.lineTo(-80, -70); ctx.lineTo(-20, -110); ctx.lineTo(50, -90); ctx.lineTo(100, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.15)'; poly(ctx, [[-80, -70], [-20, -110], [10, -60], [-40, -40]]); ctx.fill(); }
  function bench(ctx) { ctx.fillStyle = '#6b4a30'; ctx.fillRect(-150, -80, 300, 14); ctx.fillRect(-150, -150, 300, 12); ctx.fillRect(-135, -80, 12, 80); ctx.fillRect(123, -80, 12, 80); }
  /* زنزانة: خلفية جدار حجري وقضبان */
  function cell(ctx, o, age) {
    ctx.fillStyle = '#5f6a76'; ctx.fillRect(-310, -520, 620, 520); ctx.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < 520; y += 52) { ctx.fillRect(-310, -y, 620, 3); for (let x = -310 + (y / 52 % 2) * 70; x < 310; x += 140) ctx.fillRect(x, -y - 52, 3, 52); }
    ctx.fillStyle = '#2e353d'; ctx.fillRect(-250, -420, 150, 110); ctx.fillStyle = '#12161a'; for (let i = 0; i < 6; i++) ctx.fillRect(-244, -414 + i * 18, 138, 8);
    ctx.fillStyle = '#9aa3ad'; for (let x = -300; x <= 300; x += 56) { ctx.fillRect(x - 5, -520, 10, 520); } ctx.fillRect(-310, -520, 620, 14); ctx.fillRect(-310, -30, 620, 14);
    glowAt(ctx, 0, -500, 280, '255,230,160', .3);
  }
  const DRAW = { house, cellar: cellarHatch, hole, boat, tent, tree, pine, lamp, campfire, crate, barrel, sack, bed, table, rock, bench, cell };
  function draw(ctx, o, age, night) { const f = DRAW[o.t]; if (f) { ctx.save(); ctx.translate(o.x, 0); f(ctx, o, age, night); ctx.restore(); } }
  /* ما يحمله الشخص في يده: ctx عند اليد، b زاوية الساعد، u وحدة الشخص */
  function held(ctx, item, b, u, age) {
    ctx.save(); const dx = S(b), dy = C(b);
    if (item === 'shovel') { ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 3.2 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-dx * 14 * u, -dy * 14 * u); ctx.lineTo(dx * 46 * u, dy * 46 * u); ctx.stroke(); ctx.save(); ctx.translate(dx * 46 * u, dy * 46 * u); ctx.rotate(-b); ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.moveTo(-6 * u, 0); ctx.lineTo(6 * u, 0); ctx.lineTo(5 * u, 14 * u); ctx.lineTo(0, 17 * u); ctx.lineTo(-5 * u, 14 * u); ctx.closePath(); ctx.fill(); ctx.restore(); }
    else if (item === 'lantern') { ctx.translate(2 * u, 8 * u); ctx.fillStyle = '#e8c35a'; ctx.fillRect(-4 * u, 0, 8 * u, 11 * u); ctx.strokeStyle = '#222'; ctx.lineWidth = u; ctx.strokeRect(-4 * u, 0, 8 * u, 11 * u); glowAt(ctx, 0, 6 * u, 70 * u, '255,210,120', .55); }
    else if (item === 'crate' || item === 'sack' || item === 'barrel' || item === 'icon') { ctx.translate(9 * u, -3 * u); ctx.fillStyle = item === 'sack' ? '#b79b6a' : '#9a6b3c'; rr(ctx, -12 * u, -11 * u, 24 * u, 22 * u, 3 * u); ctx.fill(); ctx.strokeStyle = '#5a3d1f'; ctx.lineWidth = 1.4 * u; ctx.strokeRect(-12 * u, -11 * u, 24 * u, 22 * u); }
    ctx.restore();
  }
  return { LABEL, SIZE, doorOff, draw, held, carBack, carFront, cellarCut, wheel, glowAt, rnd };
})();
