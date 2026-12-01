'use strict';
/* anim-sim.js — محاكاة الأفعال: كل مقطع = قائمة beats تُنفَّذ بالتتابع على حالة عالم مستمرة بين المقاطع (موضع الشخص والسيارة والأبواب والحفرة والوقت).
   beat = { do, who, obj, by, shot, dur }. الأفعال: walk run enter exit drive dig open close knock sit sleep carry put board sail swim
   descend ascend time look talk think point wave shake cold fall handsup crouch cheer idle wait */
const Sim = (() => {
  const SP = { walk: 220, run: 520, car: 760, boat: 220, swim: 130 }, STAIR = { n: 11, x: 95, dx: 28, dy: 36 };
  const clone = o => JSON.parse(JSON.stringify(o)), lerp = (a, b, k) => a + (b - a) * k, cl = (k, a, b) => b <= a ? (k >= b ? 1 : 0) : Math.max(0, Math.min(1, (k - a) / (b - a)));
  const sm = k => k * k * (3 - 2 * k), sgn = v => v < 0 ? -1 : 1;
  const ACTIONS = { walk: 'يمشي', run: 'يركض', enter: 'يدخل/يركب', exit: 'يخرج/ينزل', drive: 'يقود', dig: 'يحفر', open: 'يفتح', close: 'يغلق', knock: 'يطرق', sit: 'يجلس', sleep: 'ينام', carry: 'يحمل إلى', put: 'يضع', board: 'يركب القارب', sail: 'يبحر', swim: 'يسبح', descend: 'ينزل (قبو)', ascend: 'يصعد (قبو)', time: 'يمر الوقت', look: 'ينظر', talk: 'يتكلم', think: 'يفكر', point: 'يشير', wave: 'يلوّح', shake: 'يرتجف/غضب', cold: 'برد', fall: 'يسقط', handsup: 'يرفع يديه', crouch: 'يختبئ', cheer: 'يفرح', idle: 'يقف', wait: 'انتظار' };
  const A = (S, id) => S.a[id] || (S.a[id] = { x: 0, y: 0, dir: 1, mix: 0, alpha: 1, pose: 'idle', ph: 0, hold: '', inside: '' });
  const door = (o, off) => o.x + (o.flip || 1) * off;
  const first = S => Object.keys(S.a)[0];
  const OFF = { car: 60, house: 115, tent: 0, cellar: 0 };
  function target(S, B, a) { // موضع الهدف: obj أو by (نسبي)
    if (B.obj && S.o[B.obj]) { const o = S.o[B.obj]; return o.x + (o.flip || 1) * (OFF[o.t] || 0) + (B.off || 0); }
    return a.x + (Number(B.by) || 0);
  }
  function durOf(S, B) {
    const a = A(S, (B.who && S.a[B.who]) ? B.who : first(S)), d = B.dur;
    switch (B.do) {
      case 'walk': return Math.max(.6, Math.abs(target(S, B, a) - a.x) / SP.walk);
      case 'run': return Math.max(.5, Math.abs(target(S, B, a) - a.x) / SP.run);
      case 'swim': return Math.max(.8, Math.abs(target(S, B, a) - a.x) / SP.swim);
      case 'enter': case 'board': { const o = S.o[B.obj]; const walk = o ? Math.abs(target(S, B, a) - a.x) / SP.walk : 0; return d || walk + (o && o.t === 'cellar' ? 3.6 : 2.2); }
      case 'descend': { const o = S.o[B.obj]; return d || (o ? Math.abs(target(S, B, a) - a.x) / SP.walk : 0) + 3.4; }
      case 'ascend': return d || 3.2;
      case 'exit': return d || 2; case 'open': case 'close': return d || 1.4; case 'knock': return d || 1.6;
      case 'drive': case 'sail': { const o = S.o[B.obj]; const car = o || Object.values(S.o).find(v => v.t === (B.do === 'sail' ? 'boat' : 'car')); if (!car) return d || 2; const tx = B.obj2 && S.o[B.obj2] ? S.o[B.obj2].x - 700 : car.x + (Number(B.by) || 0); return d || Math.max(1.2, Math.abs(tx - car.x) / (B.do === 'sail' ? SP.boat : SP.car)); }
      case 'carry': return d || Math.max(1.2, Math.abs(target(S, B, a) - a.x) / SP.walk) + 1.2;
      case 'dig': return d || 3.6;
      default: return d || 1.6;
    }
  }
  /* ينفّذ beat على S (نسخة من حالة بدايته) حتى تقدّم k ∈ [0,1] */
  function apply(S, B, k, d, age) {
    const id = (B.who && S.a[B.who]) ? B.who : first(S), a = A(S, id), s0 = { x: a.x, ph: a.ph, dir: a.dir }, o = B.obj ? S.o[B.obj] : null;
    const set = (pose) => { a.pose = pose; };
    const walkTo = (tx, kk, sp, pose) => { const nx = lerp(s0.x, tx, kk); a.dir = sgn(tx - s0.x) * (Math.abs(tx - s0.x) > 1 ? 1 : 0) || a.dir; a.ph = s0.ph + Math.abs(nx - s0.x) / sp; a.x = nx; if (kk < 1 && Math.abs(tx - s0.x) > 4) set(pose); else if (kk >= 1) set('idle'); };
    switch (B.do) {
      case 'walk': walkTo(target(S, B, a), k, SP.walk, 'walk'); break;
      case 'run': walkTo(target(S, B, a), k, SP.run, 'run'); break;
      case 'swim': { walkTo(target(S, B, a), k, SP.swim, 'swim'); a.y = -10; if (k < 1) a.pose = 'swim'; break; }
      case 'enter': case 'board': {
        if (!o) break; const tx = target(S, B, a), dist = Math.abs(tx - s0.x) / SP.walk, wk = dist / d, t = k; const wk1 = Math.min(.45, wk);
        if (o.t === 'car') { const f = cl(t, wk1, 1); walkTo(tx, cl(t, 0, wk1), SP.walk, 'walk'); if (t > wk1) { o.open = sm(cl(f, 0, .25)) * (f < .8 ? 1 : 1 - cl(f, .8, 1)); set('reach'); a.mix = sm(cl(f, .35, .65)); a.alpha = 1; if (f >= .5) a.inside = B.obj; if (f > .65) set('drive'); } }
        else if (o.t === 'boat') { walkTo(tx, cl(t, 0, wk1), SP.walk, 'walk'); const f = cl(t, wk1, 1); if (f > 0) { a.y = -Math.sin(Math.min(1, f) * Math.PI) * 150 - f * 30; a.x = lerp(tx, o.x, sm(f)); set(f < 1 ? 'jump' : 'row'); if (f > .5) a.inside = B.obj; a.mix = sm(cl(f, .5, 1)); } }
        else if (o.t === 'cellar') { walkTo(tx, cl(t, 0, wk1), SP.walk, 'walk'); const f = cl(t, wk1, 1); o.open = sm(cl(f, 0, .12)); o.reveal = sm(cl(f, .08, .2)); if (f > .15) { const p = cl(f, .15, .95), i = p * STAIR.n; a.x = o.x + 40 + i * STAIR.dx + 20; a.y = i * STAIR.dy; a.dir = 1; a.ph = s0.ph + p * 4; set(p < 1 ? 'walk' : 'idle'); a.under = o.id || B.obj; } }
        else { walkTo(tx, cl(t, 0, wk1), SP.walk, 'walk'); const f = cl(t, wk1, 1); if (f > 0) { o.open = sm(cl(f, 0, .3)) * (f < .75 ? 1 : 1 - cl(f, .75, 1)); set('reach'); if (f > .35) { a.alpha = 1 - cl(f, .4, .75); a.x = tx + a.dir * 20 * cl(f, .4, .75); set('walk'); } if (f > .72) { a.inside = B.obj; a.alpha = 0; } } }
        break; }
      case 'descend': { const c = o || Object.values(S.o).find(v => v.t === 'cellar'); if (!c) break; B = Object.assign({}, B, { obj: Object.keys(S.o).find(kk => S.o[kk] === c) }); return apply(S, Object.assign({}, B, { do: 'enter' }), k, d, age); }
      case 'ascend': { const c = o || Object.values(S.o).find(v => v.t === 'cellar'); if (!c) break; const f = k; c.open = 1; c.reveal = 1 - sm(cl(f, .85, 1)); const p = 1 - cl(f, 0, .85), i = p * STAIR.n; a.x = c.x + 40 + i * STAIR.dx + 20; a.y = i * STAIR.dy; a.dir = -1; a.ph = s0.ph + f * 4; set(f < .85 ? 'walk' : 'idle'); if (f >= .85) { a.y = 0; a.x = c.x + 40; a.under = ''; c.open = 1 - cl(f, .9, 1); } else a.under = 1; if (f >= 1) { a.y = 0; a.under = ''; } break; }
      case 'exit': {
        const vo = o || S.o[a.inside]; if (!vo) { a.inside = ''; a.alpha = 1; break; } const dx = door(vo, OFF[vo.t] || 0);
        if (vo.t === 'car') { a.inside = ''; a.x = dx; a.dir = (vo.flip || 1); vo.open = sm(cl(k, 0, .25)) * (k < .8 ? 1 : 1 - cl(k, .8, 1)); a.mix = 1 - sm(cl(k, .2, .55)); a.alpha = 1; a.inside = a.mix > .02 ? B.obj || Object.keys(S.o).find(q => S.o[q] === vo) : ''; if (k > .55) { a.x = dx + (vo.flip || 1) * 160 * sm(cl(k, .55, 1)); set(k < .95 ? 'walk' : 'idle'); a.ph = s0.ph + k * 3; } else set('reach'); }
        else if (vo.t === 'boat') { a.inside = ''; a.mix = 0; a.x = vo.x + 150 * sm(k); a.y = -Math.sin(k * Math.PI) * 120; set('jump'); }
        else { a.inside = ''; a.x = dx + 10; vo.open = sm(cl(k, 0, .25)) * (k < .8 ? 1 : 1 - cl(k, .8, 1)); a.alpha = sm(cl(k, .2, .5)); a.dir = (a.dir || 1); if (k > .5) { a.x = dx + 80 * sm(cl(k, .5, 1)); set('walk'); a.ph = s0.ph + k * 2; } else set('reach'); if (k >= 1) set('idle'); }
        break; }
      case 'drive': case 'sail': {
        const veh = o || Object.values(S.o).find(v => v.t === (B.do === 'sail' ? 'boat' : 'car')); if (!veh) break; const x0 = veh.x; const tx = B.obj2 && S.o[B.obj2] ? S.o[B.obj2].x - 700 : x0 + (Number(B.by) || 0); const e = B.do === 'drive' ? sm(k) * .35 + k * .65 : k; veh.x = lerp(x0, tx, e); veh.flip = tx < x0 ? -1 : 1; veh.rot = (veh.rot || 0) + (veh.x - x0) / 75 * (veh.flip); veh.moving = k > 0 && k < 1 ? 1 : 0;
        Object.values(S.a).forEach(q => { if (q.inside && S.o[q.inside] === veh) { q.x = veh.x; q.dir = veh.flip; q.pose = B.do === 'sail' ? 'row' : 'drive'; } }); break; }
      case 'dig': {
        const h = o || Object.values(S.o).find(v => v.t === 'hole'); if (!h) break; const stand = h.x - 210, wk = Math.min(.25, Math.abs(stand - s0.x) / SP.walk / d); a.hold = 'shovel';
        if (k < wk) walkTo(stand, k / wk, SP.walk, 'walk'); else { a.x = stand; a.dir = 1; set('dig'); h.depth = sm(cl(k, wk, 1)); }
        if (k >= 1) { a.pose = 'idle'; } break; }
      case 'open': case 'knock': case 'close': {
        if (!o) break; const tx = target(S, B, a), wk = Math.min(.4, Math.abs(tx - s0.x) / SP.walk / d); if (k < wk) walkTo(tx, k / wk, SP.walk, 'walk'); else { a.x = tx; a.dir = sgn(o.x - tx) || a.dir; const f = cl(k, wk, 1); set(B.do === 'knock' ? 'reach' : 'reach'); if (B.do === 'open') o.open = sm(cl(f, 0, .5)); if (B.do === 'close') o.open = 1 - sm(cl(f, 0, .5)); if (B.do === 'knock') o.knock = Math.abs(Math.sin(f * 14)); } if (k >= 1) a.pose = 'idle'; break; }
      case 'sit': { if (o) { const tx = o.x; walkTo(tx, Math.min(1, k * 2), SP.walk, 'walk'); if (k >= .5) { a.x = tx; set('sit'); } } else set('sit'); break; }
      case 'sleep': { if (o && o.t === 'bed') { walkTo(o.x, Math.min(1, k * 2.5), SP.walk, 'walk'); if (k >= .4) { a.x = o.x + 60; a.y = -62; a.dir = 1; set('lie'); } } else set('lie'); break; }
      case 'carry': case 'put': {
        const crate = o || Object.values(S.o).find(v => ['crate', 'barrel', 'sack'].includes(v.t)); if (!crate) break; const key = Object.keys(S.o).find(q => S.o[q] === crate), dst = B.obj2 && S.o[B.obj2] ? S.o[B.obj2].x : (Number(B.by) || 0) + crate.x;
        if (B.do === 'put') { a.hold = ''; crate.carried = ''; set('idle'); break; }
        const w1 = Math.min(.3, Math.abs(crate.x - s0.x) / SP.walk / d); if (k < w1) walkTo(crate.x - 70, k / w1, SP.walk, 'walk'); else { a.hold = crate.t; crate.carried = id; const f = cl(k, w1, 1), nx = lerp(crate.x - 70, dst - 70, sm(f)); a.dir = sgn(dst - crate.x); a.x = nx; a.ph = s0.ph + Math.abs(nx - s0.x) / SP.walk; set(f < 1 ? 'carry' : 'idle'); if (f >= 1) { crate.x = dst; crate.carried = ''; a.hold = ''; } else crate.x = nx + 70; } break; }
      case 'time': S.tod = lerp(S.tod0 != null ? S.tod0 : S.tod, B.to != null ? Number(B.to) : S.tod, k); break;
      case 'look': case 'point': { if (o) a.dir = sgn(o.x - a.x); else if (B.by) a.dir = sgn(B.by); set(B.do === 'look' ? 'idle' : 'point'); break; }
      case 'fall': set('fall'); a.tt = k * d; break;
      case 'talk': case 'think': case 'wave': case 'shake': case 'cold': case 'handsup': case 'crouch': case 'idle': { if (B.by) a.dir = sgn(B.by); set(B.do === 'cheer' ? 'bounce' : B.do); break; }
      case 'cheer': set('bounce'); break;
      case 'wait': break;
    }
  }
  function newState() {
    const an = P.anim, st = { a: {}, o: {}, tod: typeof an.tod === 'number' ? an.tod : .3 };
    const used = new Set(); (segs() || []).forEach(g => ((g.sc && g.sc.beats) || []).forEach(b => b && b.who && used.add(b.who))); (an.actors || []).filter((ac, i) => i === 0 || used.has(ac.id)).forEach((ac, i) => { st.a[ac.id] = { x: -i * 150, y: 0, dir: 1, mix: 0, alpha: 1, pose: 'idle', ph: 0, hold: '', inside: '' }; });
    return st;
  }
  function declare(S, objs) {
    (objs || []).forEach(d => { if (!d || !d.id || S.o[d.id]) return; const who = Object.values(S.a).find(q => !q.inside) || { x: 0 }; let x = typeof d.ahead === 'number' ? who.x + d.ahead : (typeof d.x === 'number' ? d.x : who.x + 600);
      const SZ = { car: 880, house: 720, cellar: 760, hole: 520, boat: 640, tent: 420 }, wd = t => (SZ[t] || 260) / 2; let guard = 0; while (guard++ < 12 && Object.values(S.o).some(q => Math.abs(q.x - x) < wd(q.t) + wd(d.t) + 140)) x += 260;
      S.o[d.id] = { id: d.id, t: d.t, x, col: d.col, open: 0, depth: 0, rot: 0, reveal: 0, flip: d.flip || 1 }; });
  }
  /* خطة مقطع: تُحسب بدايات الأفعال ومدتها وتُمدَّد لتناسب زمن المقطع المقدّر */
  const STAYS = new Set(['drive', 'sail', 'exit', 'time', 'talk', 'look', 'think', 'idle', 'wait', 'wave', 'shake', 'cold', 'handsup', 'cheer', 'point']);
  function ensureOut(S, B) {   // لا يمشي ولا يحفر وهو داخل بيت/سيارة: يخرج تلقائياً قبل الفعل
    const a = S.a[(B.who && S.a[B.who]) ? B.who : first(S)]; if (a && a.hold === 'shovel' && !['dig', 'walk', 'run', 'look', 'talk', 'idle'].includes(B.do)) a.hold = ''; if (!a || !a.inside || STAYS.has(B.do)) return; const o = S.o[a.inside];
    if (B.do === 'enter' && B.obj === a.inside) return; if (o) { a.x = door(o, OFF[o.t] || 0) + (o.t === 'car' ? (o.flip || 1) * 40 : 60); o.open = 0; } a.inside = ''; a.mix = 0; a.alpha = 1; a.pose = 'idle';
  }
  function plan(sc, S0, fit) {
    const S = clone(S0); if (sc.env && S.env && sc.env !== S.env) { const keep = {}; Object.keys(S.o).forEach(k => { if (Object.values(S.a).some(q => q.inside === k)) keep[k] = S.o[k]; }); S.o = keep; Object.values(S.a).forEach(q => { q.y = 0; q.under = ''; }); } if (sc.env) S.env = sc.env; declare(S, sc.objs); const beats = (sc.beats || []).filter(b => b && b.do && ACTIONS[b.do]), starts = [], durs = [];
    beats.forEach(B => { ensureOut(S, B); starts.push(clone(S)); const d = durOf(S, B); durs.push(d); const before = S.tod; S.tod0 = before; apply(S, B, 1, d, 0); S.o && Object.values(S.o).forEach(o => { o.moving = 0; }); });
    let tot = durs.reduce((a, b) => a + b, 0), sc2 = 1; if (fit && tot > 0) sc2 = Math.max(.6, Math.min(1.7, fit / tot)); const D = durs.map(x => x * sc2);
    return { beats, starts, durs: D, total: tot * sc2, final: S, scale: sc2 };
  }
  function at(pl, age) {
    if (!pl.beats.length) return clone(pl.final); let t = age, j = 0; for (; j < pl.beats.length - 1 && t >= pl.durs[j]; j++) t -= pl.durs[j];
    const k = Math.max(0, Math.min(1, t / pl.durs[j])), S = clone(pl.starts[j]); S.tod0 = S.tod; apply(S, pl.beats[j], k, pl.durs[j], age); S.j = j; S.k = k; S.beat = pl.beats[j]; return S;
  }
  function estDur(text) { const w = String(text || '').trim().split(/\s+/).filter(Boolean).length; return Math.max(2.4, w / 2.5); }
  /* الحالة قبل المقطع i بتتبّع المقاطع السابقة */
  function before(i) {
    let S = newState(); const L = segs(); for (let q = 0; q < i; q++) { const sc = L[q] && L[q].sc; if (sc && sc.beats && sc.beats.length) S = plan(sc, S, estDur(L[q].text)).final; else if (sc && sc.objs) declare(S, sc.objs); }
    Object.values(S.o).forEach(o => { o.moving = 0; }); return S;
  }
  return { plan, at, before, estDur, ACTIONS, STAIR, OFF, clone };
})();
