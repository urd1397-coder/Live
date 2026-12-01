'use strict';
/* animui.js — واجهة تبويب الأنيميشن: الشخصيات + مشهد المقطع المحدد + الخطة */
function syncAnimUI() { const an = Anim.ensure(); $('anOn').checked = !!an.on; $('anBadge').value = an.badge || ''; renderAnimActors(); renderAnimScene(); Anim.mount(); Anim.set(segs()[selSeg]); }
const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const svgUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
let anNeedsRedraw = 0;

async function apiPost(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.detail || ('خطأ ' + r.status)); return d; }

function renderAnimActors() {
  const an = Anim.ensure(), box = $('anActors'); box.replaceChildren();
  if (!an.actors.length) { box.innerHTML = '<p class="hint">لا توجد شخصيات بعد. اضغط «جهّز المشاهد» أو أضف شخصية.</p>'; return; }
  an.actors.forEach(a => {
    const d = document.createElement('div'); d.className = 'anrow';
    d.innerHTML = `<img alt="" src="${svgUrl(a.svg)}"><div class="cols"><input type="text" data-k="name" value="${esc2(a.name || a.id)}" aria-label="الاسم">` +
      (a.custom ? '<span class="hint">رسم مخصص</span>' : `<input type="color" data-k="jacket" value="${a.jacket || '#b54a3a'}" title="الجاكيت"><input type="color" data-k="pants" value="${a.pants || '#2b3a4a'}" title="البنطال"><input type="color" data-k="hat" value="${a.hat && a.hat !== 'none' ? a.hat : '#222831'}" title="القبعة"><label class="chk"><input type="checkbox" data-k="nohat" ${a.hat === 'none' || !a.hat ? 'checked' : ''}> بلا قبعة</label>`) +
      '</div><button type="button" data-del class="btnlink" aria-label="حذف"><svg class="ic"><use href="#i-trash"/></svg></button>';
    d.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; if (k === 'name') a.name = e.target.value; else if (k === 'nohat') a.hat = e.target.checked ? 'none' : (d.querySelector('[data-k=hat]').value); else { a[k] = e.target.value; if (k === 'hat') { a.hat = e.target.value; d.querySelector('[data-k=nohat]').checked = false; } }
      if (!a.custom && k !== 'name') { a.svg = Anim.actorSVG(a); d.querySelector('img').src = svgUrl(a.svg); } touch(true); });
    d.querySelector('[data-del]').onclick = () => { an.actors = an.actors.filter(x => x !== a); segs().forEach(s => { if (s.sc) s.sc.actors = (s.sc.actors || []).filter(x => x.id !== a.id); }); touch(true); renderAnimActors(); renderAnimScene(); };
    box.append(d);
  });
}
const newActorId = () => 'a' + Date.now().toString(36).slice(-4) + Math.floor(Math.random() * 90 + 10);
$('anAdd').onclick = () => { const an = Anim.ensure(), pal = [['#b54a3a', '#2b3a4a', '#222831'], ['#3a6aa5', '#3a3f2b', 'none'], ['#4f8a4f', '#37332e', '#8a5a2b'], ['#c9a227', '#2a2a35', 'none']][an.actors.length % 4]; const o = { id: newActorId(), name: 'شخصية ' + (an.actors.length + 1), jacket: pal[0], pants: pal[1], hat: pal[2], skin: '#f2d6b8' }; o.svg = Anim.actorSVG(o); an.actors.push(o); touch(true); renderAnimActors(); renderAnimScene(); };
$('anUpActor').onclick = () => $('anActorFile').click();
bind('anActorFile', async el => { const f = el.files[0]; el.value = ''; if (!f) return; try { const an = Anim.ensure(); an.actors.push({ id: newActorId(), name: f.name.replace(/\.svg$/i, '').slice(0, 24), svg: Anim.cleanSVG(await f.text()), custom: true }); touch(true); renderAnimActors(); renderAnimScene(); setStatus('أُضيفت الشخصية'); } catch (e) { setStatus('تعذّر الرفع: ' + e.message); } }, 'change');
$('anAiActor').onclick = async () => {
  const desc = prompt('صف الشخصية (مثلاً: رجل عجوز بمعطف بني وقبعة صوفية):'); if (!desc) return; const btn = $('anAiActor'); btn.disabled = true; setStatus('جارٍ رسم الشخصية…');
  try { const r = await apiPost('/api/anim/svg', { kind: 'actor', desc }); Anim.ensure().actors.push({ id: newActorId(), name: desc.slice(0, 20), svg: r.svg, custom: true }); touch(true); renderAnimActors(); renderAnimScene(); setStatus('تم رسم الشخصية'); }
  catch (e) { setStatus('تعذّر الرسم: ' + e.message + ' (يمكنك رفع SVG أو استخدام الشخصية الجاهزة)'); } finally { btn.disabled = false; }
};

function renderAnimScene() {
  const box = document.getElementById('anScene'); if (!box) return; const an = Anim.ensure(), s = segs()[selSeg]; box.replaceChildren();
  if (!s) { box.innerHTML = '<p class="hint">لا يوجد مقطع محدد.</p>'; return; }
  const sc = s.sc || (s.sc = { body: 'narrator', big: '', env: 'dark', card: '', cardDesc: '', cardText: '', actors: [] }), opt = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('');
  const FX = { none: 'بلا', snow: 'ثلج', rain: 'مطر', embers: 'جمر', stars: 'نجوم' }, CAM = { in: 'تقريب بطيء', out: 'ابتعاد بطيء' };
  const BODY = { narrator: 'الراوي (الشخصية الأساسية)', world: 'مشهد حركي (عالم + أفعال)', actors: 'مشهد ثابت بشخصيات', card: 'بطاقة ورقية', none: 'خلفية فقط', image: 'صورة مولّدة بالذكاء الاصطناعي' };
  box.innerHTML = `<label>نوع المشهد <select data-k="body">${opt(BODY, sc.body)}</select></label><label>العنوان الكبير (كلمة أو رقم) <input type="text" data-k="big" maxlength="40" value="${esc2(sc.big || '')}"></label>` +
    `<label>اللقطة <select data-k="shot">${opt(Anim.SHOTS, sc.shot || 'mid')}</select></label><label class="chk"><input type="checkbox" data-bk="hook" ${sc.hook ? 'checked' : ''}> هذا مقطع الهوك (عنوان أصفر في البداية)</label><label class="chk"><input type="checkbox" data-bk="end" ${sc.end ? 'checked' : ''}> مقطع ختامي («تابع الجزء التالي»)</label>` +
    `<div class="card"><b>إنفوغرافيك (رقم/زمن/حرارة…)</b><label>النوع <select data-ik="kind"><option value="">بلا</option>${Object.entries(World.KINDS).map(([k, l]) => `<option value="${k}" ${sc.info && sc.info.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>القيمة <input type="text" data-ik="value" maxlength="30" value="${esc2(sc.info ? sc.info.value : '')}"></label><label>نص تحت الرسم <input type="text" data-ik="label" maxlength="30" value="${esc2(sc.info ? sc.info.label : '')}"></label><label>أرقام (للأعمدة/المنحنى، مفصولة بفاصلة) <input type="text" data-ik="data" value="${esc2(sc.info ? (sc.info.data || []).join(',') : '')}"></label><label>بنود القائمة (مفصولة بفاصلة) <input type="text" data-ik="items" value="${esc2(sc.info ? (sc.info.items || []).join('،') : '')}"></label></div>` +
    `<label>الخلفية <select data-k="env">${opt(Anim.ENV_LABEL, sc.env || 'dark')}</select></label><label>تأثير الجو <select data-k="fx">${opt(FX, sc.fx || 'none')}</select></label><label>حركة الكاميرا <select data-k="cam">${opt(CAM, sc.cam || 'in')}</select></label>`;
  if (sc.body !== 'card') { const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<b>عناصر المشهد (أشياء الجملة)</b>' + (sc.props || []).map((p, i) => `<div class="arow" data-prop="${i}"><span>${esc2(Anim.ICON_LABEL[p.k] || p.k)}</span><input type="range" data-px min="8" max="92" value="${Math.round((p.x || .5) * 100)}" aria-label="المكان"><button type="button" data-pdel class="btnlink"><svg class="ic"><use href="#i-trash"/></svg></button></div>`).join('') + `<div class="steps"><select data-padd><option value="">+ أضف عنصراً…</option>${Object.keys(Anim.ICONS).map(k => `<option value="${k}">${esc2(Anim.ICON_LABEL[k] || k)}</option>`).join('')}</select></div>`; box.append(c); }
  if (sc.body === 'card') { const c = document.createElement('div'); c.className = 'card'; c.innerHTML = `<b>البطاقة</b><label>نص داخل البطاقة <input type="text" data-k="cardText" maxlength="40" value="${esc2(sc.cardText || '')}"></label><label>وصف الرسم <input type="text" data-k="cardDesc" maxlength="200" value="${esc2(sc.cardDesc || '')}" placeholder="مثلاً: سفينة حمراء على الماء"></label><div class="steps"><button type="button" data-ai class="primary"><svg class="ic"><use href="#i-spark"/></svg> ارسم بالذكاء الاصطناعي</button><button type="button" data-up><svg class="ic"><use href="#i-upload"/></svg> ارفع SVG</button><button type="button" data-clr>مسح الرسم</button></div>`; box.append(c); }
  if (sc.body === 'actors') {
    const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<b>الشخصيات في هذا المقطع</b>';
    if (!an.actors.length) c.innerHTML += '<p class="hint">أضف شخصيات من الأعلى أولاً.</p>';
    an.actors.forEach(a => { const cur = (sc.actors || []).find(x => x.id === a.id), r = document.createElement('div'); r.className = 'arow'; r.dataset.id = a.id; r.innerHTML = `<label class="chk"><input type="checkbox" data-in ${cur ? 'checked' : ''}> ${esc2(a.name || a.id)}</label><input type="range" data-x min="10" max="90" value="${Math.round((cur ? cur.x : .5) * 100)}" aria-label="المكان"><select data-act>${opt(Anim.ACT_LABEL, cur ? cur.act : 'idle')}</select>`; c.append(r); }); box.append(c);
  }
  if (sc.body === 'world') {
    const idx = segs().indexOf(s), st = Sim.before(Math.max(0, idx)); const ids = {}; Object.values(st.o).forEach(o => ids[o.id] = o.t); (sc.objs || []).forEach(o => ids[o.id] = o.t);
    const oOpt = v => `<option value="">—</option>` + Object.entries(ids).map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc2(Objs.LABEL[t] || t)} (${k})</option>`).join('');
    const wc = document.createElement('div'); wc.className = 'card'; wc.innerHTML = '<b>عناصر العالم</b>' + (sc.objs || []).map((o, i) => `<div class="arow" data-oi="${i}"><select data-of="t">${opt(Objs.LABEL, o.t)}</select><input type="number" data-of="ahead" value="${o.ahead != null ? o.ahead : 500}" step="100" title="المسافة أمام الشخصية"><button type="button" data-odel class="btnlink"><svg class="ic"><use href="#i-trash"/></svg></button></div>`).join('') + '<div class="steps"><button type="button" data-oadd>+ عنصر</button></div>' +
      '<b>الأفعال بالترتيب</b>' + (sc.beats || []).map((b, i) => `<div class="arow" data-bi="${i}"><select data-bf="do">${opt(Sim.ACTIONS, b.do)}</select><select data-bf="obj">${oOpt(b.obj || '')}</select><input type="number" data-bf="by" placeholder="مسافة" value="${b.by != null ? b.by : ''}" step="100"><select data-bf="shot"><option value="">لقطة تلقائية</option><option value="insert" ${b.shot === 'insert' ? 'selected' : ''}>تقريب على الفعل</option><option value="wide" ${b.shot === 'wide' ? 'selected' : ''}>عام</option><option value="close" ${b.shot === 'close' ? 'selected' : ''}>قريب</option></select><button type="button" data-bdel class="btnlink"><svg class="ic"><use href="#i-trash"/></svg></button></div>`).join('') + '<div class="steps"><button type="button" data-badd class="primary">+ فعل</button></div>';
    box.append(wc);
  }
  { const ic = document.createElement('div'); ic.className = 'card'; ic.innerHTML = `<b>صورة المشهد بالذكاء الاصطناعي</b><label>أسلوب الرسم (يُطبَّق على كل المشاهد) <input type="text" data-imgstyle maxlength="300" value="${esc2(Anim.ensure().imgStyle || '')}" placeholder="مثلاً: كرتون ثنائي الأبعاد مرسوم، إضاءة سينمائية، شخصية سوداء الرأس بنظارة دائرية"></label><label>وصف المشهد بالإنجليزية (اختياري، يُولَّد تلقائياً) <textarea data-imgprompt rows="2" maxlength="900">${esc2(sc.imgPrompt || '')}</textarea></label><div class="steps"><button type="button" data-imggen class="primary"><svg class="ic"><use href="#i-spark"/></svg> ${sc.img ? 'أعد توليد الصورة' : 'ولّد صورة هذا المقطع'}</button>${sc.img ? '<button type="button" data-imgclr>رجوع للرسم البرمجي</button>' : ''}</div>${sc.img ? '<img alt="" style="width:100%;max-height:220px;object-fit:contain;border-radius:10px" src="' + sc.img + '">' : ''}`; box.append(ic);
    ic.querySelector('[data-imgstyle]').oninput = e => { Anim.ensure().imgStyle = e.target.value; touch(true); };
    ic.querySelector('[data-imgprompt]').oninput = e => { sc.imgPrompt = e.target.value; touch(true); };
    ic.querySelector('[data-imggen]').onclick = async e => { e.target.disabled = true; setStatus('جارٍ توليد الصورة… (قد تأخذ حتى دقيقة)'); try { await genImage(s); renderAnimScene(); Anim.set(s); setStatus('تم توليد صورة المقطع'); } catch (er) { setStatus(er.message); } finally { e.target.disabled = false; } };
    const cb = ic.querySelector('[data-imgclr]'); if (cb) cb.onclick = () => { sc.img = ''; if (sc.body === 'image') sc.body = (sc.beats && sc.beats.length) ? 'world' : 'actors'; renderAnimScene(); touch(true); Anim.set(s); };
  }
  const redo = () => { touch(true); Anim.set(s); };
  box.oninput = box.onchange = e => {
    const bf = e.target.dataset.bf, row0 = e.target.closest('[data-bi]'); if (bf && row0) { const b = sc.beats[+row0.dataset.bi]; const v = e.target.value; if (bf === 'by') { if (v === '') delete b.by; else b.by = Number(v); } else if (v === '') delete b[bf]; else b[bf] = v; redo(); return; }
    const of = e.target.dataset.of, orow = e.target.closest('[data-oi]'); if (of && orow) { const o = sc.objs[+orow.dataset.oi]; o[of] = of === 'ahead' ? Number(e.target.value) : e.target.value; redo(); return; }
    const bk = e.target.dataset.bk; if (bk) { sc[bk] = e.target.checked; if (bk === 'hook' && sc.hook) segs().forEach(x => { if (x.sc && x !== s) x.sc.hook = false; }); redo(); return; }
    const ik = e.target.dataset.ik; if (ik) { if (ik === 'kind' && !e.target.value) { sc.info = null; } else { const inf = sc.info || (sc.info = { kind: 'counter', value: '', label: '', data: [], items: [] }); const v = e.target.value; if (ik === 'data') inf.data = v.split(/[,،\s]+/).map(Number).filter(n => !isNaN(n)); else if (ik === 'items') inf.items = v.split(/[,،]+/).map(x => x.trim()).filter(Boolean); else inf[ik] = v; } redo(); return; }
    const k = e.target.dataset.k; if (k) { sc[k] = e.target.value; if (k === 'body') { renderAnimScene(); } redo(); return; }
    if (e.target.matches('[data-padd]')) { if (e.target.value) { (sc.props = sc.props || []).push({ k: e.target.value, x: .5, y: .32, s: 1 }); renderAnimScene(); redo(); } return; }
    const prow = e.target.closest('[data-prop]'); if (prow && e.target.matches('[data-px]')) { sc.props[+prow.dataset.prop].x = e.target.value / 100; redo(); return; }
    const row = e.target.closest('.arow'); if (!row) return; const id = row.dataset.id; sc.actors = (sc.actors || []).filter(x => x.id !== id);
    if (row.querySelector('[data-in]').checked) sc.actors.push({ id, x: row.querySelector('[data-x]').value / 100, act: row.querySelector('[data-act]').value }); redo();
  };
  box.querySelectorAll('[data-bdel]').forEach(b => { b.onclick = () => { sc.beats.splice(+b.closest('[data-bi]').dataset.bi, 1); renderAnimScene(); redo(); }; });
  box.querySelectorAll('[data-odel]').forEach(b => { b.onclick = () => { sc.objs.splice(+b.closest('[data-oi]').dataset.oi, 1); renderAnimScene(); redo(); }; });
  const ba = box.querySelector('[data-badd]'); if (ba) ba.onclick = () => { (sc.beats = sc.beats || []).push({ do: 'walk', who: (Anim.ensure().actors[0] || {}).id || 'a1', by: 500 }); renderAnimScene(); redo(); };
  const oa = box.querySelector('[data-oadd]'); if (oa) oa.onclick = () => { const n = (sc.objs = sc.objs || []).length + Date.now() % 1000; sc.objs.push({ id: 'obj' + n, t: 'house', ahead: 500 }); renderAnimScene(); redo(); };
  box.querySelectorAll('[data-pdel]').forEach(b => { b.onclick = () => { sc.props.splice(+b.closest('[data-prop]').dataset.prop, 1); renderAnimScene(); redo(); }; });
  const ai = box.querySelector('[data-ai]'); if (ai) {
    ai.onclick = async () => { const d = (sc.cardDesc || sc.cardText || s.text).slice(0, 200); ai.disabled = true; setStatus('جارٍ رسم البطاقة…'); try { const r = await apiPost('/api/anim/svg', { kind: 'card', desc: d }); sc.card = r.svg; await Anim.preload(); redo(); setStatus('تم رسم البطاقة'); } catch (e) { setStatus('تعذّر الرسم: ' + e.message + ' (ارفع SVG أو اكتفِ بنص داخل البطاقة)'); } finally { ai.disabled = false; } };
    box.querySelector('[data-up]').onclick = () => $('anCardFile').click(); box.querySelector('[data-clr]').onclick = () => { sc.card = ''; redo(); };
  }
}
bind('anCardFile', async el => { const f = el.files[0]; el.value = ''; const s = segs()[selSeg]; if (!f || !s || !s.sc) return; try { s.sc.card = Anim.cleanSVG(await f.text()); await Anim.preload(); touch(true); Anim.set(s); setStatus('تم رفع رسم البطاقة'); } catch (e) { setStatus('تعذّر الرفع: ' + e.message); } }, 'change');

bind('anOn', el => { Anim.ensure().on = el.checked; touch(true); Anim.set(segs()[selSeg]); if (el.checked) Anim.preload(); }, 'change');
bind('anBadge', el => { Anim.ensure().badge = el.value; touch(true); });

async function genImage(seg) {
  const sc = seg.sc || (seg.sc = {}), bi = (P.script && P.script.bible) || {}, ctxt = [bi.logline, bi.setting].filter(Boolean).join(' | ').slice(0, 500);
  const r = await apiPost('/api/anim/image', { text: seg.text.slice(0, 500), style: Anim.ensure().imgStyle || '', context: ctxt, prompt: sc.imgPrompt || '' });
  sc.img = r.image; sc.imgPrompt = r.prompt || sc.imgPrompt || ''; sc.imgProvider = r.provider; sc.body = 'image'; await Anim.preload(); touch(true);
}
let genAll = false;
async function genAllImages(btn) {
  if (genAll) { genAll = false; return; } genAll = true; const L = segs(); let ok = 0, fail = 0; btn.textContent = 'إيقاف التوليد';
  for (let i = 0; i < L.length && genAll; i++) { if (L[i].sc && L[i].sc.img) continue; setStatus(`توليد صورة المقطع ${i + 1}/${L.length}…`); try { await genImage(L[i]); ok++; if (selSeg === i) { renderAnimScene(); Anim.set(L[i]); } } catch (e) { fail++; setStatus('المقطع ' + (i + 1) + ': ' + e.message); if (fail >= 2) break; } }
  genAll = false; btn.textContent = 'ولّد صور كل المشاهد'; setStatus(`انتهى: ${ok} صورة${fail ? '، وتعذّر ' + fail : ''}`); renderAnimScene();
}
(() => { const pb = document.getElementById('anPlan'); if (!pb || document.getElementById('anGenAll')) return; const b = document.createElement('button'); b.type = 'button'; b.id = 'anGenAll'; b.textContent = 'ولّد صور كل المشاهد'; b.className = pb.className.replace('primary', '').trim(); b.onclick = () => genAllImages(b); pb.after(b); })();
let planning = false;
async function planScenes(manual) {
  const list = segs(); if (!list.length || planning) return; planning = true; const btn = $('anPlan'); btn.disabled = true; const an = Anim.ensure(); an.on = true; $('anOn').checked = true; if (manual) setStatus('جارٍ تحليل المشاهد والشخصيات…');
  let plan, ai = true;
  try {   // دفعات من 25 مقطعاً مع تمرير الشخصيات السابقة لتبقى متسقة
    const bi = (P.script && P.script.bible) || {}, ctxt = [bi.logline, bi.setting, bi.protagonist && bi.protagonist.name].filter(Boolean).join(' | ').slice(0, 800); let actors = [], scenes = [], wobjs = [], tod = null;
    for (let k = 0; k < list.length; k += 25) { if (manual) setStatus(`جارٍ تحليل المشاهد ${Math.min(k + 25, list.length)}/${list.length}…`); const part = list.slice(k, k + 25), r = await apiPost('/api/anim/plan', { texts: part.map(x => x.text), emotions: part.map(x => x.emotion || 'neutral'), actors: actors.map(a => ({ id: a.id, name: a.name, desc: a.desc })), context: ctxt, objs: wobjs });
      if (!actors.length) actors = r.actors || []; if (tod == null) tod = r.tod; (r.scenes || []).forEach(q => { if (q) wobjs = wobjs.concat((q.objs || []).map(o => ({ id: o.id, t: o.t }))); }); scenes = scenes.concat(r.scenes || []); }
    plan = { actors, scenes, tod }; }
  catch (e) { ai = false; plan = Anim.localPlan(list.map(x => x.text)); $('anInfo').textContent = 'الكاتب الذكي غير متاح (' + e.message + ')، فاستُخدمت خطة تلقائية يمكنك تعديلها.'; }
  if (ai || manual) Anim.applyPlan(plan); if (ai) $('anInfo').textContent = 'تم: ' + (plan.actors || []).length + ' شخصيات و' + list.length + ' مشهداً. عدّل أي مقطع من الأسفل، وارسم البطاقات بالذكاء الاصطناعي.'; touch(true);
  renderAnimActors(); renderAnimScene(); Anim.set(list[selSeg] || list[0]); await Anim.preload(); btn.disabled = false; planning = false; if (manual) setStatus('جُهّزت المشاهد. اضغط تشغيل');
}
$('anPlan').onclick = () => planScenes(true);
// بعد إدخال قصة في نوع الأنيميشن: خطة محلية فورية (تمت)، ثم تحسين صامت بالذكاء الاصطناعي إن كان متاحاً
function autoPlanAI() { if (typeof aiReady !== 'undefined' && aiReady && P.type === 'animation') planScenes(false); else Anim.preload(); }
