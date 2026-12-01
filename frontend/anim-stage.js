'use strict';
/* anim-stage.js — يرسم حالة المحاكاة: خلفية بحسب وقت اليوم، كاميرا تتبع الفعل (لقطات عامة/متوسطة/قريبة/إدخال)، عناصر وشخصيات وإضاءة ليلية. */
const Stage = (() => {
  const ZOOM = { wide: .72, mid: 1.05, close: 1.6, low: .95, insert: 1.75 }, BACK = new Set(['house', 'tree', 'pine', 'tent', 'cell', 'lamp', 'bench', 'table', 'bed', 'rock', 'cellar', 'campfire']), AH = 400;
  const firstId = S => Object.keys(S.a)[0];
  function deco(ctx, env, px, ppu, W) {   // علامات أرض تتحرك مع الكاميرا (تمنع الإحساس بالانزلاق)
    const half = W / 2 / ppu + 200, x0 = Math.floor((px - half) / 260) * 260; ctx.save();
    for (let x = x0; x < px + half; x += 260) { const r = Objs.rnd(x / 260, 4), r2 = Objs.rnd(x / 260, 9);
      if (env === 'snow') { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(x + r * 120, 30 + r2 * 40, 90 + r * 80, 12, 0, 0, 7); ctx.fill(); }
      else if (env === 'city') { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(x, 70, 130, 12); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, 4, 260, 4); }
      else if (env === 'desert') { ctx.strokeStyle = 'rgba(120,70,20,.25)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, 40 + r * 40); ctx.quadraticCurveTo(x + 70, 20 + r * 40, x + 150, 40 + r * 40); ctx.stroke(); }
      else if (env === 'dark' || env === 'forest' || env === 'interior' || env === 'prison') { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x + r * 60, 26 + r2 * 40, 60 + r * 70, 8); if (env === 'forest' || env === 'dark') { ctx.strokeStyle = 'rgba(90,150,80,.5)'; ctx.lineWidth = 3; for (let q = 0; q < 3; q++) { ctx.beginPath(); ctx.moveTo(x + q * 24, 2); ctx.lineTo(x + q * 24 - 6, -22 - r * 12); ctx.moveTo(x + q * 24, 2); ctx.lineTo(x + q * 24 + 7, -18 - r2 * 12); ctx.stroke(); } } }
    }
    ctx.restore();
  }
  function actorDef(id) { return (P.anim.actors || []).find(a => a.id === id) || {}; }
  function drawActor(ctx, a, id, x, y, scale, age, alpha, flip) {
    const def = actorDef(id), dir = a.dir || 1, hold = a.hold; const hf = hold ? (c, b, u) => Objs.held(c, hold, b, u, age) : null;
    ctx.save(); ctx.globalAlpha *= alpha;
    if (def.custom) { const im = Anim.img(def.svg); if (im) { const r = (im.naturalWidth || 100) / (im.naturalHeight || 200), h = AH * scale; ctx.translate(x, y); ctx.scale(dir, 1); ctx.drawImage(im, -h * r / 2, -h, h * r, h); } }
    else Figure.draw(ctx, x, y, AH * scale, { jacket: def.jacket, pants: def.pants, skin: def.skin, hat: def.hat, pose: a.pose || 'idle', t: (a.pose === 'walk' || a.pose === 'run' || a.pose === 'carry' || a.pose === 'fall') && a.tt == null ? a.ph : (a.tt != null ? a.tt : age), dir, ph: 0, hold: hf });
    ctx.restore();
  }
  function lights(ctx, S, age, nf) {
    if (nf < .12) return; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    Object.values(S.o).forEach(o => { if (o.t === 'car') { const f = o.flip || 1, x = o.x + f * 440, y = -146; const g = ctx.createLinearGradient(x, 0, x + f * 700, 0); g.addColorStop(0, `rgba(255,240,180,${.5 * nf})`); g.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + f * 700, y - 140); ctx.lineTo(x + f * 700, y + 150); ctx.lineTo(x, y + 12); ctx.closePath(); ctx.fill(); }
      if (o.t === 'house') { ctx.fillStyle = `rgba(255,200,110,${.55 * nf})`; [-250, -120].forEach(wx => ctx.fillRect(o.x + wx - 45, -330, 90, 100)); }
      if (o.t === 'campfire') Objs.glowAt(ctx, o.x, -50, 420, '255,160,60', .5 * nf);
      if (o.t === 'lamp') Objs.glowAt(ctx, o.x + 63, -400, 380, '255,225,150', .6 * nf); });
    ctx.restore();
  }
  /* S: حالة المحاكاة، sc: المقطع، age: الزمن. يرسم داخل مستطيل الشاشة W×H مع محتوى عمودي بعرض Wp */
  function draw(ctx, W, H, Wp, ox, age, sc, S, shotName) {
    const env = sc.env || 'dark', B = S.beat || {}, id = B.who && S.a[B.who] ? B.who : firstId(S), a = S.a[id] || { x: 0, y: 0 };
    const veh = a.inside && S.o[a.inside] ? S.o[a.inside] : null, outdoor = !/^(interior|prison)$/.test(env);
    let shot = B.shot && ZOOM[B.shot] ? B.shot : shotName; if (veh && shot === 'close') shot = 'mid';
    const near = Object.values(S.o).some(o => (o.t === 'car' || o.t === 'house') && Math.abs(o.x - a.x) < 500); let z = ZOOM[shot] || 1; if (near && shot !== 'insert' && z > .9) z = .9; if (veh && z > .8) z = .8;
    const ppu = Wp / 1080 * z; let px = veh ? veh.x : a.x, fy = .74;
    const tgtO = B.obj && S.o[B.obj];
    if (shot === 'insert') { px = tgtO ? tgtO.x + (tgtO.t === 'hole' ? -80 : 40) : a.x + (a.dir || 1) * 80; } else px += (a.dir || 1) * 90;
    let camY = Math.max(0, (a.y || 0)) * .55; let gyS = H * fy - camY * ppu; if (shot === 'insert') gyS = H * .52 + 120 * ppu; if (shot === 'close') gyS = H * .84;
    const nf = World.nightOf(S.tod), env2 = env;
    World.bg(ctx, W, H, env2, age, px * ppu * .5, gyS, outdoor ? S.tod : null);
    ctx.save(); ctx.translate(W / 2 - px * ppu, gyS); ctx.scale(ppu, ppu);
    deco(ctx, env2, px, ppu, W);
    if (env2 === 'sea') { ctx.fillStyle = 'rgba(20,90,130,.0)'; }
    const objs = Object.values(S.o).sort((p, q) => p.x - q.x);
    objs.filter(o => o.t === 'hole').forEach(o => Objs.draw(ctx, o, age, nf));
    objs.filter(o => o.t === 'cellar').forEach(o => { ctx.save(); ctx.translate(o.x, 0); Objs.cellarCut(ctx, o, age); ctx.restore(); });
    objs.filter(o => BACK.has(o.t) && o.t !== 'cellar').forEach(o => Objs.draw(ctx, o, age, nf));
    objs.filter(o => o.t === 'cellar').forEach(o => Objs.draw(ctx, o, age, nf));
    objs.filter(o => o.t === 'boat').forEach(o => Objs.draw(ctx, o, age, nf));
    objs.filter(o => ['crate', 'barrel', 'sack'].includes(o.t) && !o.carried).forEach(o => Objs.draw(ctx, o, age, nf));
    // الشخصيات خارج المركبات
    const ids = Object.keys(S.a);
    ids.forEach((q, i) => { const c = S.a[q]; if (c.under) return; const inV = c.inside && S.o[c.inside] && S.o[c.inside].t === 'car'; const alpha = (c.alpha == null ? 1 : c.alpha) * (inV ? 1 - (c.mix || 0) : 1); if (c.inside && !inV && S.o[c.inside] && S.o[c.inside].t !== 'boat' && c.alpha <= .02) return; if (c.inside && S.o[c.inside] && S.o[c.inside].t === 'boat') return; if (alpha > .02) drawActor(ctx, c, q, c.x, c.y || 0, i ? .96 : 1, age, alpha); });
    // المركبات + الركاب
    objs.filter(o => o.t === 'car').forEach(o => { ctx.save(); ctx.translate(o.x, 0); if (o.flip === -1) ctx.scale(-1, 1); Objs.carBack(ctx, o, age); ids.forEach(q => { const c = S.a[q]; if (c.inside && S.o[c.inside] === o) { const al = c.mix == null ? 1 : Math.max(c.mix, 0); if (al > .02) { const bob = o.moving ? Math.sin(age * 14) * 2.2 : 0; drawActor(ctx, Object.assign({}, c, { dir: 1, pose: 'drive', hold: '' }), q, -20, -60 + bob, .72, age, al); } } }); Objs.carFront(ctx, o, age, nf); ctx.restore(); });
    objs.filter(o => o.t === 'boat').forEach(o => { ids.forEach(q => { const c = S.a[q]; if (c.inside && S.o[c.inside] === o) drawActor(ctx, Object.assign({}, c, { pose: o.moving ? 'row' : 'idle' }), q, o.x - 40, -70 + Math.sin(age * 1.6 + o.x * .01) * 6, .8, age, 1); }); });
    // تحت الأرض
    ids.forEach((q, i) => { const c = S.a[q]; if (c.under && (c.alpha == null || c.alpha > .02)) drawActor(ctx, c, q, c.x, c.y, .92, age, 1); });
    // غبار الحفر
    ids.forEach(q => { const c = S.a[q]; if (c.pose === 'dig') for (let i = 0; i < 9; i++) { const t = (age * 1.6 + i / 9) % 1, fx = c.x + 110 + t * 150 + i * 6, fyy = -30 - Math.sin(t * Math.PI) * 120 - i * 3; ctx.fillStyle = `rgba(107,74,48,${1 - t})`; ctx.beginPath(); ctx.arc(fx, fyy, 7 - t * 4, 0, 7); ctx.fill(); } });
    // سباحة: ماء فوق النصف السفلي
    ids.forEach(q => { const c = S.a[q]; if (c.pose === 'swim') { ctx.fillStyle = 'rgba(30,110,160,.55)'; ctx.fillRect(c.x - 260, -8, 520, 200); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4; ctx.beginPath(); for (let x = -260; x <= 260; x += 20) ctx.lineTo(c.x + x, -8 + Math.sin(x * .05 + age * 4) * 5); ctx.stroke(); } });
    ctx.restore();
    if (nf > .02 && outdoor) { ctx.fillStyle = `rgba(6,12,40,${.5 * nf})`; ctx.fillRect(0, 0, W, H); ctx.save(); ctx.translate(W / 2 - px * ppu, gyS); ctx.scale(ppu, ppu); lights(ctx, S, age, nf); ctx.restore(); }
    return { zoom: z };
  }
  return { draw, ZOOM };
})();
