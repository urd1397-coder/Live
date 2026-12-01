"""Live Studio API.

- /api/story/plot   : المرحلة 1، مهندس الحبكة يبني "كتاب القصة" (شخصيات، رهانات، زرع وحصاد، مفاجأة، نهاية)
- /api/story/write  : المرحلة 2، الكاتب يحوّل الحبكة إلى سرد منطوق مقسّم لمقاطع مع انفعال لكل مقطع
- /api/story/polish : المرحلة 3، ناقد يفحص النص مقابل قائمة جودة ويعيد كتابة الضعيف
- /api/analyze      : تحليل نص جاهز إلى انفعالات وشدة ووقفات

مزوّد النموذج يتحدد بمتغيرات البيئة:
  ANTHROPIC_API_KEY (+ ANTHROPIC_MODEL, ANTHROPIC_BASE_URL)  أو  OPENAI_API_KEY (+ OPENAI_MODEL)
"""
import json
import logging
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

log = logging.getLogger('live')
app = FastAPI(title='Live', version='0.5.0')
app.add_middleware(CORSMiddleware, allow_origins=[], allow_methods=['GET', 'POST'], allow_headers=['Content-Type'])
ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / 'frontend'

EMOTIONS = ['neutral', 'think', 'sassy', 'serious', 'shock', 'scared', 'sad', 'angry', 'excited', 'laugh', 'scream', 'mocking']
MODES = ['Funny', 'Sassy', 'Serious', 'Furious', 'Freaked Out', 'Mocking']
state = {'mode': 'Funny', 'message': 'Live is ready.', 'connected': False}


# ------------------------------------------------------------------ نماذج الطلبات
class ModeRequest(BaseModel):
    mode: str = Field(min_length=1, max_length=30)


class ChatRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class PlotRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=6000)
    kind: str = Field(default='story', max_length=30)
    tone: str = Field(default='ساخر وخفيف', max_length=80)
    dialect: str = Field(default='بيضاء', max_length=40)
    length: int = Field(default=16, ge=6, le=40)        # عدد المقاطع المستهدف
    notes: str = Field(default='', max_length=1500)


class WriteRequest(BaseModel):
    bible: Dict[str, Any]
    kind: str = Field(default='story', max_length=30)
    tone: str = Field(default='ساخر وخفيف', max_length=80)
    dialect: str = Field(default='بيضاء', max_length=40)
    length: int = Field(default=16, ge=6, le=40)
    preferences: str = Field(default='', max_length=2500)


class PolishRequest(BaseModel):
    bible: Dict[str, Any]
    segments: List[Dict[str, Any]]
    dialect: str = Field(default='بيضاء', max_length=40)


class AnalyzeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=12000)
    tone: str = Field(default='', max_length=80)


# ------------------------------------------------------------------ مزوّد النموذج
def gemini_key() -> str:
    return os.getenv('GEMINI_API_KEY') or os.getenv('GOOGLE_API_KEY') or ''


def provider() -> Optional[str]:
    """الأولوية: LLM_PROVIDER إن حُدّد، ثم Gemini (مجاني) ثم Anthropic ثم OpenAI."""
    have = {'gemini': bool(gemini_key()), 'anthropic': bool(os.getenv('ANTHROPIC_API_KEY')), 'openai': bool(os.getenv('OPENAI_API_KEY'))}
    pref = os.getenv('LLM_PROVIDER', '').strip().lower()
    if have.get(pref):
        return pref
    for name in ('gemini', 'anthropic', 'openai'):
        if have[name]:
            return name
    return None


GEMINI_BASE = os.getenv('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta').rstrip('/')
GEMINI_DEFAULT_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite']
_gemini_discovered: List[str] = []


def _gemini_discover() -> List[str]:
    """يسأل Google عن النماذج المتاحة فعلاً لهذا المفتاح (يحمي من تغيّر الأسماء)."""
    if _gemini_discovered:
        return _gemini_discovered
    try:
        req = urllib.request.Request(GEMINI_BASE + '/models?pageSize=100', headers={'x-goog-api-key': gemini_key()})
        with urllib.request.urlopen(req, timeout=20) as r:
            items = json.loads(r.read().decode('utf-8')).get('models', [])
        names = [m['name'].split('/')[-1] for m in items if 'generateContent' in m.get('supportedGenerationMethods', [])]
        good = [n for n in names if 'flash' in n and not re.search(r'image|tts|live|audio|embed|thinking|exp|8b', n)]
        good.sort(key=lambda n: ('lite' in n, [-int(x) if x.isdigit() else 0 for x in re.findall(r'\d+', n)]))
        _gemini_discovered.extend(good[:4])
    except Exception:  # noqa: BLE001
        pass
    return _gemini_discovered


def _gemini_call(system: str, user: str, max_tokens: int, temperature: float, json_mode: bool) -> str:
    chain = [m for m in [os.getenv('GEMINI_MODEL', '').strip()] + GEMINI_DEFAULT_MODELS if m]
    chain = list(dict.fromkeys(chain))
    body: Dict[str, Any] = {
        'systemInstruction': {'parts': [{'text': system}]},
        'contents': [{'role': 'user', 'parts': [{'text': user}]}],
        'generationConfig': {'temperature': min(temperature, 1.2), 'maxOutputTokens': min(16000, max(8192, max_tokens * 3))},
        'safetySettings': [{'category': c, 'threshold': 'BLOCK_ONLY_HIGH'} for c in (
            'HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT')]}
    if json_mode:
        body['generationConfig']['responseMimeType'] = 'application/json'
    last = 'unknown'
    tried = set()
    i = 0
    while i < len(chain):
        model = chain[i]; i += 1
        if model in tried:
            continue
        tried.add(model)
        for attempt in range(2):
            try:
                mb = dict(body); mb['generationConfig'] = dict(body['generationConfig'])
                if re.search(r'2\.5-flash(?!-lite)', model):          # تفكير قصير = أسرع بكثير في الكتابة
                    mb['generationConfig']['thinkingConfig'] = {'thinkingBudget': 1024}
                data = _post_json(f'{GEMINI_BASE}/models/{model}:generateContent', {'x-goog-api-key': gemini_key()}, mb, 110)
            except urllib.error.HTTPError as exc:
                detail = ''
                try:
                    detail = json.loads(exc.read().decode('utf-8')).get('error', {}).get('message', '')
                except Exception:  # noqa: BLE001
                    pass
                last = f'{exc.code} {detail[:140]}'
                if exc.code in (400, 401, 403) and re.search(r'api key|permission|unauthenticated', detail, re.I):
                    raise HTTPException(502, 'مفتاح Gemini مرفوض. أنشئ مفتاحاً جديداً من aistudio.google.com/apikey وضعه في GEMINI_API_KEY على Render.')
                if exc.code == 404:
                    chain.extend(_gemini_discover())       # الاسم لم يعد متاحاً: نجرّب ما هو متاح فعلاً
                    break
                if exc.code in (429, 500, 503) and attempt == 0:
                    time.sleep(3)
                    continue
                break                                       # ننتقل للنموذج التالي
            except (urllib.error.URLError, TimeoutError):
                last = 'network'
                break
            cand = (data.get('candidates') or [{}])[0]
            text = ''.join(p.get('text', '') for p in (cand.get('content') or {}).get('parts', []) if not p.get('thought'))
            if text.strip():
                return text.strip()
            last = 'empty:' + str(cand.get('finishReason'))
            break
    if last.startswith('429'):
        raise HTTPException(502, 'وصلت للحد المجاني من Gemini (طلبات في الدقيقة أو في اليوم). انتظر دقيقة ثم أعد المحاولة، أو جرّب غداً.')
    if last.startswith('empty'):
        raise HTTPException(502, 'Gemini لم يُرجع نصاً (' + last + '). غيّر الموضوع قليلاً أو أعد المحاولة.')
    raise HTTPException(502, 'تعذّر الحصول على رد من Gemini (' + last + '). أعد المحاولة بعد قليل.')


def _post_json(url: str, headers: Dict[str, str], body: Dict[str, Any], timeout: int = 100) -> Dict[str, Any]:
    req = urllib.request.Request(url, data=json.dumps(body).encode('utf-8'),
                                 headers={'Content-Type': 'application/json', **headers}, method='POST')
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode('utf-8'))


def call_llm(system: str, user: str, max_tokens: int = 3500, temperature: float = 0.9, json_mode: bool = False) -> str:
    prov = provider()
    if not prov:
        raise HTTPException(503, 'الكتابة بالذكاء الاصطناعي تحتاج مفتاحاً: أضف GEMINI_API_KEY (مجاني من aistudio.google.com/apikey) أو ANTHROPIC_API_KEY (أو OPENAI_API_KEY) في متغيرات البيئة على Render ثم أعد النشر.')
    if prov == 'gemini':
        return _gemini_call(system, user, max_tokens, temperature, json_mode)
    try:
        if prov == 'anthropic':
            base = os.getenv('ANTHROPIC_BASE_URL', 'https://api.anthropic.com').rstrip('/')
            data = _post_json(base + '/v1/messages', {
                'x-api-key': os.environ['ANTHROPIC_API_KEY'], 'anthropic-version': '2023-06-01'}, {
                'model': os.getenv('ANTHROPIC_MODEL', 'claude-sonnet-5-5'),
                'max_tokens': max_tokens, 'temperature': temperature,
                'system': system, 'messages': [{'role': 'user', 'content': user}]})
            return ''.join(b.get('text', '') for b in data.get('content', []) if b.get('type') == 'text').strip()
        data = _post_json('https://api.openai.com/v1/responses', {
            'Authorization': 'Bearer ' + os.environ['OPENAI_API_KEY']}, {
            'model': os.getenv('OPENAI_MODEL', 'gpt-4.1'), 'instructions': system, 'input': user,
            'max_output_tokens': max_tokens, 'temperature': temperature, 'store': False})
        out = []
        for item in data.get('output', []):
            if item.get('type') == 'message':
                out += [p.get('text', '') for p in item.get('content', []) if p.get('type') == 'output_text']
        return '\n'.join(out).strip()
    except urllib.error.HTTPError as exc:
        detail = ''
        try:
            detail = json.loads(exc.read().decode('utf-8')).get('error', {}).get('message', '')
        except Exception:  # noqa: BLE001
            pass
        if exc.code in (401, 403):
            raise HTTPException(502, 'المفتاح مرفوض من مزوّد الذكاء الاصطناعي. تأكد من قيمة المفتاح في Render.')
        if exc.code == 404 or 'model' in detail.lower():
            raise HTTPException(502, 'اسم النموذج غير صحيح أو غير متاح لحسابك. اضبط ANTHROPIC_MODEL (أو OPENAI_MODEL). تفاصيل: ' + detail[:160])
        if exc.code == 429:
            raise HTTPException(502, 'تجاوزت حد الاستخدام أو الرصيد عند المزوّد. انتظر قليلاً أو راجع رصيد حسابك.')
        raise HTTPException(502, f'خطأ من مزوّد الذكاء الاصطناعي ({exc.code}). {detail[:160]}')
    except (urllib.error.URLError, TimeoutError):
        raise HTTPException(502, 'تعذّر الاتصال بمزوّد الذكاء الاصطناعي أو انتهت المهلة. جرّب مرة ثانية.')


def extract_json(text: str) -> Any:
    """يستخرج أول كائن/مصفوفة JSON من رد النموذج حتى لو لُفّ بشرح أو بسياج markdown."""
    text = re.sub(r'^```(?:json)?\s*|\s*```$', '', text.strip(), flags=re.I)
    for opener, closer in (('{', '}'), ('[', ']')):
        start = text.find(opener)
        if start < 0:
            continue
        depth, in_str, esc = 0, False, False
        for i in range(start, len(text)):
            ch = text[i]
            if in_str:
                esc = (ch == '\\' and not esc)
                if ch == '"' and not esc:
                    in_str = False
                continue
            if ch == '"':
                in_str = True
            elif ch == opener:
                depth += 1
            elif ch == closer:
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(text[start:i + 1])
                    except json.JSONDecodeError:
                        break
    raise ValueError('no json')


def llm_json(system: str, user: str, max_tokens: int = 3500, temperature: float = 0.9) -> Any:
    raw = call_llm(system, user, max_tokens, temperature, True)
    try:
        return extract_json(raw)
    except ValueError:
        fixed = call_llm('أعد المحتوى التالي كـ JSON صالح فقط، بدون أي شرح أو سياج كود، وبدون تغيير المعنى.', raw[:12000], max_tokens, 0, True)
        try:
            return extract_json(fixed)
        except ValueError:
            raise HTTPException(502, 'رجع النموذج ناتجاً غير مفهوم. جرّب مرة ثانية.')


def clean_segments(items: Any, limit: int = 60) -> List[Dict[str, Any]]:
    if isinstance(items, dict):
        items = items.get('segments') or items.get('script') or []
    out = []
    for it in items if isinstance(items, list) else []:
        if isinstance(it, str):
            it = {'text': it}
        if not isinstance(it, dict):
            continue
        text = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>|\*+', ' ', str(it.get('text', '')))
        text = re.sub(r'^\s*(?:hook|intro|outro|scene|narrator|الخطاف|مشهد|المشهد|المقطع|الراوي)\s*\d*\s*[:：\-–]\s*', '', text, flags=re.I)
        text = re.sub(r'^\s*["“]?[A-Za-z_]{3,24}["”]?\s*[:：]\s*', '', text)
        text = re.sub(r'\s*["”]?\s*[:：]\s*["“]?[A-Za-z_]{3,24}["”]?\s*,?\s*$', '', text)
        text = text.strip(' "“”,')
        text = re.sub(r'\s+', ' ', text).strip()
        if not text:
            continue
        emo = str(it.get('emotion', 'neutral')).strip().lower()
        if emo not in EMOTIONS:
            emo = 'neutral'
        try:
            inten = max(0.0, min(1.0, float(it.get('intensity', 0.5))))
        except (TypeError, ValueError):
            inten = 0.5
        try:
            pause = int(max(0, min(2500, int(it.get('pause_ms', 280)))))
        except (TypeError, ValueError):
            pause = 280
        emph = [str(w) for w in (it.get('emphasis') or []) if isinstance(w, (str, int)) and str(w) in text][:4]
        out.append({'text': text[:400], 'emotion': emo, 'intensity': round(inten, 2), 'pause_ms': pause, 'emphasis': emph})
        if len(out) >= limit:
            break
    return out


def segments_to_script(segs: List[Dict[str, Any]]) -> str:
    label = {'neutral': None, 'think': 'يفكر', 'sassy': 'يسخر', 'serious': 'جاد', 'shock': 'يتفاجأ', 'scared': 'يخاف',
             'sad': 'حزين', 'angry': 'يغضب', 'excited': 'يتحمس', 'laugh': 'يضحك', 'scream': 'يصرخ', 'mocking': 'يستهزئ'}
    lines = []
    for s in segs:
        tag = label.get(s['emotion'])
        lines.append((f'[{tag}] ' if tag else '') + s['text'])
    return '\n\n'.join(lines)


# ------------------------------------------------------------------ تعليمات الكتابة
CRAFT = """You are a master storyteller and script doctor for an Arabic video creator whose animated host narrates to camera.
Your job is plots that grip people. Non-negotiable craft rules:
- Causality: beats connect with "therefore" or "but", never "and then". Every turn is caused by a choice the protagonist makes.
- A specific protagonist who WANTS something concrete, has a FLAW that gets in the way, and faces rising, concrete stakes (name what is lost).
- A hook in the first two sentences that opens a question the audience needs answered. Never open with greetings or "listen to this story".
- Plant and pay off: at least two small concrete details seeded early must return transformed later. The twist must be fair, recontextualizing something already shown, never a random reveal.
- Midpoint reversal that changes what the protagonist wants or believes; a real dark moment where the plan fails; a final choice that shows who they became; a final image that lingers.
- Concrete over abstract: names, objects, numbers, places, sounds. No generic words like "something strange". No moralizing summary at the end.
- Avoid cliches (it was all a dream, everyone was dead, a letter from the past, and they lived happily). Avoid filler laughter, fake shouting and fake excitement in the text itself.
- Never present invented facts about real people as true. Fictional characters get fictional names unless the user supplied a real story and asked to retell it."""

DIALECT_NOTE = ('اكتب بلهجة «{d}» محكية طبيعية كما يحكي إنسان لجمهوره، لا بفصحى جامدة ولا بأمثال محفوظة. '
                'جمل قصيرة تُقال بنفَس واحد، وتنويع في الإيقاع بين القصير والأطول.')

KIND_GUIDE = {
    'story': 'نوع العمل: قصة تُروى بحبكة كاملة (بداية، تصعيد، منتصف يقلب الأمور، لحظة أسوأ، ذروة، نهاية).',
    'commentary': 'نوع العمل: تعليق وتحليل. ابنِه كحجة مشوّقة: فرضية مفاجئة، أدلة محددة تتصاعد، اعتراض مضاد وردّه، خلاصة تغيّر نظرة المشاهد. لا مبالغة ولا اتهامات بلا دليل.',
    'reaction': 'نوع العمل: ردة فعل على مادة قدّمها المستخدم. اتبع تسلسل المادة، وعلّق بصدق عند كل نقطة تحوّل، وأظهر تطور شعور الراوي من الفضول إلى الدهشة أو الاعتراض.'
}

BIBLE_SCHEMA = """{
 "title": "عنوان جذاب قصير",
 "logline": "جملة واحدة: من يريد ماذا، وما الذي يعترض طريقه، وما الثمن",
 "hook": "الجملة الأولى التي ستُحكى (تفتح سؤالاً)",
 "protagonist": {"name": "", "want": "", "flaw": "", "secret": ""},
 "opposition": "القوة أو الشخص الذي يقف في الطريق ولماذا",
 "stakes": "ما الذي سيُخسر تحديداً",
 "setups": [{"plant": "تفصيلة تُزرع مبكراً", "payoff": "كيف تعود لاحقاً بمعنى مختلف"}],
 "beats": [{"act": 1, "what_happens": "", "cause_of_next": "لذلك/لكن...", "narrator_feeling": "neutral|think|sassy|serious|shock|scared|sad|angry|excited|laugh|scream|mocking"}],
 "midpoint_reversal": "",
 "dark_moment": "",
 "twist": "مفاجأة عادلة تعيد تفسير ما سبق",
 "ending_image": "الصورة الأخيرة",
 "motif": "تفصيلة متكررة تربط القصة"
}"""

SEGMENT_SCHEMA = """{"segments":[{"text":"جملة أو جملتان تُقالان بنفَس واحد","emotion":"neutral|think|sassy|serious|shock|scared|sad|angry|excited|laugh|scream|mocking","intensity":0.0-1.0,"pause_ms":150-900,"emphasis":["كلمة تُشدَّد"]}]}"""

EMOTION_GUIDE = """Emotion tagging is about the NARRATOR's honest reaction to that line, not the characters'. Most lines are neutral or think (about 60%). Use shock/scared/angry/sad/excited only at real turns with matching intensity. scream and laugh at most once or twice each in the whole piece and only when the moment earns it. Never tag a line laugh because it merely contains a joke word. pause_ms is the silence AFTER the line: short for flow (150-300), long before a reveal (600-900)."""


def story_system(kind: str, dialect: str) -> str:
    return CRAFT + '\n' + KIND_GUIDE.get(kind, KIND_GUIDE['story']) + '\n' + DIALECT_NOTE.format(d=dialect)


# ------------------------------------------------------------------ المسارات
@app.get('/api/state')
def get_state():
    return {**state, 'modes': MODES, 'ai_provider': provider(), 'ai_ready': bool(provider()), 'tts': [], 'voices': []}


@app.post('/api/mode')
def set_mode(req: ModeRequest):
    if req.mode not in MODES:
        raise HTTPException(status_code=400, detail='Unknown mode')
    state['mode'] = req.mode
    state['message'] = f'Mode switched to {req.mode}.'
    return {'ok': True, **state}


@app.post('/api/story/plot')
def story_plot(req: PlotRequest):
    user = (f'الموضوع أو المادة من المستخدم:\n"""\n{req.topic}\n"""\n\n'
            f'النبرة: {req.tone}\nعدد المقاطع المنطوقة المتوقع لاحقاً: {req.length}\n'
            f'ملاحظات المستخدم: {req.notes or "لا شيء"}\n\n'
            'ابنِ «كتاب القصة» كاملاً قبل الكتابة. اجعل الأفكار غير متوقعة وليست أول ما يخطر، وفكّر في الثمن العاطفي. '
            'beats من 8 إلى 11 نبضة، وsetups لا تقل عن اثنين. '
            'أخرج JSON فقط بهذا الشكل بالضبط:\n' + BIBLE_SCHEMA)
    bible = llm_json(story_system(req.kind, req.dialect), user, 3000, 1.0)
    if not isinstance(bible, dict) or not bible.get('beats'):
        raise HTTPException(502, 'لم تنجح الحبكة. جرّب مرة ثانية أو غيّر الموضوع قليلاً.')
    return {'ok': True, 'bible': bible, 'provider': provider()}


@app.post('/api/story/write')
def story_write(req: WriteRequest):
    user = ('كتاب القصة المعتمد (التزم به، يمكنك تحسين التفاصيل لكن لا تغيّر البنية):\n'
            + json.dumps(req.bible, ensure_ascii=False)[:9000] +
            f'\n\nالنبرة: {req.tone}. عدد المقاطع: {req.length} تقريباً (كل مقطع جملة أو جملتان).\n'
            + (f'تفضيلات المستخدم من تقييمات سابقة:\n{req.preferences}\n' if req.preferences else '') +
            '\nاحكِ القصة كراوٍ يخاطب الكاميرا. ابدأ بجملة الـ hook مباشرة، وانتهِ بالصورة الأخيرة دون موعظة. '
            'السخرية، إن وُجدت، تعليق ذكي نادر على مفارقة حقيقية وليست نكتة في كل مقطع. اجعل كل مقطع يدفع الحدث أو يكشف معلومة.\n'
            + EMOTION_GUIDE + '\nأخرج JSON فقط بهذا الشكل:\n' + SEGMENT_SCHEMA)
    segs = clean_segments(llm_json(story_system(req.kind, req.dialect), user, 4500, 0.95))
    if len(segs) < 4:
        raise HTTPException(502, 'النص الناتج قصير جداً. جرّب مرة ثانية.')
    return {'ok': True, 'segments': segs, 'script': segments_to_script(segs)}


@app.post('/api/story/polish')
def story_polish(req: PolishRequest):
    draft = json.dumps(clean_segments(req.segments), ensure_ascii=False)
    user = ('كتاب القصة:\n' + json.dumps(req.bible, ensure_ascii=False)[:6000] + '\n\nالمسودة (مقاطع):\n' + draft[:12000] +
            '\n\nأنت محرر قاسٍ. افحص المسودة مقابل هذه القائمة وسجّل كل خلل بدقة: '
            '1) هل الـ hook في أول جملتين يفتح سؤالاً؟ 2) هل كل نقلة سببية (لذلك/لكن)؟ 3) هل تعود التفاصيل المزروعة بمعنى جديد؟ '
            '4) هل المفاجأة عادلة؟ 5) هل الرهانات تتصاعد وتظهر لحظة أسوأ؟ 6) هل النهاية تترك أثراً بلا موعظة؟ '
            '7) هل في النص حشو أو كليشيهات أو ضحك وصراخ مكتوب أو تعابير عامة؟ 8) هل اللهجة ثابتة وطبيعية؟ 9) هل وسوم الانفعال صادقة وغير مبالغ فيها؟ '
            'ثم أعد كتابة المسودة كاملة بعد إصلاح كل الأخلال، مع الحفاظ على ما هو جيد. '
            'أخرج JSON فقط بهذا الشكل: {"issues":["وصف كل خلل وجدته"],"segments":[ ...مقاطع بنفس البنية التالية... ]}\n'
            'بنية المقطع الواحد: {"text":"","emotion":"neutral|think|sassy|serious|shock|scared|sad|angry|excited|laugh|scream|mocking","intensity":0.5,"pause_ms":280,"emphasis":[]}')
    data = llm_json(story_system('story', req.dialect), user, 5000, 0.7)
    segs = clean_segments(data.get('segments') if isinstance(data, dict) else data)
    if len(segs) < 4:
        raise HTTPException(502, 'تعذّرت المراجعة. النص الأصلي يبقى كما هو.')
    issues = [str(i)[:240] for i in (data.get('issues') if isinstance(data, dict) else []) or []][:12]
    return {'ok': True, 'segments': segs, 'script': segments_to_script(segs), 'issues': issues}


class ImportRequest(BaseModel):
    raw: str = Field(min_length=10, max_length=80000)


def lint_segments(segs: List[Dict[str, Any]]) -> List[str]:
    """فحوصات محلية مجانية بلا نموذج."""
    out: List[str] = []
    if len(segs) < 6:
        out.append('عدد المقاطع قليل (أقل من 6).')
    long_ = [i + 1 for i, x in enumerate(segs) if len(x['text']) > 230]
    if long_:
        out.append('مقاطع طويلة جداً على الصوت (قسّمها): ' + '، '.join(map(str, long_[:8])))
    starts = [x['text'].split()[0] if x['text'].split() else '' for x in segs]
    rep_ = sorted({w for w in starts if w and starts.count(w) >= max(4, len(segs) // 3)})
    if rep_:
        out.append('كثرة البدء بنفس الكلمة: ' + '، '.join(rep_))
    emo = [x['emotion'] for x in segs]
    if emo and max(emo.count(e) for e in set(emo)) > len(emo) * .8:
        out.append('الانفعال شبه ثابت في كل المقاطع، تنوّع أكثر.')
    return out


@app.post('/api/story/prompt')
def story_prompt(req: PlotRequest):
    """يبني تعليمات جاهزة تُنسخ إلى Gemini Chat (أو أي شات)، بلا مفتاح ولا استهلاك حصة."""
    user = (f'الموضوع أو المادة من المستخدم:\n"""\n{req.topic}\n"""\n\nالنبرة: {req.tone}\nعدد المقاطع المنطوقة: {req.length} تقريباً '
            f'(كل مقطع جملة أو جملتان تُقالان بنفَس واحد)\nملاحظات المستخدم: {req.notes or "لا شيء"}\n\n'
            'نفّذ ثلاث مراحل داخل رد واحد دون أن تعرضها: (1) ابنِ «كتاب القصة» بأفكار غير متوقعة وبثمن حقيقي وزرع وحصاد ومفاجأة عادلة. '
            '(2) احكِ القصة كراوٍ يخاطب الكاميرا: hook في أول جملة، كل نقلة سببية (لذلك/لكن)، نهاية بصورة أخيرة دون موعظة، وسخرية نادرة ذكية. '
            '(3) راجع المسودة كمحرر قاسٍ: احذف الحشو والكليشيهات والضحك والصراخ المكتوب، وأصلح كل خلل، ثم قدّم النسخة النهائية فقط.\n\n'
            + EMOTION_GUIDE + '\n\nأخرج JSON واحداً فقط بلا أي شرح قبله أو بعده ولا علامات markdown، بهذا الشكل: '
            '{"bible": ' + BIBLE_SCHEMA + ', "issues": ["أخلال وجدتها وأصلحتها"], "segments": [ ...المقاطع... ]}\n'
            'بنية المقطع الواحد داخل segments: ' + SEGMENT_SCHEMA)
    return {'ok': True, 'prompt': story_system(req.kind, req.dialect) + '\n\n---\n' + user}


@app.post('/api/story/import')
def story_import(req: ImportRequest):
    """يستقبل رد الشات الملصوق: JSON أو نصاً عادياً."""
    raw = req.raw.strip()
    looks_json = bool(re.match(r'^\s*[\[{`]', raw) or re.search(r'"(?:beats|stakes|segments|protagonist|logline)"\s*:', raw))
    try:
        data = extract_json(raw)
    except ValueError:
        data = None
    segs = clean_segments(data.get('segments') if isinstance(data, dict) else data) if data is not None else []
    if not segs and looks_json:   # JSON ناقص أو مقطوع: نلتقط حقول text فقط
        found = re.findall(r'"text"\s*:\s*"((?:[^"\\]|\\.)*)"(?:\s*,\s*"emotion"\s*:\s*"(\w+)")?', raw)
        segs = clean_segments([{'text': t.replace('\\"', '"').replace('\\n', ' '), 'emotion': e or 'neutral'} for t, e in found])
        if not segs:
            raise HTTPException(422, 'الرد المنسوخ JSON غير مكتمل (غالباً قُطع في الشات). اطلب من Gemini: «أعد إرسال الرد كاملاً»، أو انسخ نص القصة فقط.')
    if not segs:
        return {'ok': True, 'plain': True, 'script': raw, 'segments': [], 'issues': []}
    issues = [str(i)[:240] for i in ((data.get('issues') if isinstance(data, dict) else []) or [])][:12]
    return {'ok': True, 'plain': False, 'segments': segs, 'script': segments_to_script(segs), 'issues': issues,
            'lint': lint_segments(segs), 'bible': data.get('bible') if isinstance(data, dict) else None}


@app.post('/api/analyze')
def analyze(req: AnalyzeRequest):
    user = ('حلّل النص التالي وقسّمه إلى مقاطع منطوقة (جملة أو جملتان)، وأعطِ لكل مقطع انفعال الراوي الصادق وشدته ووقفته. '
            'لا تغيّر كلمات النص. يمكنك فقط تقسيمه، وأي وسم بين أقواس مربعة هو توجيه من المستخدم يجب احترامه وحذفه من text.\n'
            f'النبرة العامة: {req.tone or "غير محددة"}\n' + EMOTION_GUIDE +
            '\nانتبه للسياق: مفاجأة بعد تمهيد هادئ أقوى من مفاجأة متتالية، والحزن بعد خسارة حقيقية، والسخرية عند مفارقة فعلية.\n'
            'النص:\n"""\n' + req.text + '\n"""\nأخرج JSON فقط بهذا الشكل:\n' + SEGMENT_SCHEMA)
    segs = clean_segments(llm_json('You are a precise performance director who reads Arabic scripts and decides how an animated narrator should emote.', user, 4500, 0.2))
    if not segs:
        raise HTTPException(502, 'تعذّر تحليل النص.')
    return {'ok': True, 'segments': segs}


@app.post('/api/chat/mock')
def mock_chat(payload: ChatRequest):
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail='Empty message')
    return {'ok': True, 'mode': state['mode']}


# ------------------------------------------------------------------ الصوت
# ------------------------------------------------------------------ الواجهة

# ------------------------------------------------------------------ لهجات + أنيميشن

class DialectRequest(BaseModel):
    texts: List[str] = Field(min_length=1, max_length=80)
    dialect: str = Field(min_length=2, max_length=40)


@app.post('/api/story/dialect')
def story_dialect(req: DialectRequest):
    texts = [re.sub(r'\s+', ' ', t).strip()[:400] for t in req.texts]
    sysm = ('أنت لغوي يحوّل نصاً عربياً فصيحاً إلى اللهجة المطلوبة ليقرأه محرك نطق آلي. اكتب بالإملاء الصوتي الذي ينطقه المحرك قريباً من اللهجة '
            '(مثلاً: كلمات اللهجة الشائعة، حذف أو تبديل الأحرف التي تُنطق مختلفاً، بلا تشكيل إلا للضرورة). حافظ على المعنى والترتيب وعدد الجمل وعلامات الترقيم، '
            'ولا تضف شرحاً ولا وسوماً ولا أقواساً ولا كلمات إنجليزية. إن كانت الجملة بلهجتها أصلاً فاتركها.')
    user = ('اللهجة المطلوبة: ' + req.dialect + '\nحوّل كل عنصر في القائمة إلى هذه اللهجة، وأعد JSON فقط بالشكل {"texts":["..."]} وبنفس عدد العناصر ' + str(len(texts)) + ':\n' +
            json.dumps(texts, ensure_ascii=False))
    data = llm_json(sysm, user, 4000, 0.4)
    out = data.get('texts') if isinstance(data, dict) else data
    if not isinstance(out, list) or len(out) != len(texts):
        raise HTTPException(502, 'رجع النموذج عدداً مختلفاً من الجمل. جرّب مرة ثانية.')
    clean = []
    for orig, t in zip(texts, out):
        t = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>|\*+', ' ', str(t))
        t = re.sub(r'\s+', ' ', t).strip()
        clean.append(t[:400] if t else orig)
    return {'ok': True, 'texts': clean}


SVG_BAD = re.compile(r'<\s*(script|foreignObject|iframe|object|embed|audio|video|link|meta|style)\b[\s\S]*?(?:<\s*/\s*\1\s*>|/>)|\son\w+\s*=\s*("[^"]*"|\'[^\']*\')|(?:xlink:)?href\s*=\s*("(?!#)[^"]*"|\'(?!#)[^\']*\')|javascript:', re.I)


def clean_svg(raw: str) -> str:
    m = re.search(r'<svg[\s\S]*?</svg>', raw or '', re.I)
    if not m:
        raise HTTPException(502, 'لم يرجع النموذج رسماً صالحاً. جرّب مرة ثانية.')
    svg = SVG_BAD.sub('', m.group(0))
    if 'viewBox' not in svg:
        svg = re.sub(r'<svg', '<svg viewBox="0 0 100 100"', svg, count=1, flags=re.I)
    if 'xmlns' not in svg:
        svg = re.sub(r'<svg', '<svg xmlns="http://www.w3.org/2000/svg"', svg, count=1, flags=re.I)
    if len(svg) > 60000:
        raise HTTPException(502, 'الرسم كبير جداً. جرّب وصفاً أبسط.')
    return svg


class SvgRequest(BaseModel):
    kind: str = Field(default='card', pattern='^(card|actor)$')
    desc: str = Field(min_length=2, max_length=300)
    colors: str = Field(default='', max_length=80)


@app.post('/api/anim/svg')
def anim_svg(req: SvgRequest):
    if req.kind == 'actor':
        spec = ('شخصية واقفة بنمط ستيكمان مجسّم مسطّح: رأس دائري بلا أي ملامح (لا عيون ولا فم ولا أنف)، جسم وأطراف سميكة بألوان ملابس مسطحة، مظهر نظيف. '
                'viewBox="0 0 100 200" والقدمان عند الأسفل (y=198) والشخصية في الوسط. ')
    else:
        spec = ('رسم توضيحي مسطّح بسيط (إنفوغرافيك) داخل بطاقة، بخطوط سميكة وألوان قليلة هادئة وخلفية شفافة، بلا نصوص طويلة (كلمة أو رقم قصير كحد أقصى). '
                'viewBox="0 0 100 100". ')
    sysm = ('أنت رسّام SVG. أخرج SVG واحداً فقط، بلا شرح ولا سياج كود. ' + spec + 'ممنوع: script, style, foreignObject, الصور الخارجية, href. استعمل الأشكال الأساسية فقط (rect, circle, ellipse, path, line, polygon, g).')
    user = 'ارسم: ' + req.desc + (('\nالألوان: ' + req.colors) if req.colors else '')
    raw = call_llm(sysm, user, 3500, 0.6, False)
    return {'ok': True, 'svg': clean_svg(raw)}


def _num(v, d):
    try:
        return float(v)
    except (TypeError, ValueError):
        return d


ICON_KEYS = ('snow', 'cold', 'sun', 'fire', 'house', 'car', 'ship', 'plane', 'clock', 'battery', 'bolt', 'heart', 'skull', 'tree', 'mountain', 'key', 'door', 'box', 'phone', 'radio', 'storm', 'food', 'lamp', 'warning', 'map', 'money', 'shield', 'wave')


SIM_DO = ('walk', 'run', 'enter', 'exit', 'drive', 'dig', 'open', 'close', 'knock', 'sit', 'sleep', 'carry', 'put', 'board', 'sail', 'swim', 'descend', 'ascend', 'time', 'look', 'talk', 'think', 'point', 'wave', 'shake', 'cold', 'fall', 'handsup', 'crouch', 'cheer', 'idle', 'wait')
WORLD_OBJ = ('car', 'house', 'cellar', 'hole', 'boat', 'tent', 'tree', 'pine', 'lamp', 'campfire', 'crate', 'barrel', 'sack', 'bed', 'table', 'rock', 'bench', 'cell')
ENV_OK = ('dark', 'snow', 'sea', 'interior', 'desert', 'city', 'prison', 'forest')
ACTS = ('idle', 'talk', 'walk', 'run', 'shake', 'cold', 'bounce', 'jump', 'fall', 'lean', 'point', 'handsup', 'sit', 'crouch', 'think')
INFO_KINDS = ('clock', 'battery', 'bar', 'line', 'thermo', 'counter', 'map', 'check')


class PlanRequest(BaseModel):
    texts: List[str] = Field(min_length=1, max_length=30)
    emotions: List[str] = Field(default_factory=list, max_length=30)
    actors: List[Dict[str, Any]] = Field(default_factory=list, max_length=6)
    context: str = Field(default='', max_length=900)
    style: str = Field(default='', max_length=200)
    objs: List[Dict[str, Any]] = Field(default_factory=list, max_length=40)


@app.post('/api/anim/plan')
def anim_plan(req: PlanRequest):
    texts = [re.sub(r'\s+', ' ', t).strip()[:300] for t in req.texts]
    known = json.dumps(req.actors, ensure_ascii=False)[:1500] if req.actors else ''
    sysm = ('أنت مخرج أنيميشن لفيديوهات رواية قصصية عمودية قصيرة بشخصيات مجسّمة بلا ملامح وبطاقات توضيحية ورقية وعناوين كبيرة. '
            'حلّل النص واستخرج الشخصيات الظاهرة (حتى 5) وخطط لكل مقطع مشهداً. أخرج JSON فقط.')
    user = ('النص مقسّم إلى ' + str(len(texts)) + ' مقاطع:\n' + json.dumps(texts, ensure_ascii=False) +
            '\n\nالمطلوب JSON بالشكل: {"actors":[{"id":"a1","name":"الاسم","desc":"وصف قصير للملابس","jacket":"#hex","pants":"#hex","hat":"#hex أو none","skin":"#hex"}],'
            '"scenes":[{"i":0,"hook":false,"end":false,"shot":"wide|mid|close|low","info":{"kind":"clock|battery|bar|line|thermo|counter|map|check","value":"الرقم/النص","label":"نص قصير","data":[أرقام للأعمدة/المنحنى],"items":["بنود القائمة"]},"body":"actors|card|none","big":"كلمة أو رقم أو عبارة قصيرة للعنوان الكبير (≤3 كلمات) أو فارغ","env":"dark|snow|sea|interior|desert|city",'
            '"fx":"none|snow|rain|embers|stars","props":[{"k":"' + '|'.join(ICON_KEYS) + '","x":0.5,"y":0.32}],'
            '"card":"وصف الرسم التوضيحي للبطاقة إن كان body=card","cardText":"نص قصير داخل البطاقة أو فارغ",'
            '"actors":[{"id":"a1","x":0.5,"act":"idle|talk|walk|run|shake|cold|bounce|jump|fall|lean|point|handsup|sit|crouch|think"}]}]}\n'
            'المطلوب أن يحاكي المشهد ما يحدث في الجملة حرفياً: مكان الحدث (env وfx)، وأشياء الجملة (props: سيارة، باب، بطارية، ثلج…)، وفعل الشخصية (act). '
            'لا تكرر المشهد نفسه في مقطعين متتاليين، ونوّع عدد الشخصيات (واحدة غالباً) ومواضعها، ولا تضع شخصية لا تظهر في الجملة. '
            'قواعد: عدد المشاهد = عدد المقاطع بنفس الترتيب (i من 0). نوّع body: البطاقة للمعلومات والأرقام والأشياء، actors لما تفعله الشخصيات. '
            'العنوان الكبير للكلمة المفتاحية في الجملة (رقم، زمن، مكان، مفاجأة). act يطابق الانفعال (shake للغضب والخوف، bounce للفرح، fall للسقوط). '
            'x بين 0.2 و0.8. '
            'بنية الفيديو: المشهد 0 هو الهوك (hook=true): أقوى جملة/رقم/سؤال صادم في القصة يُعرض في أول ثانيتين مع shot=close وbig عنوان صادم ≤4 كلمات؛ ثم تصعيد التوتر (أرقام تتناقص، مهل تقترب) ثم ذروة ثم خاتمة مفتوحة، والمشهد الأخير end=true. '
            'مشاهد الحركة (الأهم): لكل مقطع فيه فعل جسدي اجعل body="world" وأعطِ beats = أفعال متتابعة تحاكي الجملة حرفياً (2 إلى 6)، من المفردات: '+'|'.join(SIM_DO)+'. '
            'العناصر objs تُنشأ عند أول ظهور فقط بمعرّف فريد وأنواعها: '+'|'.join(WORLD_OBJ)+' مع ahead = المسافة أمام الشخصية بالوحدات (500 إلى 1500)، وتُعاد الإشارة لها بمعرّفها في المقاطع التالية ولا تُنشأ ثانية. '
            'شكل beat: {"do":"enter","who":"a1","obj":"car1"} أو {"do":"drive","who":"a1","obj":"car1","obj2":"house1"} (obj2 وجهة) أو {"do":"walk","by":600} (مسافة نسبية، سالب لليسار) أو {"do":"time","to":0.75} (0 فجر، 0.25 ظهر، 0.5 غروب، 0.75 ليل) وأضف "shot":"insert" لتقريب الكاميرا على فعل مهم (حفر، فتح باب). '
            'منطق متصل: من في السيارة يجب أن ينزل (exit) قبل أن يمشي أو يحفر؛ الدخول للبيت enter؛ النزول للقبو descend ثم ascend؛ القارب board ثم sail؛ تغيّر الزمن بـ time. env مكان المشهد واحد من: '+'|'.join(ENV_OK)+'. '
            'استعمل info كلما ذُكر رقم أو زمن أو مسافة أو حرارة أو نسبة (clock للمهلة، battery للنسبة، thermo للحرارة، map للمسافة، bar/line للمقارنة، counter لرقم صادم، check لقائمة) مع قيمة دقيقة من النص. '
            'نوّع اللقطات shot (عام للوحدة، قريب للانفعال، منخفضة للتهديد) ولا تكرر نفس اللقطة مرتين متتاليتين. act يطابق الفعل: walk يمشي، sit يجلس، point يشير، cold يرتجف من البرد، crouch يختبئ، handsup يرفع يديه، think يفكر، talk يتحدث. ' + (('الأسلوب: ' + req.style) if req.style else '') +
            (('\nسياق القصة: ' + req.context) if req.context else '') + (('\nانفعالات المقاطع بالترتيب: ' + json.dumps(req.emotions, ensure_ascii=False)) if req.emotions else '') +
            (('\nعناصر موجودة من مقاطع سابقة (أعد استعمال معرّفاتها): ' + json.dumps(req.objs, ensure_ascii=False)[:800]) if req.objs else '') + (('\nالشخصيات المعتمدة (استعملها كما هي بنفس المعرّفات ولا تُرجع actors جديدة): ' + known) if known else ''))
    data = llm_json(sysm, user, 6000, 0.6)
    if not isinstance(data, dict):
        raise HTTPException(502, 'رجع النموذج خطة غير مفهومة. جرّب مرة ثانية.')
    hexc = re.compile(r'^#[0-9a-fA-F]{6}$')
    actors = []
    for a in (data.get('actors') or [])[:5]:
        if not isinstance(a, dict):
            continue
        g = lambda k, d: (a.get(k) if isinstance(a.get(k), str) and (hexc.match(a.get(k)) or a.get(k) == 'none') else d)
        actors.append({'id': str(a.get('id') or 'a%d' % (len(actors) + 1))[:12], 'name': str(a.get('name') or '')[:30], 'desc': str(a.get('desc') or '')[:120],
                       'jacket': g('jacket', '#b54a3a'), 'pants': g('pants', '#2b3a4a'), 'hat': g('hat', 'none'), 'skin': g('skin', '#f2d6b8')})
    if req.actors:
        actors = [a for a in req.actors if isinstance(a, dict) and a.get('id')][:5]
    ids = {str(a['id']) for a in actors}
    scenes = {}
    for sc in (data.get('scenes') or []):
        if not isinstance(sc, dict):
            continue
        try:
            i = int(sc.get('i'))
        except (TypeError, ValueError):
            continue
        if not 0 <= i < len(texts):
            continue
        body = sc.get('body') if sc.get('body') in ('actors', 'card', 'none', 'world') else 'actors'
        wobjs, wbeats = [], []
        for d in (sc.get('objs') or [])[:8]:
            if isinstance(d, dict) and d.get('t') in WORLD_OBJ and d.get('id'):
                wobjs.append({'id': re.sub(r'[^A-Za-z0-9_]', '', str(d['id']))[:12] or 'o%d' % len(wobjs), 't': d['t'], 'ahead': max(-2500, min(3000, _num(d.get('ahead'), 600)))})
        for b in (sc.get('beats') or [])[:10]:
            if isinstance(b, dict) and b.get('do') in SIM_DO:
                nb = {'do': b['do']}
                if b.get('who') and str(b['who']) in ids:
                    nb['who'] = str(b['who'])
                for k in ('obj', 'obj2'):
                    if b.get(k):
                        nb[k] = re.sub(r'[^A-Za-z0-9_]', '', str(b[k]))[:12]
                if b.get('by') is not None:
                    nb['by'] = max(-3000, min(3000, _num(b.get('by'), 0)))
                if b.get('to') is not None and b['do'] == 'time':
                    nb['to'] = max(0, min(1, _num(b.get('to'), .3)))
                if b.get('dur') is not None:
                    nb['dur'] = max(.4, min(8, _num(b.get('dur'), 1.5)))
                if b.get('shot') in ('insert', 'wide', 'mid', 'close', 'low'):
                    nb['shot'] = b['shot']
                wbeats.append(nb)
        if body == 'world' and not wbeats:
            body = 'actors'
        acts = []
        for x in (sc.get('actors') or [])[:5]:
            if isinstance(x, dict) and str(x.get('id')) in ids:
                try:
                    xx = max(.1, min(.9, float(x.get('x', .5))))
                except (TypeError, ValueError):
                    xx = .5
                acts.append({'id': str(x['id']), 'x': xx, 'act': x.get('act') if x.get('act') in ACTS else 'idle'})
        inf = sc.get('info') if isinstance(sc.get('info'), dict) and sc['info'].get('kind') in INFO_KINDS else None
        if inf:
            inf = {'kind': inf['kind'], 'value': str(inf.get('value') or '')[:30], 'label': str(inf.get('label') or '')[:30],
                   'data': [_num(v, 0) for v in (inf.get('data') or [])[:6]] if isinstance(inf.get('data'), list) else [],
                   'items': [str(v)[:30] for v in (inf.get('items') or [])[:5]] if isinstance(inf.get('items'), list) else []}
        scenes[i] = {'objs': wobjs, 'beats': wbeats, 'hook': bool(sc.get('hook')), 'end': bool(sc.get('end')), 'shot': sc.get('shot') if sc.get('shot') in ('wide', 'mid', 'close', 'low') else 'mid', 'info': inf, 'body': body, 'big': str(sc.get('big') or '')[:40], 'env': sc.get('env') if sc.get('env') in ENV_OK else 'dark',
                     'fx': sc.get('fx') if sc.get('fx') in ('none', 'snow', 'rain', 'embers', 'stars') else 'none',
                     'props': [{'k': p['k'], 'x': max(.08, min(.92, _num(p.get('x'), .5))), 'y': max(.15, min(.6, _num(p.get('y'), .32)))} for p in (sc.get('props') or [])[:3] if isinstance(p, dict) and p.get('k') in ICON_KEYS],
                     'card': str(sc.get('card') or '')[:200], 'cardText': str(sc.get('cardText') or '')[:40], 'actors': acts}
    return {'ok': True, 'actors': actors, 'tod': max(0, min(1, _num(data.get('tod'), .3))), 'scenes': [scenes.get(i) for i in range(len(texts))]}


class ImageRequest(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    style: str = Field(default='', max_length=300)
    context: str = Field(default='', max_length=600)
    prompt: str = Field(default='', max_length=900)
    seed: int = 0


DEFAULT_IMG_STYLE = ('2D animated cartoon illustration, painterly textured background, dramatic cinematic lighting, '
                     'faceless black round-head stickman character with thin round glasses, vertical 9:16 composition, no text, no watermark')


def _http_bytes(url: str, timeout: int = 90):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 live-studio'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), (r.headers.get('Content-Type') or '')


def _img_gemini(prompt: str):
    import base64
    models = [m.strip() for m in os.getenv('GEMINI_IMAGE_MODELS', 'gemini-2.5-flash-image,gemini-2.0-flash-preview-image-generation').split(',') if m.strip()]
    err = ''
    for model in models:
        try:
            body = {'contents': [{'parts': [{'text': prompt}]}], 'generationConfig': {'responseModalities': ['IMAGE', 'TEXT']}}
            data = _post_json(f'{GEMINI_BASE}/models/{model}:generateContent', {'x-goog-api-key': gemini_key()}, body, 110)
            for c in (data.get('candidates') or []):
                for p in ((c.get('content') or {}).get('parts') or []):
                    d = p.get('inlineData') or p.get('inline_data')
                    if d and d.get('data'):
                        return 'data:%s;base64,%s' % (d.get('mimeType') or d.get('mime_type') or 'image/png', d['data']), 'gemini:' + model
            err = 'no image in response'
        except Exception as e:  # noqa: BLE001
            err = str(e)[:160]
    raise RuntimeError('gemini: ' + err)


def _img_pollinations(prompt: str, seed: int):
    import base64
    from urllib.parse import quote
    url = 'https://image.pollinations.ai/prompt/%s?width=720&height=1280&nologo=true&model=flux&seed=%d' % (quote(prompt[:900]), seed)
    raw, ct = _http_bytes(url, 100)
    if not ct.startswith('image/') or len(raw) < 2000:
        raise RuntimeError('pollinations: not an image')
    return 'data:%s;base64,%s' % (ct.split(';')[0], base64.b64encode(raw).decode()), 'pollinations'


@app.post('/api/anim/image')
def anim_image(req: ImageRequest):
    style = req.style.strip() or DEFAULT_IMG_STYLE
    prompt = req.prompt.strip()
    if not prompt:
        try:
            prompt = call_llm('You write one concise English image-generation prompt (max 60 words) describing a single vivid cinematic frame for a vertical animated short. '
                              'Describe the exact moment, setting, lighting, camera angle and the character action. No text in the image. Output only the prompt.',
                              'Arabic sentence: ' + req.text + (('\nStory context: ' + req.context) if req.context else ''), 300, 0.6).strip().strip('"')
        except Exception:  # noqa: BLE001
            prompt = 'a dramatic scene: ' + req.text
    full = prompt + '. Style: ' + style
    errs = []
    for fn in (lambda: _img_gemini(full), lambda: _img_pollinations(full, req.seed or int(time.time()) % 100000)):
        try:
            img, prov = fn()
            return {'ok': True, 'image': img, 'provider': prov, 'prompt': prompt}
        except Exception as e:  # noqa: BLE001
            errs.append(str(e)[:140])
    raise HTTPException(502, 'تعذّر توليد الصورة: ' + ' | '.join(errs))


@app.get('/')
def home():
    return FileResponse(FRONTEND / 'index.html', headers={'Cache-Control': 'no-cache'})


app.mount('/', StaticFiles(directory=str(FRONTEND)), name='frontend')
