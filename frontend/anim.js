'use strict';
/* anim.js — قسم الأنيميشن: عنوان كبير + بطاقة ورقية + شخصيات مجسّمة بلا ملامح فوق خلفية، بأسلوب فيديوهات الراوي القصيرة.
   المشهد لكل مقطع: seg.sc = { body:'actors|card|none|narrator', big, env, card(SVG), cardText, actors:[{id,x,act}] } */
const Anim = (() => {
  const ENV = { dark: ['#0a141d', '#16293b'], snow: ['#7e97aa', '#dde7ee'], sea: ['#08202f', '#14587a'], interior: ['#262a31', '#4b5059'], desert: ['#c98f4a', '#f1d296'], city: ['#0e1019', '#2c3148'] };
  const ENV_LABEL = { dark: 'ليل', snow: 'ثلج', sea: 'بحر', interior: 'داخلي', desert: 'صحراء', city: 'مدينة' };
  const ACT_LABEL = { idle: 'واقف', shake: 'يرتجف/يغضب', bounce: 'يقفز فرحاً', jump: 'يقفز', fall: 'يسقط', lean: 'يميل', run: 'يركض' };
  const ACT_BY_EMO = { angry: 'shake', scared: 'shake', scream: 'shake', laugh: 'bounce', excited: 'bounce', shock: 'jump', sad: 'lean', think: 'lean' };
  const BANNERS = [['#2f6fe4', '#fff'], ['#f2f2f2', '#111'], ['#e23b3b', '#fff'], ['#facc15', '#111'], ['#1c1f26', '#fff']];
  let cur = null, t0 = 0, cv = null, raf = 0; const imgs = new Map();
  const ease = t => { t = Math.max(0, Math.min(1, t)); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const hash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

  function ensure() {
    P.anim = Object.assign({ on: false, badge: '', actors: [] }, P.anim || {}); if (!Array.isArray(P.anim.actors)) P.anim.actors = [];
    P.anim.actors = P.anim.actors.filter(a => a && typeof a.id === 'string' && typeof a.svg === 'string'); return P.anim;
  }
  function actorSVG(o = {}) {
    const j = o.jacket || '#b54a3a', pn = o.pants || '#2b3a4a', sk = o.skin || '#f2d6b8', hat = o.hat && o.hat !== 'none' ? o.hat : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 200"><rect x="33" y="112" width="14" height="76" rx="6" fill="${pn}"/><rect x="53" y="112" width="14" height="76" rx="6" fill="${pn}"/>` +
      `<rect x="29" y="183" width="20" height="11" rx="5" fill="#1b1b1f"/><rect x="51" y="183" width="20" height="11" rx="5" fill="#1b1b1f"/>` +
      `<rect x="11" y="60" width="14" height="58" rx="7" fill="${j}"/><rect x="75" y="60" width="14" height="58" rx="7" fill="${j}"/><rect x="25" y="55" width="50" height="66" rx="15" fill="${j}"/>` +
      `<circle cx="18" cy="121" r="6.5" fill="${sk}"/><circle cx="82" cy="121" r="6.5" fill="${sk}"/><rect x="43" y="44" width="14" height="16" rx="4" fill="${sk}"/><circle cx="50" cy="30" r="19" fill="${sk}"/>` +
      (hat ? `<path d="M30 30a20 20 0 0 1 40 0z" fill="${hat}"/><rect x="29" y="27" width="42" height="7" rx="3.5" fill="${hat}"/>` : '') + '</svg>';
  }
  const cleanSVG = t => { const m = String(t).match(/<svg[\s\S]*<\/svg>/i); if (!m) throw new Error('الملف ليس SVG صالحاً'); let s = m[0].replace(/<\s*(script|foreignObject|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/javascript:/gi, ''); if (!/viewBox/i.test(s)) s = s.replace(/<svg/i, '<svg viewBox="0 0 100 100"'); if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"'); return s; };

  function img(svg) {
    if (!svg) return null; let e = imgs.get(svg);
    if (!e) { e = { im: new Image(), ok: false, p: null }; const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); e.p = new Promise(r => { e.im.onload = () => { e.ok = true; r(); }; e.im.onerror = () => r(); }); e.im.src = url; imgs.set(svg, e); }
    return e.ok ? e.im : null;
  }
  const preload = () => { const L = []; ensure().actors.forEach(a => { img(a.svg); L.push(imgs.get(a.svg).p); }); segs().forEach(s => { if (s.sc && s.sc.card) { img(s.sc.card); L.push(imgs.get(s.sc.card).p); } }); return Promise.all(L); };

  const covering = () => !!(P.anim && P.anim.on && cur && cur.body !== 'narrator' && cur.body);
  function set(seg) { cur = seg && seg.sc && P.anim && P.anim.on ? seg.sc : null; t0 = performance.now(); const st = document.getElementById('stage'); if (st) st.classList.toggle('anim-cover', covering()); }

  function fitText(ctx, text, maxW, size, weight, family) { let s = size; do { ctx.font = `${weight} ${s}px ${family}`; if (ctx.measureText(text).width <= maxW) break; s -= 2; } while (s > 20); return s; }
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };

  function drawBadge(ctx, W, H) {
    const t = (P.anim.badge || '').trim(); if (!t) return; ctx.save(); ctx.direction = 'ltr'; const fs = W * .034; ctx.font = `800 ${fs}px Cairo, sans-serif`; const w = ctx.measureText(t).width + fs * 3.2, h = fs * 1.9, x = (W - w) / 2, y = H * .045;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(ctx, x, y, w, h, h / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(t, x + fs * 2.2, y + h / 2 + 1);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = fs * .11; ctx.lineCap = 'round'; for (let i = 0; i < 4; i++) { const px = x + fs * .8 + i * fs * .2; ctx.beginPath(); ctx.moveTo(px, y + h * .28); ctx.lineTo(px, y + h * .72); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(x + fs * .65, y + h * .65); ctx.lineTo(x + fs * 1.5, y + h * .35); ctx.stroke(); ctx.restore();
  }
  function drawBanner(ctx, W, H, age) {
    const t = cur && String(cur.big || '').trim(); if (!t) return; const h = hash(t), [bg, fg] = BANNERS[h % BANNERS.length], rot = ((h >> 3) % 5 - 2) * .012, k = ease(age / .32);
    ctx.save(); ctx.direction = /[؀-ۿ]/.test(t) ? 'rtl' : 'ltr'; const txt = /[a-z]/i.test(t) ? t.toUpperCase() : t, fam = /[؀-ۿ]/.test(t) ? "Cairo, Tajawal, sans-serif" : "Impact, 'Arial Black', Cairo, sans-serif";
    const fs = fitText(ctx, txt, W * .74, W * .115, 900, fam); ctx.font = `900 ${fs}px ${fam}`; const tw = ctx.measureText(txt).width, bw = tw + fs * .9, bh = fs * 1.5, cx = W / 2, cy = H * .135;
    ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(.55 + .45 * k, .55 + .45 * k); ctx.globalAlpha = Math.min(1, age / .12);
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = fs * .3; ctx.shadowOffsetY = fs * .08; ctx.fillStyle = bg; rr(ctx, -bw / 2, -bh / 2, bw, bh, fs * .12); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, fs * .05); ctx.restore();
  }
  function drawCard(ctx, W, H, age) {
    const k = ease(age / .35), cw = W * .78, ch = Math.min(H * .5, cw * 1.02), cx = W / 2, cy = H * .47 + (1 - k) * H * .04; ctx.save(); ctx.globalAlpha = Math.min(1, age / .2); ctx.translate(cx, cy); ctx.scale(.9 + .1 * k, .9 + .1 * k);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = W * .03; ctx.shadowOffsetY = W * .012; ctx.fillStyle = '#efe9dc'; rr(ctx, -cw / 2, -ch / 2, cw, ch, W * .018); ctx.fill(); ctx.shadowColor = 'transparent';
    const im = img(cur.card), pad = cw * .08;
    if (im) { const iw = cw - pad * 2, ih = ch - pad * 2, r = Math.min(iw / (im.naturalWidth || 100), ih / (im.naturalHeight || 100)), w = (im.naturalWidth || 100) * r, h = (im.naturalHeight || 100) * r; ctx.drawImage(im, -w / 2, -h / 2, w, h); }
    else if (cur.cardText || cur.big) { const t = String(cur.cardText || cur.big); ctx.fillStyle = '#23272f'; ctx.direction = /[؀-ۿ]/.test(t) ? 'rtl' : 'ltr'; const fs = fitText(ctx, t, cw * .8, W * .1, 900, 'Cairo, sans-serif'); ctx.font = `900 ${fs}px Cairo, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, 0, 0); }
    ctx.restore();
  }
  function drawActors(ctx, W, H, age) {
    const list = (cur.actors || []).map(a => ({ a, def: P.anim.actors.find(x => x.id === a.id) })).filter(x => x.def); const gy = H * .72, n = Math.max(1, list.length), ah = H * (n > 2 ? .27 : .33);
    const g = ctx.createLinearGradient(0, gy - 4, 0, H); g.addColorStop(0, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = g; ctx.fillRect(0, gy - 4, W, H - gy + 4);
    list.forEach(({ a, def }, i) => {
      const im = img(def.svg); if (!im) return; const ratio = (im.naturalWidth || 100) / (im.naturalHeight || 200), w = ah * ratio, ph = i * 1.7; let x = a.x * W, y = gy, rot = 0, tt = age + ph; const act = a.act || 'idle';
      if (act === 'idle') y += Math.sin(tt * 2) * H * .004; else if (act === 'shake') { x += Math.sin(tt * 42) * W * .006; rot = Math.sin(tt * 30) * .03; } else if (act === 'bounce') y -= Math.abs(Math.sin(tt * 6)) * H * .03;
      else if (act === 'jump') y -= Math.max(0, Math.sin(tt * 3)) * H * .07; else if (act === 'fall') rot = Math.min(age * 1.3, 1.45); else if (act === 'lean') rot = Math.sin(tt * 1.4) * .07; else if (act === 'run') { x += Math.sin(tt * 3) * W * .03; y -= Math.abs(Math.sin(tt * 9)) * H * .012; rot = .07; }
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, gy + 3, w * .5, H * .007, 0, 0, 7); ctx.fill(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(im, -w / 2, -ah, w, ah); ctx.restore();
    });
  }
  function drawBg(ctx, W, H) { const c = ENV[cur.env] || ENV.dark, g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, c[0]); g.addColorStop(1, c[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }

  // يرسم المشهد كاملاً (خلفية + جسم) عند التغطية، ثم الشارة والعنوان دائماً
  function draw(ctx, W, H) {
    if (!P.anim || !P.anim.on || !cur) return; const age = (performance.now() - t0) / 1000;
    if (covering()) { drawBg(ctx, W, H); if (cur.body === 'card') drawCard(ctx, W, H, age); else if (cur.body === 'actors') drawActors(ctx, W, H, age); }
    drawBadge(ctx, W, H); drawBanner(ctx, W, H, age);
  }
  function loop() { raf = 0; if (!cv) return; const a = A(), ctx = cv.getContext('2d'); if (cv.width !== a.w) { cv.width = a.w; cv.height = a.h; } ctx.clearRect(0, 0, a.w, a.h); try { draw(ctx, a.w, a.h); } catch (e) { /* لقطة فاشلة */ } raf = requestAnimationFrame(loop); }
  function start() { if (!raf && cv) raf = requestAnimationFrame(loop); }
  function mount() { cv = document.getElementById('lyAnim'); start(); }

  /* ---------- الخطة ---------- */
  function localPlan(texts) {
    const actors = [{ id: 'a1', name: 'الشخصية 1', jacket: '#b54a3a', pants: '#2b3a4a', hat: '#222831', skin: '#f2d6b8' }, { id: 'a2', name: 'الشخصية 2', jacket: '#3a6aa5', pants: '#3a3f2b', hat: 'none', skin: '#e8c5a0' }];
    const scenes = texts.map((t, i) => { const num = (t.match(/[0-9٠-٩]+(?:[:.,][0-9٠-٩]+)*\s*\S*/) || [])[0] || ''; const emo = (segs()[i] && segs()[i].emotion) || 'neutral';
      return { body: num ? 'card' : (i % 3 === 1 ? 'card' : 'actors'), big: num ? num.trim().slice(0, 24) : (i % 2 === 0 ? t.split(/\s+/).slice(0, 2).join(' ') : ''), env: 'dark', card: '', cardText: num ? num.trim() : t.split(/\s+/).slice(0, 2).join(' '), actors: [{ id: 'a1', x: .35, act: ACT_BY_EMO[emo] || 'idle' }, { id: 'a2', x: .68, act: 'idle' }] }; });
    return { actors, scenes };
  }
  function applyPlan(plan) {
    const an = ensure(); const keep = an.actors.filter(a => a.custom);
    an.actors = keep.concat((plan.actors || []).filter(a => !keep.some(k => k.id === a.id)).map(a => ({ id: a.id, name: a.name || a.id, jacket: a.jacket, pants: a.pants, hat: a.hat, skin: a.skin, svg: actorSVG(a) })));
    segs().forEach((s, i) => { const sc = (plan.scenes || [])[i]; if (!sc) return; s.sc = { body: sc.body || 'actors', big: sc.big || '', env: sc.env || 'dark', card: s.sc && s.sc.card && !sc.card ? s.sc.card : '', cardDesc: sc.card || '', cardText: sc.cardText || '', actors: (sc.actors || []).filter(x => an.actors.some(a => a.id === x.id)) }; });
  }
  return { ENV_LABEL, ACT_LABEL, ensure, actorSVG, cleanSVG, img, preload, set, covering, draw, mount, start, localPlan, applyPlan, get current() { return cur; } };
})();
