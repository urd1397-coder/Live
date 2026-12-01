'use strict';
/* anim.js — قسم الأنيميشن: عنوان كبير + بطاقة ورقية + شخصيات مجسّمة بلا ملامح فوق خلفية، بأسلوب فيديوهات الراوي القصيرة.
   المشهد لكل مقطع: seg.sc = { body:'actors|card|none|narrator', big, env, card(SVG), cardText, actors:[{id,x,act}] } */
const Anim = (() => {
  const ENV = { dark: ['#0a141d', '#16293b'], snow: ['#7e97aa', '#dde7ee'], sea: ['#08202f', '#14587a'], interior: ['#262a31', '#4b5059'], desert: ['#c98f4a', '#f1d296'], city: ['#0e1019', '#2c3148'] };
  const ICON_LABEL = { snow: 'ثلج', cold: 'برد', sun: 'شمس', fire: 'نار', house: 'بيت', car: 'سيارة', ship: 'سفينة', plane: 'طائرة', clock: 'ساعة', battery: 'بطارية', bolt: 'برق/كهرباء', heart: 'قلب', skull: 'خطر', tree: 'شجرة', mountain: 'جبل', key: 'مفتاح', door: 'باب', box: 'صندوق', phone: 'هاتف', radio: 'راديو', storm: 'عاصفة', food: 'طعام', lamp: 'مصباح', warning: 'تحذير', map: 'خريطة', money: 'مال', shield: 'درع', wave: 'موج' };
  const ENV_LABEL = { dark: 'ليل', snow: 'ثلج', sea: 'بحر', interior: 'داخلي', desert: 'صحراء', city: 'مدينة', prison: 'سجن', forest: 'غابة' };
  const ACT_LABEL = Figure.POSES;
  const ACT_BY_EMO = { angry: 'shake', scared: 'cold', scream: 'handsup', laugh: 'bounce', excited: 'bounce', shock: 'jump', sad: 'lean', think: 'think' };
  const BANNERS = [['#2f6fe4', '#fff'], ['#f2f2f2', '#111'], ['#e23b3b', '#fff'], ['#facc15', '#111'], ['#1c1f26', '#fff']];
  let cur = null, t0 = 0, cv = null, raf = 0; const imgs = new Map();
  const ease = t => { t = Math.max(0, Math.min(1, t)); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const hash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };


  /* ---------- مكتبة الأيقونات المسطّحة (تُرسم للأشياء المذكورة في الجملة) ---------- */
  const ICONS = {
    snow: '<g stroke="#d8efff" stroke-width="6" stroke-linecap="round" fill="none"><path d="M50 8v84M14 29l72 42M14 71l72-42"/><path d="M41 15l9 9 9-9M41 85l9-9 9 9M10 38l12 3-3 12M90 62l-12-3 3-12M10 62l12-3-3-12M90 38l-12 3 3 12"/></g>',
    cold: '<rect x="41" y="8" width="18" height="64" rx="9" fill="#f1f1f1"/><circle cx="50" cy="78" r="16" fill="#e23b3b"/><rect x="46" y="40" width="8" height="38" fill="#e23b3b"/><path d="M64 20h12M64 32h8M64 44h12" stroke="#cfd6df" stroke-width="3"/>',
    sun: '<circle cx="50" cy="50" r="20" fill="#ffc933"/><g stroke="#ffc933" stroke-width="6" stroke-linecap="round"><path d="M50 8v12M50 80v12M8 50h12M80 50h12M20 20l8 8M72 72l8 8M80 20l-8 8M28 72l-8 8"/></g>',
    fire: '<path d="M50 6c6 18 28 26 28 52a28 28 0 0 1-56 0c0-14 7-20 13-31 5 9 9 10 14 5-2-10-1-17 1-26z" fill="#ff6a1a"/><path d="M50 40c4 10 14 15 14 28a14 14 0 0 1-28 0c0-8 5-12 8-18 3 5 5 5 8 2z" fill="#ffd23a"/>',
    house: '<path d="M10 50L50 14l40 36z" fill="#8a3b2e"/><rect x="20" y="50" width="60" height="38" fill="#d9c7a1"/><rect x="43" y="62" width="14" height="26" fill="#5a3b2a"/><rect x="26" y="58" width="12" height="12" fill="#7fb4d8"/>',
    car: '<path d="M8 62l8-20q3-6 10-6h32q7 0 11 6l12 14q8 1 11 6v10H8z" fill="#cf3b3b"/><path d="M26 40h14v14H20zM46 40h14l8 14H46z" fill="#cfe6f5"/><circle cx="28" cy="74" r="10" fill="#222"/><circle cx="74" cy="74" r="10" fill="#222"/><circle cx="28" cy="74" r="4" fill="#aaa"/><circle cx="74" cy="74" r="4" fill="#aaa"/>',
    ship: '<path d="M10 62h80l-12 22H24z" fill="#b53a3a"/><rect x="48" y="14" width="4" height="48" fill="#555"/><path d="M52 16l28 38H52z" fill="#f1efe6"/><path d="M46 24L24 54h22z" fill="#e3ddcb"/>',
    plane: '<path d="M50 6c4 0 6 4 6 10v22l34 22v8L56 52v20l12 10v6l-18-4-18 4v-6l12-10V52L10 68v-8l34-22V16c0-6 2-10 6-10z" fill="#e8edf3"/>',
    clock: '<circle cx="50" cy="50" r="40" fill="#f4f0e6" stroke="#2a2d34" stroke-width="6"/><path d="M50 22v30l20 12" stroke="#2a2d34" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="50" cy="50" r="4" fill="#d33"/>',
    battery: '<rect x="14" y="30" width="68" height="40" rx="8" fill="#2d3340"/><rect x="82" y="42" width="8" height="16" rx="3" fill="#2d3340"/><rect x="20" y="36" width="22" height="28" rx="4" fill="#e23b3b"/><path d="M54 36l-8 16h8l-4 12 14-18h-9l6-10z" fill="#ffd23a"/>',
    bolt: '<path d="M58 4L20 54h26l-8 42 42-56H54z" fill="#ffd23a" stroke="#f0a800" stroke-width="3" stroke-linejoin="round"/>',
    heart: '<path d="M50 88C16 62 8 44 8 31 8 19 17 12 28 12c9 0 17 6 22 14 5-8 13-14 22-14 11 0 20 7 20 19 0 13-8 31-42 57z" fill="#e0344f"/>',
    skull: '<path d="M50 8c-22 0-34 15-34 33 0 12 6 19 14 23v14h40V64c8-4 14-11 14-23C84 23 72 8 50 8z" fill="#ece8dc"/><circle cx="36" cy="44" r="9" fill="#23262d"/><circle cx="64" cy="44" r="9" fill="#23262d"/><path d="M45 62l5-8 5 8z" fill="#23262d"/><path d="M40 78v10M50 78v10M60 78v10" stroke="#23262d" stroke-width="3"/>',
    tree: '<rect x="44" y="56" width="12" height="34" fill="#6b4a2f"/><circle cx="50" cy="36" r="26" fill="#2f7a46"/><circle cx="32" cy="50" r="16" fill="#3a8f54"/><circle cx="68" cy="50" r="16" fill="#3a8f54"/>',
    mountain: '<path d="M2 88L36 22l20 32 12-16 30 50z" fill="#566274"/><path d="M36 22l-9 15 9-4 6 6 5-8z" fill="#f1f5f9"/>',
    key: '<circle cx="30" cy="40" r="20" fill="none" stroke="#f0c040" stroke-width="9"/><path d="M48 52l38 30M72 70l-8 10M82 78l-8 10" stroke="#f0c040" stroke-width="9" stroke-linecap="round" fill="none"/>',
    door: '<rect x="22" y="8" width="56" height="86" rx="4" fill="#6b4a2f"/><rect x="30" y="16" width="40" height="30" fill="#7e5a3a"/><rect x="30" y="54" width="40" height="32" fill="#7e5a3a"/><circle cx="68" cy="56" r="4" fill="#f0c040"/>',
    box: '<path d="M12 32l38-18 38 18v46L50 92 12 78z" fill="#b9854a"/><path d="M12 32l38 18 38-18M50 50v42" stroke="#8a5f2f" stroke-width="4" fill="none"/>',
    phone: '<rect x="28" y="6" width="44" height="88" rx="9" fill="#23262d"/><rect x="33" y="16" width="34" height="62" rx="3" fill="#5ea0dd"/><circle cx="50" cy="86" r="3.5" fill="#777"/>',
    radio: '<rect x="12" y="38" width="76" height="46" rx="7" fill="#3a3f4b"/><circle cx="34" cy="62" r="13" fill="#9aa3b2"/><rect x="56" y="50" width="26" height="6" fill="#9aa3b2"/><rect x="56" y="62" width="26" height="6" fill="#9aa3b2"/><path d="M70 38L84 8" stroke="#aab" stroke-width="3"/>',
    storm: '<path d="M26 56a16 16 0 0 1 4-31 22 22 0 0 1 42 4 14 14 0 0 1 2 27z" fill="#6a7485"/><path d="M54 52l-10 18h10l-6 20 20-26H56l6-12z" fill="#ffd23a"/>',
    food: '<rect x="24" y="22" width="52" height="64" rx="8" fill="#d9a441"/><rect x="24" y="36" width="52" height="30" fill="#c0392b"/><ellipse cx="50" cy="22" rx="26" ry="7" fill="#c9cfd6"/>',
    lamp: '<path d="M34 56a24 24 0 1 1 32 0c-4 4-6 8-6 14H40c0-6-2-10-6-14z" fill="#ffe27a"/><rect x="40" y="72" width="20" height="8" rx="3" fill="#8a8f99"/><rect x="43" y="82" width="14" height="7" rx="3" fill="#8a8f99"/>',
    warning: '<path d="M50 8L94 86H6z" fill="#f2b705" stroke="#222" stroke-width="5" stroke-linejoin="round"/><rect x="46" y="34" width="8" height="28" rx="3" fill="#222"/><circle cx="50" cy="72" r="5" fill="#222"/>',
    map: '<path d="M8 22l28-10 28 10 28-10v66l-28 10-28-10-28 10z" fill="#e9dfbd"/><path d="M36 12v66M64 22v66" stroke="#b9a874" stroke-width="3"/><path d="M52 30l16 22 6-5 4-14" stroke="#d33" stroke-width="4" fill="none" stroke-linecap="round"/>',
    money: '<rect x="8" y="26" width="84" height="48" rx="6" fill="#3f9a5b"/><circle cx="50" cy="50" r="14" fill="#2a7a42"/><text x="50" y="57" font-size="20" font-weight="800" text-anchor="middle" fill="#cdeed6" font-family="Arial">$</text>',
    shield: '<path d="M50 6l36 12v30c0 22-16 38-36 46C30 86 14 70 14 48V18z" fill="#3f6fc4"/><path d="M50 14l28 10v24c0 18-12 30-28 38z" fill="#5b8be0"/>',
    wave: '<path d="M0 60q12-16 25 0t25 0 25 0 25 0v40H0z" fill="#1f6f9c"/><path d="M0 44q12-16 25 0t25 0 25 0 25 0v14q-12 14-25 0t-25 0-25 0-25 0z" fill="#3a9bd0"/>'
  };
  const iconSVG = k => ICONS[k] ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${ICONS[k]}</svg>` : '';
  // كلمات مفتاحية عربية → أيقونة (الأولوية بالترتيب)
  const KEYS = [['snow', /ثلج|جليد|صقيع|تجمد|متجمد|الجليد/], ['cold', /برد|بارد|درجة|حرارة|صفر|تجمّد/], ['battery', /بطاري|ليثيوم|شحن|مولد|الطاقة/], ['bolt', /كهرب|صاعق|برق|خط الطوارئ|أسلاك|كابل/], ['storm', /عاصف|رعد|مطر|إعصار|عواصف/],
    ['fire', /نار|حريق|يحترق|مدفأ|دفء|دافئ|اشتعل/], ['door', /باب|مدخل|يفتح|أغلق|مغلق|يطرق/], ['key', /مفتاح/], ['house', /بيت|منزل|ملجأ|مأوى|كوخ|مخبأ|غرفة|قاعة/], ['car', /سيار|شاحن|قيادة|يقود/], ['ship', /سفين|قارب|ميناء|غرق|باخرة/], ['wave', /بحر|موج|نهر|فيضان/],
    ['plane', /طائر|طيران|مطار|مروحي/], ['clock', /ساع|دقيق|ثاني|وقت|مهلة|ينتهي|ليلة|يوم/], ['skull', /موت|مات|يموت|قتل|جثة|هلاك|ميت|مقتل/], ['heart', /قلب|حب|أحب|اشتاق|عاطف/], ['warning', /خطر|تحذير|إنذار|كارثة|انهيار/],
    ['phone', /هاتف|جوال|اتصال|مكالم|رسالة/], ['radio', /راديو|إشارة|بث|نداء|لاسلكي/], ['map', /خريط|اتجاه|شمال|جنوب|مسار|طريق|ممر/], ['food', /طعام|أكل|جوع|جائع|خبز|مؤن|غذاء/], ['lamp', /ضوء|نور|مصباح|ظلام|عتمة|مظلم/],
    ['money', /مال|دولار|ثمن|ذهب|ثروة/], ['shield', /حماي|يحمي|أمان|درع/], ['mountain', /جبل|قمة|منحدر|تلة/], ['tree', /شجر|غابة|أشجار/], ['sun', /شمس|صباح|فجر|ضحى/], ['box', /صندوق|حقيبة|طرد|علبة/]];
  const VERB = [[/سقط|يسقط|انهار|ينهار|وقع|تعثر|انزلق/, 'fall'], [/ركض|يركض|هرب|يهرب|فرّ|اندفع|عدا|يجري|جرى/, 'run'], [/يتجمد|تجمد|ارتجف من البرد|يرتجف من البرد|البرد القارس|برد/, 'cold'], [/صرخ|يصرخ|غضب|يغضب|ارتجف|يرتجف|خاف|يخاف|ارتعد|يرتعش|ترتجف/, 'shake'], [/قفز|يقفز|ثب/, 'jump'], [/رفع يديه|انتصر|ينتصر|استسلم|يستسلم/, 'handsup'], [/ضحك|يضحك|فرح|يفرح|ابتهج/, 'bounce'], [/جلس|يجلس|قعد|ينتظر|انتظر/, 'sit'], [/اختبأ|يختبئ|زحف|انحنى|ينحني/, 'crouch'], [/أشار|يشير|هناك|لاحظ|انظر|ينظر إلى/, 'point'], [/مشى|يمشي|سار|يسير|توجه|اقترب|يقترب|تقدم/, 'walk'], [/فكر|يفكر|تساءل|يتساءل|ربما|يتذكر|تذكر/, 'think'], [/حزن|بكى|يبكي|حزين|تعب/, 'lean'], [/قال|قالت|يقول|همس|تحدث|سأل|أجاب/, 'talk']];
  const norm = t => String(t).replace(/[ً-ْـ]/g, '');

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
  const preload = () => { const L = []; ensure().actors.forEach(a => { img(a.svg); L.push(imgs.get(a.svg).p); }); Object.keys(ICONS).forEach(k => { const v = iconSVG(k); img(v); L.push(imgs.get(v).p); }); segs().forEach(s => { if (s.sc && s.sc.img) { photo(s.sc.img); const e = photos.get(s.sc.img); if (e) L.push(e.p); } if (s.sc && s.sc.card) { img(s.sc.card); L.push(imgs.get(s.sc.card).p); } }); return Promise.all(L); };

  const covering = () => !!(P.anim && P.anim.on && cur && cur.body !== 'narrator' && cur.body);
  const photos = new Map();
  function photo(src) { if (!src) return null; let e = photos.get(src); if (!e) { e = { im: new Image(), ok: false, p: null }; e.p = new Promise(r => { e.im.onload = () => { e.ok = true; r(); }; e.im.onerror = () => r(); }); e.im.src = src; photos.set(src, e); } return e.ok ? e.im : null; }
  const FOC = [[.5, .5, 1.04], [.3, .4, 1.55], [.7, .58, 1.3], [.5, .32, 1.95], [.45, .6, 1.12]];
  function drawPhoto(ctx, W, H, age) {   // صورة مولّدة: تقريب وتحريك بين نقاط تركيز مع «قطع» كل ~2.4ث
    const im = photo(cur.img); if (!im) { ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, W, H); return; }
    const cyc = 2.4, n = Math.floor(age / cyc), loc = age - n * cyc, f = FOC[(n + (cur.shot === 'close' ? 1 : 0)) % FOC.length], zoom = f[2] * (1 + .07 * loc / cyc) * (1 + .08 * (1 - ease(loc / .25)) * (n > 0 ? 1 : 0));
    const iw = im.naturalWidth, ih = im.naturalHeight, s0 = Math.max(W / iw, H / ih), sc = s0 * zoom; let x = W / 2 - f[0] * iw * sc, y = H / 2 - f[1] * ih * sc; x = Math.min(0, Math.max(W - iw * sc, x)); y = Math.min(0, Math.max(H - ih * sc, y));
    ctx.drawImage(im, x, y, iw * sc, ih * sc);
  }
  let curPlan = null;
  function set(seg) {
    cur = seg && seg.sc && P.anim && P.anim.on ? seg.sc : null; t0 = performance.now(); curPlan = null;
    if (cur && cur.body === 'world') { try { const L = segs(), i = L.indexOf(seg); curPlan = Sim.plan(cur, Sim.before(Math.max(0, i)), Sim.estDur(seg.text)); } catch (e) { curPlan = null; } }
    const st = document.getElementById('stage'); if (st) st.classList.toggle('anim-cover', covering());
  }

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
    if (!cur.card && cur.info && cur.info.kind) { World.info(ctx, W, H, cur.info, age, W / 2, H * .47, 1.05); return; }
    const k = ease(age / .35), cw = W * .78, ch = Math.min(H * .5, cw * 1.02), cx = W / 2, cy = H * .47 + (1 - k) * H * .04; ctx.save(); ctx.globalAlpha = Math.min(1, age / .2); ctx.translate(cx, cy); ctx.scale(.9 + .1 * k, .9 + .1 * k);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = W * .03; ctx.shadowOffsetY = W * .012; ctx.fillStyle = '#efe9dc'; rr(ctx, -cw / 2, -ch / 2, cw, ch, W * .018); ctx.fill(); ctx.shadowColor = 'transparent';
    const im = img(cur.card), pad = cw * .08;
    if (im) { const iw = cw - pad * 2, ih = ch - pad * 2, r = Math.min(iw / (im.naturalWidth || 100), ih / (im.naturalHeight || 100)), w = (im.naturalWidth || 100) * r, h = (im.naturalHeight || 100) * r; ctx.drawImage(im, -w / 2, -h / 2, w, h); }
    else if (cur.cardText || cur.big) { const t = String(cur.cardText || cur.big); ctx.fillStyle = '#23272f'; ctx.direction = /[؀-ۿ]/.test(t) ? 'rtl' : 'ltr'; const fs = fitText(ctx, t, cw * .8, W * .1, 900, 'Cairo, sans-serif'); ctx.font = `900 ${fs}px Cairo, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, 0, 0); }
    ctx.restore();
  }
  const SHOT_H = { wide: .27, mid: .40, close: .54, low: .44 }, SHOT_ALT = { wide: 'mid', mid: 'close', close: 'mid', low: 'wide' };
  const GROUND = new Set(['house', 'car', 'ship', 'door', 'tree', 'mountain', 'box', 'lamp', 'fire']);
  const BIG = new Set(['house', 'ship', 'mountain', 'car']);
  const shotAt = age => { const base = cur.shot || 'mid', cyc = 2.6, n = Math.floor(age / cyc); return { name: n % 2 ? (SHOT_ALT[base] || 'mid') : base, pop: n > 0 ? ease((age - n * cyc) / .28) : 1, n }; };

  function drawActors(ctx, W, H, age, gy, shot) {
    const list = (cur.actors || []).map(a => ({ a, def: P.anim.actors.find(x => x.id === a.id) })).filter(x => x.def), n = Math.max(1, list.length);
    const ah = H * (SHOT_H[shot] || .4) * (n > 2 ? .82 : 1), fy = gy + (shot === 'close' ? H * .15 : shot === 'low' ? H * .05 : 0);
    list.forEach(({ a, def }, i) => {
      const ph = i * 1.7, tt = age + ph, act = a.act || 'idle', other = list.find((x, j) => j !== i), dir = other ? (a.x <= other.a.x ? 1 : -1) : (a.x < .5 ? 1 : -1), sp = act === 'run' ? .15 : act === 'walk' ? .05 : 0;
      let x = a.x * W + dir * Math.min(age * sp * W, W * .26), y = fy;
      if (!def.custom) { Figure.draw(ctx, x, y, ah * (i ? .96 : 1), { jacket: def.jacket, pants: def.pants, skin: def.skin, hat: def.hat, pose: act, t: age, ph, dir }); return; }
      const im = img(def.svg); if (!im) return; const ratio = (im.naturalWidth || 100) / (im.naturalHeight || 200), w = ah * ratio; let rot = 0;
      if (act === 'shake' || act === 'cold') { x += Math.sin(tt * 42) * W * .006; rot = Math.sin(tt * 30) * .03; } else if (act === 'bounce' || act === 'jump') y -= Math.abs(Math.sin(tt * 5)) * H * .04; else if (act === 'fall') rot = Math.min(age * 1.3, 1.45); else if (act === 'lean') rot = Math.sin(tt * 1.4) * .07; else if (act === 'run' || act === 'walk') y -= Math.abs(Math.sin(tt * 8)) * H * .012; else y += Math.sin(tt * 2) * H * .004;
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + 3, w * .5, H * .007, 0, 0, 7); ctx.fill(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(im, -w / 2, -ah, w, ah); ctx.restore();
    });
  }
  function drawFx(ctx, W, H, age) {
    const fx = cur.fx; if (!fx || fx === 'none') return; ctx.save(); const n = fx === 'stars' ? 40 : 80;
    for (let i = 0; i < n; i++) { const r = (i * 9301 + 49297) % 233280 / 233280, r2 = (i * 7919 + 1237) % 10007 / 10007;
      if (fx === 'snow') { const y = ((age * (60 + r * 90) + r2 * H) % H), x = (r * W + Math.sin(age + i) * 26 + W) % W; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(x, y, 3 + r2 * 6, 0, 7); ctx.fill(); }
      else if (fx === 'rain') { const y = ((age * (900 + r * 400) + r2 * H) % H), x = (r * W * 1.2) % W; ctx.strokeStyle = 'rgba(190,215,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 12, y + 44); ctx.stroke(); }
      else if (fx === 'embers') { const y = H - ((age * (60 + r * 90) + r2 * H) % H), x = (r * W + Math.sin(age * 2 + i) * 18 + W) % W; ctx.fillStyle = `rgba(255,${120 + r2 * 100 | 0},40,.8)`; ctx.beginPath(); ctx.arc(x, y, 2 + r2 * 3, 0, 7); ctx.fill(); }
      else { const x = r * W, y = r2 * H * .6, tw = .4 + .6 * Math.abs(Math.sin(age * 1.5 + i)); ctx.fillStyle = `rgba(255,255,255,${tw})`; ctx.beginPath(); ctx.arc(x, y, 2 + r * 2, 0, 7); ctx.fill(); } }
    ctx.restore();
  }
  function drawProps(ctx, W, H, age, gy, floaters) {
    (cur.props || []).forEach((p, i) => { const grounded = GROUND.has(p.k) || cur.body === 'none'; if (floaters === grounded && cur.body !== 'none') return; const im = img(iconSVG(p.k)); if (!im) return; const k = ease((age - i * .15) / .4); if (k <= 0) return;
      let x = (p.x || .5) * W, rot = 0, sc = 1; const base = W * (BIG.has(p.k) ? .5 : .32) * (p.s || 1) * (.5 + .5 * k);
      if (p.k === 'fire') sc = 1 + Math.sin(age * 14) * .05; else if (p.k === 'skull' || p.k === 'warning') rot = Math.sin(age * 18) * .05; else if (p.k === 'clock') rot = Math.sin(age * 3) * .04;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.4);
      if (grounded && cur.body !== 'none') { const y = gy + H * .012; ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, base * .42, base * .05, 0, 0, 7); ctx.fill(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.drawImage(im, -base / 2, -base * .96, base, base); }
      else { const y = Math.min(p.y || .3, .26) * H + Math.sin(age * 1.8 + i) * H * .006, R = Math.min(base, W * .26) * .5; ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = R * .25; ctx.shadowOffsetY = R * .08; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = R * .07; ctx.strokeStyle = BANNERS[hash(p.k) % BANNERS.length][0]; ctx.stroke(); ctx.drawImage(im, -R * .72, -R * .72, R * 1.44, R * 1.44); }
      ctx.restore(); });
  }
  function drawHook(ctx, W, H, age) {
    const t = String(cur.big || '').trim(); if (!t) return; const k = ease(age / .28), sh = age < .5 ? Math.sin(age * 60) * W * .008 * (1 - age / .5) : 0, cy = H * .15, rot = -.03;
    ctx.save(); ctx.direction = /[؀-ۿ]/.test(t) ? 'rtl' : 'ltr'; const txt = /[a-z]/i.test(t) ? t.toUpperCase() : t, fam = "Cairo, Tajawal, 'Arial Black', sans-serif"; const fs = fitText(ctx, txt, W * .82, W * .14, 900, fam); ctx.font = `900 ${fs}px ${fam}`;
    const tw = ctx.measureText(txt).width, bw = tw + fs * 1.0, bh = fs * 1.6; ctx.translate(W / 2 + sh, cy); ctx.rotate(rot); ctx.scale(.5 + .5 * k, .5 + .5 * k); ctx.globalAlpha = Math.min(1, age / .1);
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = fs * .35; ctx.shadowOffsetY = fs * .1; ctx.fillStyle = '#facc15'; rr(ctx, -bw / 2, -bh / 2, bw, bh, fs * .14); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.lineWidth = fs * .07; ctx.strokeStyle = '#111'; ctx.stroke(); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, fs * .05); ctx.restore();
  }
  function drawEnd(ctx, W, H, age) {
    const k = ease((age - .8) / .4); if (k <= 0) return; const t = (P.anim.endText || 'تابع الجزء التالي'), fs = W * .05; ctx.save(); ctx.direction = 'rtl'; ctx.font = `900 ${fs}px Cairo, sans-serif`; const w = ctx.measureText(t).width + fs * 2.6, h = fs * 2, x = W / 2 - w / 2, y = H * .9 + (1 - k) * H * .05;
    ctx.globalAlpha = k; ctx.fillStyle = '#e23b3b'; rr(ctx, x, y, w, h, h / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, W / 2 + fs * .5, y + h / 2 + 2); ctx.beginPath(); const ax = x + fs * .6 + Math.sin(age * 6) * 3; ctx.moveTo(ax + fs * .5, y + h * .3); ctx.lineTo(ax, y + h / 2); ctx.lineTo(ax + fs * .5, y + h * .7); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // يرسم المشهد كاملاً (خلفية + جسم) عند التغطية، ثم الشارة والعنوان دائماً
  function draw(ctx, W, H, forcedAge) {
    if (!P.anim || !P.anim.on || !cur) return; const age = forcedAge != null ? forcedAge : (performance.now() - t0) / 1000, Wp = Math.min(W, H * .5625), ox = (W - Wp) / 2;   // في العرض الأفقي يُركَّب المحتوى في إطار عمودي وسط الخلفية
    if (covering()) {
      const sh = shotAt(age), gy = H * World.GY, z = (1 + .05 * Math.min(1, age / 6)) * (cur.cam === 'out' ? 1.05 - .05 * Math.min(1, age / 6) : 1) * (1 + .1 * (1 - sh.pop));
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); ctx.translate(W / 2, H * .6); ctx.scale(z, z); ctx.translate(-W / 2, -H * .6);
      if (cur.body === 'image') { drawPhoto(ctx, W, H, age); drawFx(ctx, W, H, age); ctx.restore(); World.vignette(ctx, W, H); World.addGrain(ctx, W, H, age); if (cur.info) { ctx.save(); ctx.translate(ox, 0); World.info(ctx, Wp, H, cur.info, age, Wp / 2, H * .3, .5); ctx.restore(); } if (age < .14) { ctx.fillStyle = `rgba(255,255,255,${.55 * (1 - age / .14)})`; ctx.fillRect(0, 0, W, H); } }
      else if (cur.body === 'world') { if (curPlan) { Stage.draw(ctx, W, H, Wp, ox, age, cur, Sim.at(curPlan, age), sh.name); drawFx(ctx, W, H, age); } ctx.restore(); ctx.save(); ctx.translate(ox, 0); if (cur.info) World.info(ctx, Wp, H, cur.info, age, Wp / 2, H * .3, .5); ctx.restore(); World.vignette(ctx, W, H); World.addGrain(ctx, W, H, age); if (age < .14) { ctx.fillStyle = `rgba(255,255,255,${.55 * (1 - age / .14)})`; ctx.fillRect(0, 0, W, H); } }
      else {
      World.bg(ctx, W, H, cur.env, age, (cur.cam === 'out' ? -1 : 1) * age * 14);
      drawFx(ctx, W, H, age); ctx.translate(ox, 0);
      if (cur.body === 'card') drawCard(ctx, Wp, H, age);
      else { drawProps(ctx, Wp, H, age, gy, false); if (cur.body === 'actors') drawActors(ctx, Wp, H, age, gy, cur.info && sh.name === 'close' ? 'mid' : sh.name); if (!cur.info) drawProps(ctx, Wp, H, age, gy, true); if (cur.info && cur.body === 'actors') World.info(ctx, Wp, H, cur.info, age, ((cur.actors && cur.actors[0] && cur.actors[0].x) || .5) < .5 ? Wp * .68 : Wp * .32, H * .3, .5); }
      ctx.restore(); World.vignette(ctx, W, H);
      if (age < .14) { ctx.fillStyle = `rgba(255,255,255,${.55 * (1 - age / .14)})`; ctx.fillRect(0, 0, W, H); }   // وميض القطع
      }
    }
    ctx.save(); ctx.translate(ox, 0); drawBadge(ctx, Wp, H); if (cur.hook) drawHook(ctx, Wp, H, age); else drawBanner(ctx, Wp, H, age); if (cur.end) drawEnd(ctx, Wp, H, age); ctx.restore();
  }
  function loop() { raf = 0; if (!cv) return; const a = A(), ctx = cv.getContext('2d'); if (cv.width !== a.w) { cv.width = a.w; cv.height = a.h; } ctx.clearRect(0, 0, a.w, a.h); try { draw(ctx, a.w, a.h); } catch (e) { /* لقطة فاشلة */ } raf = requestAnimationFrame(loop); }
  function start() { if (!raf && cv) raf = requestAnimationFrame(loop); }
  function mount() { cv = document.getElementById('lyAnim'); start(); }

  /* ---------- الخطة المحلية: بنية الهوك ← التصعيد ← الذروة ← الخاتمة مع تنويع اللقطات ---------- */
  function localPlan(texts) {
    const bi = (P.script && P.script.bible) || {}, pn = (bi.protagonist && bi.protagonist.name) || '';
    const actors = [{ id: 'a1', name: pn || 'البطل', jacket: '#b54a3a', pants: '#2b3a4a', hat: '#222831', skin: '#f2d6b8' }, { id: 'a2', name: 'شخصية أخرى', jacket: '#3a6aa5', pants: '#3a3f2b', hat: 'none', skin: '#e8c5a0' }];
    const ENVS = [[/ثلج|جليد|صقيع|تجمد|برد/, 'snow', 'snow'], [/ليل|ظلام|عتمة|نجوم/, 'dark', 'stars'], [/بحر|سفين|موج|قارب/, 'sea', 'none'], [/صحراء|رمل|حر/, 'desert', 'none'], [/مدينة|شارع|مبنى|سيارة/, 'city', 'none'], [/غرفة|بيت|منزل|ملجأ|مخبأ|داخل/, 'interior', 'none'], [/عاصف|مطر|رعد/, 'dark', 'rain'], [/نار|حريق/, 'dark', 'embers']];
    const NUM = /[0-9٠-٩]+(?:[:.,][0-9٠-٩]+)*\s*(?:[^\s\d،.؟!]{1,12})?/;
    let lastEnv = 'dark', lastFx = 'none', side = 0, lastKey = '', lastShot = '';
    const n = texts.length, hookIdx = (() => { for (let i = 0; i < Math.min(3, n); i++) { const e = (segs()[i] && segs()[i].emotion) || ''; if (NUM.test(texts[i]) || /scream|shock|scared/.test(e)) return i; } return 0; })();
    const short = (t, k) => String(t).replace(/[«»"“”.,؟!?،:؛]/g, ' ').trim().split(/\s+/).slice(0, k).join(' ');
    const pctx = Plan.newCtx(); let planTod = .3;
    const scenes = texts.map((raw, i) => {
      const t = norm(raw), emo = (segs()[i] && segs()[i].emotion) || 'neutral', m = t.match(NUM), numTxt = m ? m[0].trim() : '';
      const env = ENVS.find(e => e[0].test(t)); if (env) { lastEnv = env[1]; lastFx = env[2]; }
      const icons = KEYS.filter(k => k[1].test(t)).map(k => k[0]).filter(k => k !== lastKey).slice(0, 2);
      const act = (VERB.find(v => v[0].test(t)) || [])[1] || ACT_BY_EMO[emo] || ((/“|"|«|قال|سأل/.test(raw)) ? 'talk' : 'idle');
      const hasPerson = /هو |هي |قال|قالت|نظر|ركض|صرخ|حاول|وصل|رنا|طارق|أنا |نحن|ابتسم|فتح|سمع|رأى|شعر|يعلم|تعرف|كان |مشى|جلس|وقف|اختبأ/.test(t) || !!(pn && t.includes(norm(pn)));
      const two = /و?قال له|قالت له|معاً|كلاهما|هما|بينهما|يتحدث|حوار|“|"/.test(raw) && i % 2 === 0;
      const neg = /تحت الصفر|سالب|ناقص/.test(t), info = numTxt ? { kind: Anim_guess(t), value: (neg && !/^-/.test(numTxt) ? '-' : '') + numTxt, label: numTxt, data: [], items: [] } : null;
      let body = 'actors'; if (info && !hasPerson) body = 'card'; else if (info && i % 3 === 1) body = 'card'; else if (!hasPerson && icons.length && i % 3 === 0) body = 'none';
      let shot = /scream|shock/.test(emo) ? 'close' : /sad/.test(emo) ? 'wide' : /angry|scared/.test(emo) ? 'low' : (['wide', 'mid', 'close', 'mid'][i % 4]); if (shot === lastShot && i % 2) shot = shot === 'mid' ? 'wide' : 'mid'; if (i === hookIdx) shot = 'close'; lastShot = shot;
      const wl = Plan.local(raw, emo, pctx); if (i === 0 && wl.beats[0] && wl.beats[0].do === 'time') planTod = wl.beats.shift().to; const real = wl.objs.length || wl.beats.some(b => !['idle', 'talk', 'look', 'think', 'wait'].includes(b.do)); body = info && !real && !hasPerson ? 'card' : 'world';
      const x1 = [.5, .34, .66][side++ % 3], actorsList = body === 'actors' ? (two ? [{ id: 'a1', x: .3, act }, { id: 'a2', x: .72, act: 'talk' }] : [{ id: 'a1', x: x1, act }]) : [];
      const propX = x1 < .5 ? .74 : x1 > .5 ? .26 : .5, props = icons.map((k, q) => ({ k, x: body === 'none' ? .5 : (q ? .5 : propX), y: body === 'none' ? .4 : (q ? .22 : .34), s: body === 'none' ? 1.5 : 1 })); lastKey = icons[0] || lastKey;
      const big = i === hookIdx ? short(info ? numTxt + ' ' + raw.replace(numTxt, '') : raw, 4) : (numTxt ? numTxt.slice(0, 24) : (/^(scream|shock)$/.test(emo) ? short(raw, 2) : ''));
      return { body, objs: wl.objs, beats: wl.beats, big, hook: i === hookIdx, end: i === n - 1 && n > 2, shot, env: body === 'world' ? wl.env : lastEnv, fx: lastFx, props, card: '', cardText: info ? '' : '', info, cam: i % 2 ? 'out' : 'in', actors: actorsList };
    });
    return { actors, scenes, tod: planTod };
  }
  function Anim_guess(t) { return World.guessKind(t); }
  function applyPlan(plan, only) {
    const an = ensure(); const keep = an.actors.filter(a => a.custom); if (typeof plan.tod === 'number' && (!only || only.has(0))) an.tod = plan.tod;
    an.actors = keep.concat((plan.actors || []).filter(a => !keep.some(k => k.id === a.id)).map(a => ({ id: a.id, name: a.name, jacket: a.jacket, pants: a.pants, hat: a.hat, skin: a.skin, svg: actorSVG(a) })));
    segs().forEach((s, i) => { if (only && !only.has(i)) return; const sc = (plan.scenes || [])[i]; if (!sc) return;
      const inf = sc.info && sc.info.kind ? { kind: String(sc.info.kind), value: String(sc.info.value == null ? '' : sc.info.value), label: String(sc.info.label || ''), data: Array.isArray(sc.info.data) ? sc.info.data : [], items: Array.isArray(sc.info.items) ? sc.info.items : [] } : null;
      s.sc = { img: s.sc && s.sc.img && sc.body !== 'world' ? s.sc.img : (s.sc && s.sc.img && !only ? '' : (s.sc && s.sc.img) || ''), imgPrompt: (s.sc && s.sc.imgPrompt) || '', objs: Array.isArray(sc.objs) ? sc.objs : [], beats: Array.isArray(sc.beats) ? sc.beats : [], body: sc.body || 'actors', big: sc.big || '', hook: !!sc.hook, end: !!sc.end, shot: sc.shot || 'mid', info: inf, env: sc.env || 'dark', fx: sc.fx || 'none', props: sc.props || [], cam: sc.cam || (i % 2 ? 'out' : 'in'), card: s.sc && s.sc.card && !sc.card ? s.sc.card : '', cardDesc: sc.card || '', cardText: sc.cardText || '', actors: (sc.actors || []).filter(x => an.actors.some(a => a.id === x.id)) }; });
  }
  // مشاهد ناقصة (مقاطع جديدة أو قصة مُدخلة للتو): خطة محلية فورية حتى لا يظهر الراوي أبداً في نوع الأنيميشن
  function ensureScenes() {
    if (!P.anim || !P.anim.on) return false; const list = segs(), miss = new Set(); list.forEach((s, i) => { if (!s.sc || !s.sc.body || s.sc.body === 'narrator') miss.add(i); }); if (!miss.size) return false;
    const plan = localPlan(list.map(x => x.text)), an = ensure(); if (!an.actors.length) an.actors = plan.actors.map(a => ({ id: a.id, name: a.name, jacket: a.jacket, pants: a.pants, hat: a.hat, skin: a.skin, svg: actorSVG(a) }));
    applyPlan(plan, miss); return true;
  }
  return { ensureScenes, SHOTS: { wide: 'عام (بعيد)', mid: 'متوسط', close: 'قريب', low: 'زاوية منخفضة' }, iconSVG, ICONS, ICON_LABEL, ENV_LABEL, ACT_LABEL, ensure, actorSVG, cleanSVG, img, preload, set, covering, draw, mount, start, localPlan, applyPlan, get current() { return cur; } };
})();
