'use strict';
/* workspace.js — نوع العمل + ذاكرة العمل المؤقتة.
   - لكل عمل نوع يُختار أولاً (إلقاء / قصة بالأنيميشن / ردّة فعل)، ولكل نوع أدواته فقط. لا تعارض بين الأنواع، وعمل جديد يعني اختيار نوع جديد.
   - الذاكرة مؤقتة: العمل يُحفظ تلقائياً في المتصفح أثناء الإنشاء فقط (للنجاة من إعادة تحميل الصفحة)، ويُمسح تماماً (النص والتسجيلات والإعدادات)
     عند «تخلّص» أو «جديد»، أو بعد تنزيل ملف المشروع أو الفيديو إن وافق المستخدم. أي تسجيلات يتيمة تُنظَّف عند الإقلاع. */
const Workspace = (() => {
  const LABEL = { narrator: 'إلقاء', animation: 'قصة بالأنيميشن', reaction: 'ردّة فعل' };
  const hidden = t => ({ animation: ['char', 'scene', 'live'], narrator: ['anim'], reaction: ['anim', 'live'] }[t] || []);
  let waiting = null;

  function applyType(t) {
    P.type = LABEL[t] ? t : 'narrator'; const an = Anim.ensure(); an.on = P.type === 'animation';
    if (P.type === 'reaction') P.script.kind = 'reaction'; else if (P.script.kind === 'reaction') P.script.kind = 'story';
    document.body.classList.remove('type-narrator', 'type-animation', 'type-reaction'); document.body.classList.add('type-' + P.type);
    const chip = $('typeChip'); chip.hidden = false; chip.textContent = LABEL[P.type];
    const on = document.querySelector('#tabs button.on'); if (on && hidden(P.type).includes(on.dataset.tab)) openTab('story');
    if (typeof syncAnimUI === 'function') syncAnimUI(); document.querySelectorAll('#kindBtns button').forEach(x => x.classList.toggle('on', x.dataset.kind === P.script.kind));
  }
  function infer() { const has = P.script && P.script.segments && P.script.segments.length; return P.type || (P.anim && P.anim.on ? 'animation' : (has ? (P.script.kind === 'reaction' ? 'reaction' : 'narrator') : '')); }
  // يُستدعى بعد فتح ملف مشروع
  function adopt() { const t = infer(); gc(); if (t) { applyType(t); $('typeOv').hidden = true; if (waiting) { waiting(); waiting = null; } } }

  function chooseType() {
    return new Promise(res => { waiting = res; const ov = $('typeOv'); ov.hidden = false; let asp = Device.suggestAspect(); const chips = $('aspChips'), mark = () => chips.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.asp === asp)); mark();
      $('aspHint').textContent = 'اكتُشف جهازك: ' + Device.label() + '. المقاس المقترح له ' + asp + ' ويمكنك تغييره.'; chips.onclick = e => { const b = e.target.closest('button[data-asp]'); if (b) { asp = b.dataset.asp; mark(); } };
      ov.onclick = e => { const b = e.target.closest('button[data-type]'); if (!b) return; ov.hidden = true; waiting = null; if (asp !== P.aspect) { $('aspect').value = asp; $('aspect').dispatchEvent(new Event('change')); } const q = $('expQ'); if (q && [...q.options].some(o => +o.value === Device.suggestQuality())) q.value = Device.suggestQuality(); applyType(b.dataset.type); save(); res(); };
      $('typeOpen').onclick = () => $('fileOpen').click(); });
  }
  const used = () => { const keep = new Set(); (P.script.segments || []).forEach(s => { if (s.clip) keep.add(s.clip); if (s.clip0) keep.add(s.clip0); }); return keep; };
  const gc = () => Clips.prune(used()).catch(() => 0);

  async function wipe() {
    try { stopPlayback(); Voice.cancel(); } catch (e) { /* لا شيء */ }
    try { await DB.set('autosave', ''); } catch (e) { /* لا شيء */ } try { localStorage.removeItem('live-studio-autosave'); } catch (e) { /* لا شيء */ }
    await Clips.clearAll();
  }
  async function fresh() {
    await wipe(); P = newProject(); selText = null; selSeg = -1; Anim.ensure(); Anim.set(null); document.body.classList.remove('type-narrator', 'type-animation', 'type-reaction'); $('typeChip').hidden = true;
    ['scriptText', 'topic', 'importBox'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    syncAll(); renderAll(); await save(); setStatus('عمل جديد. اختر نوعه'); await chooseType();
  }
  async function discard(msg) { if (confirm(msg || 'سيُمسح العمل الحالي نهائياً من هذا المتصفح (النص والتسجيلات والإعدادات) ولا يمكن استرجاعه إلا من ملف نزّلتَه. متابعة؟')) await fresh(); }
  async function afterDownload(what) {
    if (!confirm(`تم تنزيل ${what}.\nهل تمسح العمل من المتصفح الآن؟ (مستحسن حتى لا يتراكم شيء. يبقى العمل في الملف الذي نزّلته)`)) return;
    await fresh();
  }
  async function start() {
    const t = infer(); await gc();
    if (t) applyType(t); else await chooseType();
    $('btnNew').onclick = () => discard('بدء عمل جديد سيمسح العمل الحالي نهائياً من المتصفح. هل نزّلته أولاً؟ متابعة؟');
    $('btnDiscard').onclick = () => discard();
    const sv = $('btnSave').onclick; $('btnSave').onclick = async () => { await sv(); await afterDownload('ملف المشروع'); };
  }
  return { start, adopt, applyType, discard, afterDownload, chooseType, LABEL, get type() { return P.type; } };
})();
