'use strict';
/* device.js — يكتشف نوع الجهاز (هاتف/لوحي/حاسوب) واتجاهه ليضبط تخطيط الصفحة والمقاس المقترح وجودة التصدير.
   لا يرسل شيئاً لأي خادم. النتيجة: document.documentElement.dataset.device = phone|tablet|desktop و dataset.orient = portrait|landscape */
const Device = (() => {
  const mq = q => window.matchMedia && window.matchMedia(q).matches;
  const info = {};
  function detect() {
    const w = Math.min(screen.width || innerWidth, screen.height || innerHeight), coarse = mq('(pointer:coarse)') || navigator.maxTouchPoints > 0, ua = navigator.userAgent || '';
    const mobileUA = /Android.+Mobile|iPhone|iPod|Mobile Safari/i.test(ua), tabletUA = /iPad|Android(?!.*Mobile)|Tablet/i.test(ua);
    let cls = 'desktop'; if (coarse && (mobileUA || w < 600)) cls = 'phone'; else if (coarse && (tabletUA || w < 1100)) cls = 'tablet'; else if (innerWidth < 700) cls = 'phone';
    Object.assign(info, { cls, portrait: innerHeight >= innerWidth, w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1, touch: coarse });
    const r = document.documentElement; r.dataset.device = cls; r.dataset.orient = info.portrait ? 'portrait' : 'landscape'; r.style.setProperty('--vh', (innerHeight * .01) + 'px');
    return info;
  }
  // مقاس الفيديو المقترح: أجهزة عمودية ← 9:16، وأفقية ← 16:9
  const suggestAspect = () => (info.portrait ? '9:16' : '16:9');
  // جودة التصدير المقترحة (الهواتف أخف وأسرع)
  const suggestQuality = () => (info.cls === 'phone' ? 720 : 1080);
  const label = () => ({ phone: 'هاتف', tablet: 'لوحي', desktop: 'حاسوب' }[info.cls] + (info.cls === 'desktop' ? '' : (info.portrait ? ' (عمودي)' : ' (أفقي)')));
  // ارتفاع الشريط العلوي الفعلي (قد يلتف على سطرين في الهاتف) لتثبيت المسرح تحته بدقة
  const bar = () => { const t = document.querySelector('.topbar'); if (t) document.documentElement.style.setProperty('--topbar-h', t.offsetHeight + 'px'); };
  addEventListener('load', bar); if (window.ResizeObserver) addEventListener('DOMContentLoaded', () => { const t = document.querySelector('.topbar'); if (t) new ResizeObserver(bar).observe(t); });
  detect(); addEventListener('resize', () => { detect(); bar(); }); addEventListener('orientationchange', () => setTimeout(detect, 200));
  return { info, detect, suggestAspect, suggestQuality, label };
})();
