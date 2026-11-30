'use strict';
/* voicefx.js — يحوّل تسجيل المستخدم إلى شخصيات أخرى (طفل، امرأة، عجوز…) داخل المتصفح بلا خادم ولا خدمات خارجية.
   الطريقة: إعادة أخذ عينات (تغيّر الطبقة والرنين معاً) ثم مدّ زمني WSOLA يعيد المدة الأصلية، مع اهتزاز/رجفة اختيارية للعجائز. */
const VoiceFX = (() => {
  const PRESETS = {
    child: { label: 'طفل', f: 1.55, vib: 0, trem: 0, lp: 0 },
    girl: { label: 'بنت صغيرة', f: 1.42, vib: .004, trem: 0, lp: 0 },
    woman: { label: 'امرأة', f: 1.26, vib: .003, trem: 0, lp: 0 },
    man: { label: 'رجل (أخفّ قليلاً)', f: .93, vib: 0, trem: 0, lp: 0 },
    deep: { label: 'رجل ثقيل', f: .76, vib: 0, trem: 0, lp: 0 },
    oldman: { label: 'عجوز رجل', f: .84, vib: .012, trem: .16, lp: 3200 },
    oldwoman: { label: 'عجوز امرأة', f: 1.1, vib: .016, trem: .2, lp: 3600 },
    monster: { label: 'وحش', f: .62, vib: .006, trem: .05, lp: 2400 }
  };
  const hann = N => { const w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1)); return w; };

  // إعادة أخذ عينات بنسبة f (طبقة ×f، مدة ÷f) مع اهتزاز vib اختياري
  function resample(x, f, vib, sr) {
    const out = []; let p = 0, t = 0; const n = x.length;
    while (p < n - 2) {
      const i = Math.floor(p), fr = p - i, a = x[i], b = x[i + 1], c = x[i + 2] === undefined ? b : x[i + 2], d = i > 0 ? x[i - 1] : a;
      out.push((((-.5 * d + 1.5 * a - 1.5 * b + .5 * c) * fr + (d - 2.5 * a + 2 * b - .5 * c)) * fr + (-.5 * d + .5 * b)) * fr + a);
      t++; p += f * (1 + vib * Math.sin(2 * Math.PI * 5.4 * t / sr));
    }
    return Float32Array.from(out);
  }

  // مدّ زمني WSOLA: الطول الناتج ≈ الطول الأصلي × s
  function stretch(x, s, sr) {
    if (Math.abs(s - 1) < .001) return x;
    const N = Math.round(sr * .032 / 2) * 2, Ho = N / 2, tol = Math.round(sr * .009), w = hann(N), outLen = Math.ceil(x.length * s) + N, out = new Float32Array(outLen), ws = new Float32Array(outLen), L = Math.floor(N / 2), step = 2;
    let prev = 0;
    for (let k = 0; ; k++) {
      const o = k * Ho; if (o + N > outLen) break;
      const target = Math.round(o / s); if (target + N > x.length + tol) break;
      let pos = Math.min(target, x.length - N);
      if (k > 0) {
        const ref = prev + Ho; let best = -1e30, bp = pos;
        if (ref + L < x.length) for (let d = -tol; d <= tol; d += 2) {
          const p = target + d; if (p < 0 || p + N > x.length) continue; let c = 0;
          for (let j = 0; j < L; j += step) c += x[p + j] * x[ref + j];
          if (c > best) { best = c; bp = p; }
        }
        pos = bp;
      }
      for (let j = 0; j < N; j++) { out[o + j] += x[pos + j] * w[j]; ws[o + j] += w[j]; }
      prev = pos;
    }
    for (let i = 0; i < outLen; i++) if (ws[i] > 1e-3) out[i] /= ws[i];
    return out.subarray(0, Math.min(outLen, Math.round(x.length * s)));
  }

  function lowpass(x, fc, sr) { if (!fc) return x; const a = Math.exp(-2 * Math.PI * fc / sr), y = new Float32Array(x.length); let z = 0, z2 = 0; for (let i = 0; i < x.length; i++) { z = (1 - a) * x[i] + a * z; z2 = (1 - a) * z + a * z2; y[i] = z2; } return y; }

  // amount: 0.5..1.5 يضبط قوة التحويل (1 = الافتراضي)
  async function process(blob, key, amount) {
    const P = PRESETS[key]; if (!P) throw new Error('نوع صوت غير معروف');
    const buf = await Clips.decode(blob), sr = buf.sampleRate; let x = Clips.mono(buf);
    const f = Math.exp(Math.log(P.f) * (amount == null ? 1 : amount));
    x = resample(x, f, P.vib, sr); x = stretch(x, f, sr);
    if (P.lp) x = lowpass(x, P.lp * (amount == null ? 1 : Math.max(.7, amount)), sr);
    if (P.trem) for (let i = 0; i < x.length; i++) x[i] *= 1 - P.trem * (.5 + .5 * Math.sin(2 * Math.PI * 6.5 * i / sr));
    let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); if (m > 1e-4) { const g = Math.min(.95 / m, 3); for (let i = 0; i < x.length; i++) x[i] *= g; }
    return Clips.wavBlob(x, sr);
  }
  return { PRESETS, process, _resample: resample, _stretch: stretch };
})();
