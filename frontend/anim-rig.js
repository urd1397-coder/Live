'use strict';
/* anim-rig.js — شخصية مفصّلة بلا ملامح تُرسم برمجياً بزوايا مفاصل (كتفان/مرفقان/ورك/ركبتان)، بتدرّج لوني يوحي بالحجم. */
const Figure = (() => {
  const S = Math.sin, C = Math.cos, abs = Math.abs, max = Math.max;
  const POSES = { idle: 'واقف', talk: 'يتكلم', walk: 'يمشي', run: 'يركض', shake: 'يرتجف/يغضب', cold: 'يحتضن نفسه (برد)', bounce: 'يقفز فرحاً', jump: 'يقفز', fall: 'يسقط', lean: 'حزين/منحنٍ', point: 'يشير', handsup: 'يرفع يديه', sit: 'جالس', crouch: 'منحنٍ/مختبئ', think: 'يفكر', dig: 'يحفر', drive: 'يقود/جالس بسيارة', carry: 'يحمل', wave: 'يلوّح', reach: 'يمد يده (باب)', lie: 'نائم/ممدد', swim: 'يسبح', row: 'يجدّف' };
  const shade = (hex, k) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex || '#888'; const n = parseInt(m[1], 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255; const f = k < 0 ? 0 : 255, p = abs(k); r = Math.round(r + (f - r) * p); g = Math.round(g + (f - g) * p); b = Math.round(b + (f - b) * p); return `rgb(${r},${g},${b})`; };
  // الزوايا من الاتجاه للأسفل، الموجب = للأمام. المرفق/الركبة نسبية للعظمة السابقة.
  function pose(n, t) {
    const p = { ll: [0, 0], rl: [0, 0], la: [.06, .2], ra: [-.06, .2], lean: 0, bob: 0, y: 0, rot: 0, tilt: 0, dx: 0, sit: false };
    switch (n) {
      case 'walk': { const w = t * 5.5, s = S(w), c = C(w); p.ll = [s * .6, -max(0, c) * .9]; p.rl = [-s * .6, -max(0, -c) * .9]; p.la = [-s * .5, .3]; p.ra = [s * .5, .3]; p.bob = abs(s) * 1.4; p.lean = .05; break; }
      case 'run': { const w = t * 9.5, s = S(w), c = C(w); p.ll = [s * .95, -max(0, c) * 1.5]; p.rl = [-s * .95, -max(0, -c) * 1.5]; p.la = [-s * .95, 1.3]; p.ra = [s * .95, 1.3]; p.bob = abs(s) * 2.6; p.lean = .2; p.y = abs(S(w)) * 1.5; break; }
      case 'shake': p.dx = S(t * 46) * .9; p.tilt = S(t * 31) * .06; p.la = [.5, 1.9]; p.ra = [.5, 1.9]; p.ll = [.05, -.1]; p.rl = [-.05, -.1]; p.lean = .06; break;
      case 'cold': p.dx = S(t * 40) * .55; p.la = [.55, 2.3]; p.ra = [.45, 2.3]; p.ll = [.1, -.25]; p.rl = [-.1, -.25]; p.lean = .14; p.bob = -1.2; p.tilt = .12; break;
      case 'bounce': p.y = abs(S(t * 6)) * 6; p.la = [2.6 + S(t * 12) * .25, .2]; p.ra = [2.6 - S(t * 12) * .25, .2]; p.ll = [.1, -.3]; p.rl = [-.1, -.3]; break;
      case 'jump': { const j = max(0, S(t * 3)); p.y = j * 16; p.la = [2.7, .1]; p.ra = [2.7, .1]; p.ll = [.3, -.9 * j]; p.rl = [-.3, -.9 * j]; break; }
      case 'fall': { const k = Math.min(1, t * .85); p.rot = k * 1.5; p.la = [2.4 + S(t * 14) * .5 * (1 - k), .3]; p.ra = [2.2 - S(t * 12) * .5 * (1 - k), .3]; p.ll = [.5, -.6]; p.rl = [-.4, -.3]; break; }
      case 'lean': p.lean = .28; p.tilt = .35; p.la = [.1, .1]; p.ra = [-.05, .1]; p.bob = S(t * 1.6) * .6 - 1; break;
      case 'point': p.ra = [1.55, .05]; p.la = [.2, .3]; p.lean = .05; p.bob = S(t * 2) * .3; break;
      case 'handsup': p.la = [2.9, .1]; p.ra = [2.9, -.1]; p.lean = -.05; p.bob = S(t * 5) * .8; break;
      case 'think': p.ra = [.55, 2.25]; p.la = [.1, .2]; p.tilt = .12; p.bob = S(t * 1.8) * .3; break;
      case 'talk': p.ra = [.6 + S(t * 4) * .45, 1.0 + S(t * 3) * .3]; p.la = [.15, .4]; p.bob = S(t * 2) * .4; p.tilt = S(t * 3) * .04; break;
      case 'sit': p.ll = [1.5, -1.5]; p.rl = [1.45, -1.5]; p.bob = -23; p.sit = true; p.la = [.5, .8]; p.ra = [.4, .8]; p.lean = .05; break;
      case 'crouch': p.ll = [1.2, -2.2]; p.rl = [1.1, -2.2]; p.bob = -15; p.lean = .55; p.la = [.9, .6]; p.ra = [.8, .6]; p.tilt = .1; break;
      case 'dig': { const w = t * 3.2, c = S(w); p.lean = .38 + c * .14; p.la = [.9 + c * .7, .9 - c * .5]; p.ra = [.7 + c * .7, .9 - c * .5]; p.ll = [.35, -.5]; p.rl = [-.25, -.35]; p.bob = -3 + c * 1.2; break; }
      case 'drive': p.ll = [1.45, -1.45]; p.rl = [1.4, -1.45]; p.bob = -23; p.la = [.95, .35]; p.ra = [.9, .4]; p.noSeat = true; break;
      case 'carry': p.la = [.95, .9]; p.ra = [.9, .9]; p.lean = -.08; p.bob = abs(S(t * 5.5)) * 1.0; break;
      case 'wave': p.ra = [2.7 + S(t * 9) * .35, .3]; p.la = [.08, .2]; break;
      case 'reach': p.ra = [1.6, .15]; p.la = [.1, .2]; p.lean = .12; break;
      case 'lie': p.rot = -1.5; p.y = -2; p.la = [.2, .1]; p.ra = [-.2, .1]; p.bob = S(t * 1.3) * .4; break;
      case 'swim': { const w = t * 5; p.rot = 1.3; p.la = [w, .15]; p.ra = [w + Math.PI, .15]; p.ll = [S(t * 11) * .3, 0]; p.rl = [-S(t * 11) * .3, 0]; break; }
      case 'row': { const w = t * 2.4; p.ll = [1.45, -1.45]; p.rl = [1.4, -1.45]; p.bob = -23; p.noSeat = true; p.lean = S(w) * .25; p.la = [1.2 + S(w) * .5, .3]; p.ra = [1.2 + S(w) * .5, .3]; break; }
      default: p.bob = S(t * 2) * .5; p.la = [.07 + S(t * 2) * .02, .2]; p.ra = [-.07, .2];
    }
    return p;
  }
  function limb(ctx, x, y, a1, l1, a2, l2, w, col, hand, handCol) {
    const x1 = x + S(a1) * l1, y1 = y + C(a1) * l1, b = a1 + a2, x2 = x1 + S(b) * l2, y2 = y1 + C(b) * l2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = shade(col, -.35); ctx.lineWidth = w + w * .18; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = shade(col, .22); ctx.lineWidth = w * .28; ctx.beginPath(); ctx.moveTo(x - w * .18, y); ctx.lineTo(x1 - w * .18, y1); ctx.lineTo(x2 - w * .18, y2); ctx.stroke();
    if (hand) { ctx.fillStyle = handCol; ctx.beginPath(); ctx.arc(x2 + S(b) * w * .25, y2 + C(b) * w * .25, w * .62, 0, 7); ctx.fill(); }
    return [x2, y2, b];
  }
  /* يرسم الشخصية وأقدامها عند (x,y) وطولها h. o: jacket,pants,skin,hat,pose,t,dir,ph */
  function draw(ctx, x, y, h, o) {
    const u = h / 100, t = (o.t || 0) + (o.ph || 0), p = pose(o.pose || 'idle', t), jk = o.jacket || '#b54a3a', pn = o.pants || '#2b3a4a', sk = o.skin || '#f2d6b8', hat = o.hat && o.hat !== 'none' ? o.hat : '';
    ctx.save(); ctx.translate(x, y); ctx.scale(o.dir < 0 ? -1 : 1, 1);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, 1.2 * u, (p.rot ? 30 : 15) * u, 3.4 * u, 0, 0, 7); ctx.fill();
    if (p.rot) ctx.rotate(p.rot); ctx.translate(p.dx * u, -p.y * u);
    const hipY = -(46 + p.bob) * u, hx = 0;
    if (p.sit && !p.noSeat) { ctx.fillStyle = '#5b4a3b'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-14 * u, hipY + 1 * u, 32 * u, 23 * u, 3 * u); else ctx.rect(-14 * u, hipY + u, 32 * u, 23 * u); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(-14 * u, hipY + u, 32 * u, 3 * u); }
    const lw = 9.5 * u, aw = 7.2 * u, shoe = '#1a1b20';
    const legs = (l, dx, col) => { const e = limb(ctx, hx + dx * u, hipY, l[0], 23 * u, l[1], 23 * u, lw, col); ctx.fillStyle = shoe; ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(e[2] * .3); ctx.beginPath(); ctx.ellipse(4 * u, -1 * u, 8.5 * u, 4.2 * u, 0, 0, 7); ctx.fill(); ctx.restore(); };
    const shY = hipY - C(p.lean) * 32 * u, shX = hx + S(p.lean) * 32 * u, bk = shade(jk, -.2);
    limb(ctx, shX - 3 * u, shY + 3 * u, p.la[0], 17 * u, p.la[1], 16 * u, aw, bk, true, shade(sk, -.18));
    legs(p.ll, -4, shade(pn, -.22));
    // الجذع
    ctx.save(); ctx.translate(hx, hipY); ctx.rotate(p.lean); const g = ctx.createLinearGradient(-14 * u, 0, 14 * u, 0); g.addColorStop(0, shade(jk, -.3)); g.addColorStop(.35, jk); g.addColorStop(.6, shade(jk, .16)); g.addColorStop(1, shade(jk, -.34));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-10 * u, 2 * u); ctx.quadraticCurveTo(-13.5 * u, -16 * u, -14 * u, -30 * u); ctx.quadraticCurveTo(0, -36 * u, 14 * u, -30 * u); ctx.quadraticCurveTo(13.5 * u, -16 * u, 10 * u, 2 * u); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(jk, -.4); ctx.lineWidth = .9 * u; ctx.stroke(); ctx.fillStyle = shade(pn, -.05); ctx.fillRect(-10.4 * u, -1 * u, 20.8 * u, 5 * u); // حزام/ورك
    ctx.strokeStyle = shade(jk, -.38); ctx.lineWidth = .8 * u; ctx.beginPath(); ctx.moveTo(1 * u, -29 * u); ctx.lineTo(1 * u, -3 * u); ctx.stroke(); // سحّاب
    ctx.restore();
    legs(p.rl, 4, pn);
    // الرأس والرقبة
    const nx = shX + S(p.lean) * 3 * u, ny = shY - C(p.lean) * 3 * u, hd = p.lean + p.tilt, cx = nx + S(hd) * 11 * u, cy = ny - C(hd) * 11 * u;
    ctx.fillStyle = shade(sk, -.12); ctx.fillRect(nx - 3.2 * u, ny - 5 * u, 6.4 * u, 7 * u);
    const hg = ctx.createRadialGradient(cx - 2.5 * u, cy - 3 * u, 1 * u, cx, cy, 9 * u); hg.addColorStop(0, shade(sk, .15)); hg.addColorStop(1, shade(sk, -.2)); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, 8.6 * u, 0, 7); ctx.fill();
    if (hat) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(hd); ctx.fillStyle = hat; ctx.beginPath(); ctx.moveTo(-9 * u, -.5 * u); ctx.quadraticCurveTo(-9.6 * u, -12.5 * u, 0, -12.5 * u); ctx.quadraticCurveTo(9.6 * u, -12.5 * u, 9 * u, -.5 * u); ctx.closePath(); ctx.fill(); ctx.fillStyle = shade(hat, -.28); ctx.fillRect(-9.4 * u, -2.4 * u, 18.8 * u, 3.2 * u); ctx.fillStyle = shade(hat, .25); ctx.beginPath(); ctx.arc(0, -13 * u, 2.2 * u, 0, 7); ctx.fill(); ctx.restore(); }
    const e = limb(ctx, shX + 3 * u, shY + 3 * u, p.ra[0], 17 * u, p.ra[1], 16 * u, aw, jk, true, sk);
    if (o.hold) { ctx.save(); ctx.translate(e[0], e[1]); o.hold(ctx, e[2], u); ctx.restore(); }
    ctx.restore();
  }
  return { draw, pose, POSES, shade };
})();
