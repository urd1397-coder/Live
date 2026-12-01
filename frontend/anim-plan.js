'use strict';
/* anim-plan.js — مخطط محلي عام: يحوّل أي نص عربي إلى عناصر عالم + أفعال (beats) بلا اعتماد على قصة معيّنة.
   يمسح الكلمات بالترتيب، يربط كل فعل بأقرب اسم (سيارة، بيت، قبو، حفرة، قارب…) وينشئ العناصر عند أول ذكر لها. */
const Plan = (() => {
  const norm = t => String(t).replace(/[ً-ْـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const NOUNS = [['car', /^(ال)?(سيار|شاحن|عرب)/], ['cellar', /^(ال)?(قبو|مخزن|مخازن|سرداب|ملجا)/], ['house', /^(ال)?(بيت|منزل|كوخ|دار|مبني|مبنى|فيلا)/], ['hole', /^(ال)?(حفر[ةه]|قبر|خندق)/], ['boat', /^(ال)?(قارب|سفين|زورق|مركب|باخر)/], ['tent', /^(ال)?(خيم)/], ['tree', /^(ال)?(شجر|غاب)/], ['campfire', /^(ال)?(نار\b|موقد|حطب|مدفا)/], ['crate', /^(ال)?(صندوق|حقيب|طرد|علب)/], ['barrel', /^(ال)?(برميل)/], ['bed', /^(ال)?(سرير|فراش)/], ['table', /^(ال)?(طاول|مكتب)/], ['rock', /^(ال)?(صخر|حجر)/]];
  const VERBS = [['ascend', /^(صعد|يصعد|صعدت|طلع|يطلع)$/], ['descend', /^(هبط|يهبط|انحدر|ينحدر)$/], ['drive', /^(قاد|يقود|قادت|انطلق|انطلقت|ينطلق|اندفع|اندفعت|تحرك|تحركت|يتحرك)$/], ['enter', /^(ركب|يركب|ركبت|استقل|يستقل|دخل|يدخل|دخلت|ولج|اقتحم)$/], ['exit', /^(نزل|ينزل|نزلت|خرج|يخرج|خرجت|ترجل|غادر|يغادر)$/], ['dig', /^(حفر|يحفر|حفرت|حفروا|ينبش|نبش|يحفرون)$/], ['knock', /^(طرق|يطرق|طرقت)$/], ['open', /^(فتح|يفتح|فتحت)$/], ['close', /^(اغلق|يغلق|اغلقت|اقفل|يقفل)$/], ['run', /^(ركض|يركض|ركضت|هرب|يهرب|هربت|جري|يجري|جريت|فر|اسرع|يسرع)$/], ['swim', /^(سبح|يسبح|سبحت)$/], ['sail', /^(ابحر|يبحر|ابحروا|ابحرت)$/], ['sit', /^(جلس|يجلس|جلست|ينتظر|انتظر|انتظرت)$/], ['sleep', /^(نام|ينام|نامت|استلقي|يستلقي|غفا)$/], ['carry', /^(حمل|يحمل|حملت|نقل|ينقل|سحب|يسحب)$/], ['fall', /^(سقط|يسقط|سقطت|انهار|ينهار|وقع|وقعت|تعثر|انزلق)$/], ['walk', /^(مشي|يمشي|مشت|سار|يسير|ساروا|اقترب|يقترب|اقتربت|توجه|يتوجه|ذهب|يذهب|ذهبت|عبر|يعبر|تقدم|وصل|يصل|وصلت)$/], ['point', /^(اشار|يشير|اشارت)$/], ['wave', /^(لوح|يلوح)$/], ['think', /^(فكر|يفكر|تذكر|يتذكر|تساءل|يتساءل)$/], ['shake', /^(ارتجف|يرتجف|خاف|يخاف|صرخ|يصرخ|غضب|يغضب|ارتعد)$/], ['cold', /^(تجمد|يتجمد|ارتعش|يرتعش)$/], ['handsup', /^(استسلم|يستسلم|انتصر|ينتصر|رفع)$/], ['crouch', /^(اختبا|يختبي|اختبي|انحني|زحف|يزحف|تسلل|يتسلل)$/], ['cheer', /^(فرح|يفرح|ضحك|يضحك|ابتهج)$/], ['look', /^(نظر|ينظر|نظرت|راقب|يراقب|شاهد|يشاهد|راي|رای|سمع|يسمع)$/], ['talk', /^(قال|يقول|قالت|همس|يهمس|صاح|يصيح|سال|يسال|اجاب|تحدث|يتحدث|نادي|ينادي)$/]];
  const TIMES = [[/غروب|غربت|تغرب|الغروب/, .5], [/حل الليل|الليل|منتصف الليل|الظلام|ظلام|عتمه|القمر/, .75], [/شروق|الفجر|فجر|الصباح|صباح/, 0], [/الظهر|ظهر|النهار|منتصف النهار/, .25]];
  const ENVS = [[/سجن|زنزان|سجين|حارس/, 'prison'], [/ثلج|جليد|صقيع|متجمد/, 'snow'], [/بحر|شاطي|محيط|موج|قارب|سفين/, 'sea'], [/صحراء|رمال|كثبان/, 'desert'], [/غاب[ةه]|اشجار|شجر/, 'forest'], [/مدينه|شارع|طريق سريع|مبني/, 'city']];
  const EMO = { angry: 'shake', scared: 'cold', scream: 'handsup', laugh: 'cheer', excited: 'cheer', shock: 'handsup', sad: 'crouch', think: 'think' };
  /* ctx: حالة المخطّط المتسلسلة بين المقاطع { objs:{type:id}, inside:'', lastEnv, tod, n } */
  function newCtx() { return { objs: {}, inside: '', lastEnv: 'forest', hole: false, cnt: 0, tod: null, under: false }; }
  function local(text, emotion, c) {
    const t = norm(text), toks = t.replace(/[«»"“”.,؟!?،:؛()\-]/g, ' ').split(/\s+/).filter(Boolean), objs = [], beats = []; let created = 0;
    const need = (type, where) => { if (c.objs[type]) return c.objs[type]; const id = type + (++c.cnt); c.objs[type] = id; objs.push({ id, t: type, ahead: where != null ? where : 520 + created * 520 }); created++; return id; };
    // الأسماء بالترتيب
    const nounAt = toks.map(w => { const a = w.length > 3 ? w.replace(/^[وف]/, '') : w, f = NOUNS.find(n => n[1].test(w) || n[1].test(a)); return f ? f[0] : ''; });
    let env = c.lastEnv; const e = ENVS.find(x => x[0].test(t)); if (e) env = e[1]; if (env !== c.lastEnv) { const keep = {}; Object.keys(c.objs).forEach(k => { if (c.objs[k] === c.inside) keep[k] = c.objs[k]; }); c.objs = keep; c.under = false; } c.lastEnv = env;
    nounAt.forEach(n => { if (n && !c.objs[n] && !['hole', 'tree'].includes(n)) need(n); });
    let todTo = null; const tm = TIMES.find(x => x[0].test(t)); if (tm) todTo = tm[1];
    const near = (i, pref) => { for (let d = 1; d <= 5; d++) { if (nounAt[i + d]) return nounAt[i + d]; } for (let d = 1; d <= 3; d++) { if (nounAt[i - d]) return nounAt[i - d]; } return pref || ''; };
    const underAtStart = c.under, used = new Set();
    const forms = w => { const a = w.length > 3 ? w.replace(/^[وف]/, '') : w; return [w, a, a.replace(/(ها|هم|ه|وا|ون|ت|ن|نا)$/, '')]; };
    toks.forEach((w, i) => { const fm = forms(w), v = VERBS.find(x => fm.some(f => x[1].test(f))); if (!v) return; let act = v[0]; let n = near(i); const prev = toks[i - 1] || '';
      if (act === 'exit' && n === 'cellar') act = 'descend';
      if (act === 'exit' && !c.inside && c.under) act = 'ascend';
      if (act === 'exit' && (c.inside || n)) { const tgt = c.inside || c.objs[n]; if (!tgt) return; beats.push({ do: 'exit', who: 'a1', obj: c.inside ? c.inside : c.objs[n] }); if (c.inside) c.inside = ''; return; }
      if (act === 'enter') { if (n === 'boat') act = 'board'; if (!n) return; const id = need(n); if (n === 'cellar') { beats.push({ do: 'enter', who: 'a1', obj: id, shot: 'insert' }); c.under = true; } else { beats.push({ do: act, who: 'a1', obj: id }); if (['car', 'boat'].includes(n)) c.inside = id; } return; }
      if (act === 'descend') { const id = need('cellar'); beats.push({ do: 'descend', who: 'a1', obj: id }); c.under = true; return; }
      if (act === 'ascend') { if (c.under) { beats.push({ do: 'ascend', who: 'a1', obj: c.objs.cellar }); c.under = false; } else if (n) { const id = need(n); beats.push({ do: 'walk', who: 'a1', obj: id }); } return; }
      if (act === 'drive') { const car = c.objs.car || need('car', 160); if (!c.inside) { beats.push({ do: 'enter', who: 'a1', obj: car }); c.inside = car; } const dest = ['house', 'cellar', 'tent', 'boat'].includes(n) ? c.objs[n] : ''; beats.push(dest ? { do: 'drive', who: 'a1', obj: car, obj2: dest } : { do: 'drive', who: 'a1', obj: car, by: 1800 }); return; }
      if (act === 'dig') { const h = need('hole', 420); beats.push({ do: 'dig', who: 'a1', obj: h, shot: 'insert' }); return; }
      if (act === 'open' || act === 'close' || act === 'knock') { const id = c.objs.house || c.objs.cellar || need('house'); beats.push({ do: act, who: 'a1', obj: id, shot: 'insert' }); return; }
      if (act === 'sail') { const b = c.objs.boat || need('boat', 320); if (!c.inside) { beats.push({ do: 'board', who: 'a1', obj: b }); c.inside = b; } beats.push({ do: 'sail', who: 'a1', obj: b, by: 1600 }); return; }
      if (act === 'swim') { beats.push({ do: 'swim', who: 'a1', by: 900 }); return; }
      if (act === 'carry') { const cr = c.objs.crate || need('crate', 360); const dest = c.objs.house || ''; beats.push({ do: 'carry', who: 'a1', obj: cr, by: 700 }); return; }
      if (act === 'sleep') { const bd = c.objs.bed; beats.push(bd ? { do: 'sleep', who: 'a1', obj: bd } : { do: 'sleep', who: 'a1' }); return; }
      if (act === 'walk' || act === 'run') { const tgt = n && !['hole', 'tree'].includes(n) ? c.objs[n] || need(n) : ''; if (c.inside) return; beats.push(tgt ? { do: act, who: 'a1', obj: tgt, off: -(act === 'run' ? 60 : 50) } : { do: act, who: 'a1', by: act === 'run' ? 1100 : 650 }); return; }
      if (act === 'look' && n) { beats.push({ do: 'look', who: 'a1', obj: c.objs[n] || need(n), dur: 1.4 }); return; }
      beats.push({ do: act, who: 'a1', dur: act === 'fall' ? 1.6 : 1.8 }); });
    if (underAtStart && !beats.some(b => b.do === 'ascend') && beats.some(b => !['talk', 'look', 'think', 'time', 'idle', 'wait', 'descend'].includes(b.do))) { beats.unshift({ do: 'ascend', who: 'a1', obj: c.objs.cellar }); c.under = false; }
    if (todTo != null) beats.unshift({ do: 'time', to: todTo, dur: 2.2 });
    if (!beats.length) beats.push({ do: EMO[emotion] || (/“|"|قال|سال/.test(text) ? 'talk' : 'idle'), who: 'a1', dur: 2.6 });
    // تنويع اللقطات
    return { objs, beats: beats.slice(0, 8), env, tod: todTo };
  }
  return { local, newCtx };
})();
