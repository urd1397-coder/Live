'use strict';
/* voice.js — محرك الصوت (صوت المتصفح المحسّن + تسجيلات المستخدم)
   لا يوجد أي مزوّد صوت خارجي. التحسينات:
   - اختيار أفضل صوت عربي تلقائياً (الأصوات الشبكية/Natural/Google أولاً)
   - تقطيع الجملة إلى عبارات بوقفات حسب علامات الترقيم ونبرة نهاية مناسبة للسؤال والتعجب
   - تغيّر طفيف عشوائي في السرعة والطبقة لكل عبارة (يكسر الرتابة الآلية)، وتلوين حسب الانفعال
   - تسجيل المستخدم لأي مقطع يمر عبر WebAudio (لمزامنة الفم وللتصدير) */
const Voice = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const DELTA = {  // [سرعة, طبقة] نسب صغيرة
    excited: [.1, .1], sad: [-.14, -.08], angry: [.09, -.04], scared: [.12, .12], shock: [.05, .09], think: [-.07, -.01], serious: [-.05, -.06],
    laugh: [.06, .07], scream: [.12, .16], sassy: [-.03, .03], mocking: [.02, .05], neutral: [0, 0]
  };
  const AR = { SA: 'السعودية', EG: 'مصر', AE: 'الإمارات', KW: 'الكويت', QA: 'قطر', BH: 'البحرين', OM: 'عُمان', YE: 'اليمن', SY: 'سوريا', LB: 'لبنان', JO: 'الأردن', IQ: 'العراق', LY: 'ليبيا', TN: 'تونس', DZ: 'الجزائر', MA: 'المغرب', SD: 'السودان', PS: 'فلسطين', XA: 'عامة' };
  const SAMPLES = { ar: 'أهلاً بكم، هذا صوتي في الاستوديو. جرّبوا السرعة التي تناسب القصة.', en: 'Hello everyone, this is my voice in the studio. Let us tell a story.', fr: 'Bonjour à tous, voici ma voix dans le studio.', es: 'Hola a todos, esta es mi voz en el estudio.', de: 'Hallo zusammen, das ist meine Stimme im Studio.', tr: 'Herkese merhaba, bu stüdyodaki sesim.' };
  let actx = null, analyser = null, runId = 0, cur = null, lastWarn = '', last = { engine: '', error: '' }, recDest = null;
  const api = { onWarn: null };
  const isAr = v => /^ar([-_]|$)/i.test(v.lang);

  function ctx() { if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; actx = new C(); analyser = actx.createAnalyser(); analyser.fftSize = 512; analyser.connect(actx.destination); } return actx; }
  function unlock() { const c = ctx(); if (c && c.state === 'suspended') c.resume(); }
  function warn(msg) { last.error = msg; if (msg !== lastWarn) { lastWarn = msg; api.onWarn && api.onWarn(msg); } }
  async function init() {
    if ('speechSynthesis' in window && !speechSynthesis.getVoices().length) await new Promise(r => { const t = setTimeout(r, 1500); speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); r(); }, { once: true }); });
    return {};
  }

  /* ---------- قائمة الأصوات وترتيبها ---------- */
  const quality = v => (/natural|neural|online|enhanced|premium|wavenet|studio|عصبي/i.test(v.name) ? 3 : /google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1) - (/compact/i.test(v.name) ? 1 : 0);
  function listVoices() {
    if (!('speechSynthesis' in window)) return [];
    const all = speechSynthesis.getVoices().slice().sort((a, b) => (isAr(b) - isAr(a)) || (quality(b) - quality(a)) || a.name.localeCompare(b.name));
    return all.map(v => {
      const region = (v.lang.split(/[-_]/)[1] || '').toUpperCase();
      return { key: 'b:' + v.name, label: v.name + (quality(v) >= 3 ? ' ' : ''), group: isAr(v) ? 'العربية · ' + (AR[region] || v.lang) : 'لغات أخرى', kind: 'browser', lang: v.lang, q: quality(v) };
    });
  }
  const best = () => { const l = listVoices(); return l.length ? l[0].key : ''; };
  const sampleFor = key => { const v = listVoices().find(x => x.key === key); return v ? SAMPLES[v.lang.slice(0, 2).toLowerCase()] : null; };

  /* ---------- النطق ---------- */
  /* تنظيف النص قبل النطق: لا يُقرأ أي توجيه أو وسم أو عنوان (hook, [يصرخ], (مشهد 1), **markdown**...) */
  const LABEL = /^\s*(?:[#>*\-•\d.)\s]*)(?:hook|intro|outro|scene|shot|cta|narrator|narration|voice\s*-?over|vo|title|الخطاف|الهوك|مشهد|المشهد|لقطة|المقطع|مقطع|الراوي|راوي|الافتتاحية|المقدمة|مقدمة|الخاتمة|ختام|العنوان|تعليق صوتي)\s*\d*\s*(?:\([^)]*\)\s*)?[:：\-–—]\s*/i;
  function speakable(t) {
    t = String(t || '').replace(/https?:\/\/\S+/g, ' ').replace(/\[[^\]]*\]|\{[^}]*\}|<[^>]*>|【[^】]*】|\*[^*\n]{1,60}\*/g, ' ')
      .replace(/\(([^)]*)\)/g, (m, x) => (/[A-Za-z]/.test(x) || /^\s*[يت]\S*(\s+\S+)?\s*$/.test(x)) ? ' ' : m);
    t = t.split(/\n/).map(l => { let p; do { p = l; l = l.replace(LABEL, ''); } while (l !== p); return l; }).join(' ');
    return t.replace(/[*_#`~|^<>]+/g, ' ').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  function phrases(text) {
    const raw = text.split(/(?<=[.!؟?…،,؛;:])\s+/).map(x => x.trim()).filter(Boolean), out = [];
    raw.forEach(p => { if (out.length && out[out.length - 1].length < 9 && !/[.!؟?…]$/.test(out[out.length - 1])) out[out.length - 1] += ' ' + p; else out.push(p); });
    return out.length ? out : [text];
  }
  function speakBrowser(text, o, id) {
    text = speakable(text) || ' ';
    return new Promise(resolve => {
      const t0 = Date.now(), minDur = text.length * 48; let finished = false, ticker, lastBoundary = 0, pulse = 0;
      const finish = () => { if (finished) return; finished = true; clearInterval(ticker); cur = null; o.onLevel && o.onLevel(0); resolve({ dur: (Date.now() - t0) / 1000 }); };
      ticker = setInterval(() => {   // مزامنة الفم: نبضة عند كل كلمة إن وفّرها المحرك، وإلا تذبذب إيقاعي يشبه المقاطع
        const now = Date.now(), fresh = now - lastBoundary < 450; pulse *= .72;
        const synthetic = Math.abs(Math.sin(now / 1000 * 11)) * (.45 + .5 * Math.abs(Math.sin(now / 1000 * 2.3)));
        o.onLevel && o.onLevel(clamp(fresh ? Math.max(pulse, synthetic * .5) : synthetic, 0, 1));
      }, 40);
      cur = { stop: () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); finish(); } };
      if (!('speechSynthesis' in window)) { setTimeout(finish, text.length * 68); warn('هذا المتصفح لا يدعم النطق.'); return; }
      const voices = speechSynthesis.getVoices(), name = (o.voice || '').replace(/^b:/, '');
      const hasAr = /[\u0600-\u06FF]/.test(text), arBest = voices.filter(isAr).sort((a, b) => quality(b) - quality(a))[0];
      let v = voices.find(x => x.name === name) || arBest;
      if (hasAr && v && !isAr(v)) v = arBest || null;   // نص عربي بصوت غير عربي يقرأ الكلمات الإنجليزية فقط: نتجنبه
      if (!v) warn('لا يوجد صوت عربي على جهازك، لذلك لن يُقرأ إلا الكلمات الإنجليزية. على أندرويد: الإعدادات ← تحويل النص إلى كلام (Google) ← تثبيت بيانات الصوت ← العربية.');
      const d = DELTA[o.emotion] || DELTA.neutral, k = .4 + .6 * clamp(o.intensity == null ? .6 : o.intensity, 0, 1), base = (o.rate || 1) * (1 + d[0] * k), basePitch = (o.pitch || 1) * (1 + d[1] * k);
      const list = phrases(text);
      const say = (ph, i) => new Promise(res => {
        const u = new SpeechSynthesisUtterance(ph), lastPh = i === list.length - 1;
        u.lang = v ? v.lang : 'ar-SA'; if (v) u.voice = v;
        u.rate = clamp(base * (1 + rnd(-.03, .03)) * (lastPh ? .96 : 1), .6, 1.6);
        u.volume = /^(scream|angry|excited)$/.test(o.emotion) ? 1 : /^(sad|think|scared)$/.test(o.emotion) ? .85 : .95; u.pitch = clamp(basePitch * (1 + rnd(-.025, .025)) + (/[؟?]$/.test(ph) ? .07 : /!$/.test(ph) ? .04 : 0), .7, 1.55);
        let done = false; const end = () => { if (!done) { done = true; clearTimeout(g); res(); } }; const g = setTimeout(end, ph.length * 180 + 3000);
        u.onboundary = () => { lastBoundary = Date.now(); pulse = 1; }; u.onend = end; u.onerror = end; speechSynthesis.speak(u);
      });
      (async () => {
        for (let i = 0; i < list.length; i++) {
          if (id !== runId) break; await say(list[i], i); if (id !== runId) break;
          if (i < list.length - 1) await new Promise(r => setTimeout(r, /[.!؟?…]$/.test(list[i]) ? 280 : 130));
        }
        const el = Date.now() - t0; if (id !== runId || el >= minDur) finish(); else setTimeout(finish, minDur - el);
      })();
    });
  }

  /* ---------- تسجيل المستخدم ---------- */
  function playBuf(buf, o, id) {
    if (id !== runId) return { dur: 0 };
    last.engine = 'clip'; last.error = ''; lastWarn = ''; const c = ctx(), src = c.createBufferSource(); src.buffer = buf; src.connect(analyser);
    const data = new Uint8Array(analyser.fftSize); let smooth = 0, raf = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data); let sum = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
      smooth += (clamp(Math.sqrt(sum / data.length) * 5.5, 0, 1) - smooth) * .5; o.onLevel && o.onLevel(smooth); raf = requestAnimationFrame(tick);
    };
    return new Promise(res => {
      const done = () => { cancelAnimationFrame(raf); cur = null; o.onLevel && o.onLevel(0); res({ dur: buf.duration }); };
      src.onended = done; cur = { stop: () => { try { src.onended = null; src.stop(); } catch (e) { /* stopped */ } done(); } };
      src.start(); tick();
    });
  }
  async function speak(text, o = {}) {
    cancel(false); const id = ++runId; text = (text || '').trim();
    if (o.clip) {
      try { ctx(); return await playBuf(await Clips.buffer(o.clip), o, id); } catch (e) { if (id !== runId) return { dur: 0 }; warn('تسجيل المقطع غير متاح (' + (e.message || e) + ')، استُخدم صوت المتصفح.'); }
    }
    if (!text) return { dur: 0 };
    last.engine = 'browser'; last.error = ''; lastWarn = '';
    return speakBrowser(text, o, id);
  }
  function cancel(bump = true) { if (bump) runId++; if (cur) cur.stop(); if ('speechSynthesis' in window) speechSynthesis.cancel(); }

  // يجهّز (يفك ترميز) تسجيلات المستخدم قبل العرض كي لا يحدث أي تأخير
  function prepare(items, onProgress, need) {
    const clips = items.filter(x => x.opts.clip), total = clips.length; if (!total) return Promise.resolve(0);
    let done = 0, failed = 0; return Promise.all(clips.map(async it => { try { await Clips.buffer(it.opts.clip); } catch (e) { failed++; } done++; onProgress && onProgress(done, total); })).then(() => failed);
  }
  function captureStream() { const c = ctx(); if (!c) return null; if (!recDest) { recDest = c.createMediaStreamDestination(); analyser.connect(recDest); } return recDest.stream; }
  function releaseCapture() { if (recDest) { try { analyser.disconnect(recDest); } catch (e) { /* ok */ } recDest = null; } }

  return Object.assign(api, { speakable, audioContext: ctx, init, unlock, listVoices, best, sampleFor, speak, prepare, cancel, captureStream, releaseCapture, get caps() { return {}; }, get serverOn() { return false; }, get last() { return last; } });
})();
