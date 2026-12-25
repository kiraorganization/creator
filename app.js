/* KIRA Creator — core: state, script engine, rendering, storage */
'use strict';

const KC = {
  state: {
    project: null,
    playing: -1,
    voices: [],
    settings: { voiceURI: '', rate: 1, pitch: 1 },
    salt: 0
  }
};

const STORE_KEY = 'kira-creator-projects-v1';
const SETTINGS_KEY = 'kira-creator-settings-v1';

/* ---------------- helpers ---------------- */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function toast(msg, kind) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show' + (kind ? ' ' + kind : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.className = 'toast'; }, 3600);
}

function wordsOf(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean);
}

function secondsOf(text) {
  return Math.round(wordsOf(text).length / 2.4);
}

/* ---------------- script engine ---------------- */
const VISUALS = {
  hook: ['لقطة قريبة سريعة مع نص كبير في نص الشاشة', 'مونتاج سريع من ٣ لقطات مع صوت انتقال', 'لقطة واسعة مع تعتيم تدريجي ونص بارز'],
  start: ['مشهد تعريفي هادي، كاميرا ثابتة، إضاءة دافئة', 'لقطة تتبع للشخصية داخل المكان', 'رسم توضيحي بسيط يظهر على الشاشة'],
  turn: ['قطع مفاجئ مع تغيّر في الموسيقى', 'لقطة من زاوية مختلفة، ألوان أبرد', 'تكبير بطيء على التفصيل المهم'],
  peak: ['مونتاج سريع ٤ لقطات متتابعة', 'لقطة درامية قريبة مع موسيقى تعلو', 'حركة كاميرا دائرية حول الموضوع'],
  lesson: ['عودة للكاميرا المباشرة، إيقاع أهدأ', 'نص مقتبس يظهر كلمة كلمة', 'لقطة ثابتة مع خلفية بسيطة'],
  outro: ['نص الدعوة على الشاشة مع زر متابعة', 'لقطة ختامية واسعة ثم شعار القناة', 'شاشة نهاية مع اقتراح الفيديو التالي'],
  problem: ['لقطة توضح الفوضى أو المشكلة', 'أيقونة تحذير مع نص قصير', 'مقارنة قبل/بعد على الشاشة'],
  idea: ['رسم توضيحي للمفهوم الأساسي', 'نص المفهوم يظهر وسط الشاشة', 'لقطة مساعدة تشرح الفكرة'],
  example: ['مثال عملي على الشاشة خطوة بخطوة', 'تسجيل شاشة قصير', 'لقطة واقعية للمثال'],
  steps: ['قائمة مرقّمة تظهر نقطة بنقطة', 'لقطة لكل خطوة مع نص قصير', 'شاشة مقسّمة: الخطوة + النتيجة'],
  summary: ['ملخص في ٣ أسطر على الشاشة', 'إعادة سريعة لأهم لقطة', 'نص الخلاصة مع موسيقى هادية'],
  pain: ['لقطة قريبة للوجه مع إضاءة خفيفة', 'مشهد صامت مع نص ثقيل', 'لقطة بطيئة في مكان ضيق'],
  truth: ['نص الحقيقة يظهر وسط الشاشة', 'لقطة مباشرة للكاميرا بدون موسيقى', 'مقارنة بين الاعتقاد والحقيقة'],
  proof: ['أرقام أو نتائج على الشاشة', 'قصة قصيرة في ٣ لقطات', 'لقطة دليل واقعية'],
  call: ['نص الدعوة كبير وواضح', 'لقطة مباشرة مع إشارة للأسفل', 'شاشة نهاية بسيطة']
};

const ROLES = {
  story: [
    { key: 'hook', name: 'الخطاف', w: 1 },
    { key: 'start', name: 'البداية', w: 1.4 },
    { key: 'turn', name: 'التحول', w: 1.4 },
    { key: 'peak', name: 'الذروة', w: 1.3 },
    { key: 'lesson', name: 'الدرس', w: 1.2 },
    { key: 'outro', name: 'الخاتمة', w: 0.8 }
  ],
  explainer: [
    { key: 'hook', name: 'الخطاف', w: 1 },
    { key: 'problem', name: 'المشكلة', w: 1.3 },
    { key: 'idea', name: 'الفكرة الأساسية', w: 1.5 },
    { key: 'example', name: 'مثال', w: 1.3 },
    { key: 'steps', name: 'خطوات عملية', w: 1.4 },
    { key: 'summary', name: 'الخلاصة', w: 0.9 }
  ],
  list: [
    { key: 'hook', name: 'الخطاف', w: 1 },
    { key: 'start', name: 'مقدمة', w: 0.8 },
    { key: 'idea', name: 'النقطة الأولى', w: 1 },
    { key: 'example', name: 'النقطة الثانية', w: 1 },
    { key: 'steps', name: 'النقطة الثالثة', w: 1 },
    { key: 'lesson', name: 'نصيحة أخيرة', w: 0.9 },
    { key: 'outro', name: 'الخاتمة', w: 0.7 }
  ],
  motivation: [
    { key: 'hook', name: 'الخطاف', w: 1 },
    { key: 'pain', name: 'الألم', w: 1.2 },
    { key: 'truth', name: 'الحقيقة', w: 1.4 },
    { key: 'proof', name: 'الدليل', w: 1.2 },
    { key: 'call', name: 'الدعوة', w: 0.9 }
  ]
};

const LINES = {
  hook: {
    hype: [
      'تخيّل الموقف ده: {t}. ثواني بس، وهتعرف ليه الحكاية دي بتغيّر نظرتك لحاجات بتاخدها كمسلّمة.',
      'قبل ما تكمل، اسمع الجملة دي: {t}. الحكاية كلها هتتقلب في أقل من دقيقة.'
    ],
    calm: [
      'خلّينا نبدأ بهدوء: {t}. وفي الدقايق الجاية هنفهم الحكاية خطوة بخطوة.',
      'في الغالب سمعت عن {t}. النهارده هنشوف الجزء اللي محدش بيقوله.'
    ],
    teach: [
      'في الفيديو ده هنجاوب سؤال واحد: {t}. والإجابة أبسط مما تتخيّل.',
      'خد دقيقة واحدة، وهتفهم {t} من غير تعقيد ولا كلام زيادة.'
    ],
    fun: [
      'طيب، {t}؟ الحكاية دي فيها حاجة غريبة، وخلّيني أوريك.',
      'مش هطول عليك: {t}، وفي الآخر هتقول «ليه محدش قالّي كده قبل كده؟»'
    ]
  },
  start: [
    'البداية كانت بسيطة: {t}. مفيش خطط كبيرة، ولا حد كان متوقع اللي جاي.',
    'خلّينا نرجع خطوة لورا. {t}، وكل حاجة كانت لسه عادية.',
    'أول ما بدأ الموضوع، كان شكل {t} مجرد فكرة عادية.'
  ],
  turn: [
    'وبعدين حصل التحول. اللي كان عادي بقى مختلف، والتفاصيل بدأت تتجمع في صورة أوضح.',
    'هنا بقى الجزء المهم: في حاجة اتغيرت، وخلّت كل اللي فات يبقى له معنى تاني.',
    'وفي نص الطريق، ظهرت العقبة اللي محدش حسب لها.'
  ],
  peak: [
    'وفي الذروة، كل حاجة وقفت على نقطة واحدة. إما تكمل، أو ترجع تاني من الأول.',
    'أصعب لحظة كانت هنا. وقتها فهمنا إن الموضوع مش عن الحظ، قد ما هو عن قرار.',
    'لحظة الحسم: اللي كان مستخبي في الهدوم بقى واضح تمامًا.'
  ],
  lesson: [
    'الدرس بسيط: الفرق بين اللي بيوصل واللي بيقف مش في البداية، هو في الاستمرار.',
    'اللي فهمته من الحكاية دي إن التفاصيل الصغيرة هي اللي بتفرق في الآخر.',
    'لو خرجت بحاجة واحدة من الفيديو ده، خلّيها: ابدأ قبل ما تكون جاهز، وعدّل وأنت ماشي.'
  ],
  outro: [
    'لو الحكاية دي عجبتك، اكتب في التعليقات رأيك، واتفرج على الفيديو اللي جنبه.',
    'ده كان {t}. لو حابب جزء تاني، قولّي في التعليقات، واشترك علشان يوصلك الجديد.',
    'وإلى اللقاء في حكاية تانية، قريبة جدًا.'
  ],
  problem: [
    'المشكلة إن أغلب الناس بتتعامل مع {t} بشكل معكوس: بيدوروا على النتيجة قبل السبب.',
    'اللي بيوقف الناس هنا مش نقص المعلومات، هو إنهم بيبدأوا من النهاية.',
    'أول عقبة حقيقية: {t} بتبان سهلة من برّه، ومعقدة أول ما تدخل جوّاها.'
  ],
  idea: [
    'الفكرة الأساسية في سطر واحد: افهم الجزء الصغير الأول، والباقي هيمشي وراه.',
    'القاعدة هنا إنك تفصل بين اللي تعرفه واللي بتتوقعه. الجزء الأول هو اللي بيبني كل حاجة.',
    'اللي بيحصل فعلًا في {t} إن ٢٠٪ من التفاصيل هي اللي بتصنع ٨٠٪ من النتيجة.'
  ],
  example: [
    'مثال سريع يوضّح الفكرة: خد حالة بسيطة، طبّق عليها الخطوات، وشوف الفرق بنفسك.',
    'خلّينا نشوف مثال واقعي. نفس الموقف، بس بترتيب مختلف، والنتيجة اتغيرت تمامًا.',
    'في مثال زي ده، الفرق بين المحاولة الأولى والتانية كان تفصيلة واحدة صغيرة.'
  ],
  steps: [
    'خد الخطوات دي بالترتيب: ابدأ بحاجة واحدة صغيرة، قيس نتيجتها، وبعدين كبّر.',
    'الطريقة العملية: اكتب الهدف، قسّمه لخطوتين، وابدأ الأولى النهارده قبل ما تفكر في التانية.',
    'قاعدة التنفيذ: أقل مجهود، أوضح نتيجة، وأسرع تكرار.'
  ],
  summary: [
    'خلاصة سريعة: افهم الفكرة، طبّق خطوة واحدة، وقيس النتيجة قبل ما تزوّد.',
    'لو هتاخد حاجة واحدة من الفيديو: البساطة والاستمرار أقوى من أي خطة كبيرة.',
    'ده كان {t} في دقيقة. الباقي عليك: خطوة واحدة النهارده.'
  ],
  pain: [
    'الحقيقة اللي محدش بيقولها: أكتر حاجة بتتعبك مش الشغل نفسه، هي إنك مش شايف نتيجة.',
    'كلنا مرينا بفترة حسّينا فيها إن المجهود بيروح هدر، وإن مفيش حد شايف.',
    'الأصعب مش البداية، الأصعب إنك تكمل وإنت مش متأكد إن فيه طريق.'
  ],
  truth: [
    'الحقيقة إن النتيجة مش بتيجي في يوم، لكن بتبدأ في اليوم اللي بتقرر فيه إنك مش هترجع.',
    'اللي بيفرق مش الموهبة، هو عدد المرات اللي رجعت فيها بعد ما وقفت.',
    'مفيش طريقة سريعة. فيه طريقة واحدة: تبدأ، تتحمّل البداية البشعة، وتكمل.'
  ],
  proof: [
    'وأكبر دليل إن ده حقيقي: الناس اللي نجحت في ده كانوا في نفس مكانك، بنفس الأدوات.',
    'شوف حواليك: كل واحد وصل لحاجة، وصلها بمحاولات متكررة مش بضربة حظ.',
    'الأرقام بتقول نفس الكلام: الفرق بيظهر بعد التكرار العشرين، مش الأول.'
  ],
  call: [
    'لو الكلام ده لمسك، اعمل حاجة واحدة النهارده: اكتب هدفك في سطر، وابدأ فيه.',
    'متستناش اللحظة المناسبة. اللحظة المناسبة هي اللي إنت بتصنعها بمحاولة صغيرة.',
    'ابدأ دلوقتي، وارجع للفيديو ده بعد أسبوع وقولّي إيه اللي اتغير.'
  ]
};

function pickLine(pool, seed) {
  if (!pool) return '';
  if (Array.isArray(pool)) return pool[Math.abs(seed) % pool.length];
  return '';
}

function cleanTopic(idea) {
  let t = String(idea || '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^(ماذا لو|ماذا يحدث لو|هل|كيف|لماذا|ايه لو|إيه لو)\s+/i, '');
  // drop a leading label like "شرح:" / "فكرة:" so the topic is the actual subject
  t = t.replace(/^(شرح|فكرة|موضوع|فيديو|محتوى|عن)\s*[:：-]\s*/i, '');
  // cut at the first clause break so the topic stays short and quotable
  const parts = t.split(/[.؟!،:؛]/).map(x => x.trim()).filter(Boolean);
  if (parts.length) {
    t = wordsOf(parts[0]).length >= 3 ? parts[0] : (parts[1] || parts[0]);
  }
  let w = wordsOf(t);
  if (w.length > 9) t = w.slice(0, 9).join(' ');
  t = t.replace(/[.؟!،:؛]+$/g, '').trim();
  return t || 'الفكرة اللي في دماغك';
}

function splitSentences(idea) {
  return String(idea || '')
    .split(/[.!؟?\n]+|،\s*(?=و\s)/)
    .map(s => s.replace(/^[\s،-]+/, '').trim())
    .filter(s => wordsOf(s).length >= 4);
}

function tidy(line) {
  let t = String(line || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  if (!/[.!؟…]$/.test(t)) t += '.';
  return t;
}

function onScreenFrom(text) {
  const clauses = String(text || '').split(/[،.:؟!\n]+/).map(x => x.trim()).filter(x => wordsOf(x).length >= 3);
  let best = clauses.sort((a, b) => wordsOf(b).length - wordsOf(a).length)[0] || wordsOf(text).slice(0, 5).join(' ');
  const w = wordsOf(best);
  if (w.length > 7) best = w.slice(0, 7).join(' ');
  return best;
}

function generateScript(idea, type, tone, duration, audience, salt) {
  salt = salt || 0;
  const topic = cleanTopic(idea);
  const beats = ROLES[type] || ROLES.story;
  const sentences = splitSentences(idea);
  const budgetWords = Math.round(Number(duration || 60) * 2.4);
  const totalWeight = beats.reduce((a, b) => a + b.w, 0);
  const aud = (audience || '').trim();
  const usedLines = new Set();

  // the user's own sentences feed the middle beats, so the draft stays about their idea
  const pool = sentences.slice(1).filter(s => wordsOf(s).length >= 4);

  function linesFor(key) {
    if (key === 'hook') return LINES.hook[tone] || LINES.hook.hype;
    return LINES[key] || null;
  }

  function templateFor(key, seed) {
    const lines = linesFor(key);
    if (!lines) return '';
    for (let k = 0; k < lines.length; k++) {
      const line = lines[(Math.abs(seed) + k) % lines.length];
      if (!usedLines.has(line)) { usedLines.add(line); return String(line).replace(/\{t\}/g, topic); }
    }
    return String(lines[Math.abs(seed) % lines.length]).replace(/\{t\}/g, topic);
  }

  const scenes = beats.map((beat, i) => {
    const seed = salt + i * 7 + topic.length;
    const isHook = i === 0;
    const isLast = i === beats.length - 1;
    const targetWords = Math.max(8, Math.round(budgetWords * (beat.w / totalWeight)));
    let narration = '';

    if (isHook) {
      narration = templateFor('hook', seed);
    } else if (pool.length && !isLast) {
      narration = tidy(pool.shift());
    } else if (pool.length && isLast) {
      narration = tidy(pool.shift()) + ' ' + templateFor(beat.key, seed);
    } else {
      narration = templateFor(beat.key, seed);
    }

    // keep the scene close to its share of the duration, without stuffing it
    let guard = 0;
    const guardMax = Number(duration || 60) >= 120 ? 4 : 2;
    while (wordsOf(narration).length < targetWords * 0.7 && guard < guardMax) {
      const extra = templateFor(beat.key, seed + 5 + guard);
      if (!extra || narration.includes(extra)) break;
      narration = narration + ' ' + extra;
      guard++;
    }

    if (aud && isHook && !narration.includes(aud)) {
      narration = narration + ' والكلام ده لكل ' + aud + '.';
    }

    return {
      id: uid(),
      role: beat.name,
      key: beat.key,
      narration: tidy(narration),
      onScreen: onScreenFrom(narration),
      visual: pickLine(VISUALS[beat.key] || VISUALS.idea, seed),
      translation: ''
    };
  });

  return scenes;
}

/* ---------------- project ---------------- */
function newProject() {
  return {
    id: uid(),
    title: '',
    idea: '',
    type: 'story',
    tone: 'hype',
    duration: 60,
    audience: '',
    scenes: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function projectTitle(p) {
  if (p.title && p.title.trim()) return p.title.trim();
  const first = wordsOf(p.idea).slice(0, 8).join(' ');
  return first ? first : 'مشروع بدون عنوان';
}

/* ---------------- rendering ---------------- */
function renderScenes() {
  const p = KC.state.project;
  const list = $('#sceneList');
  if (!p || !p.scenes.length) {
    list.innerHTML = '<div class="empty">مفيش مشاهد لسه. اكتب فكرة واضغط «توليد السيناريو والمشاهد».</div>';
    updateStats();
    return;
  }
  list.innerHTML = p.scenes.map((s, i) => `
    <article class="scene${KC.state.playing === i ? ' playing' : ''}" data-i="${i}">
      <div class="scene-top">
        <span class="scene-num">${i + 1}</span>
        <span class="scene-role">${esc(s.role || 'مشهد')}</span>
        <span class="scene-sec">${secondsOf(s.narration)}ث</span>
        <div class="scene-tools">
          <button class="icon-btn" data-act="up" title="أعلى"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
          <button class="icon-btn" data-act="down" title="أسفل"><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>
          <button class="icon-btn" data-act="play" title="قراءة المشهد"><svg viewBox="0 0 24 24"><path d="M7 4l12 8-12 8z"/></svg></button>
          <button class="icon-btn" data-act="del" title="حذف"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg></button>
        </div>
      </div>
      <textarea data-field="narration" rows="3" placeholder="التعليق الصوتي للمشهد">${esc(s.narration)}</textarea>
      <div class="row2">
        <label class="mini">النص على الشاشة
          <input data-field="onScreen" value="${esc(s.onScreen)}" />
        </label>
        <label class="mini">وصف المشهد البصري
          <input data-field="visual" value="${esc(s.visual)}" />
        </label>
      </div>
      <div class="trans-row">
        <label class="mini">الترجمة (اختياري)
          <input data-field="translation" value="${esc(s.translation || '')}" placeholder="English line" dir="ltr" />
        </label>
      </div>
    </article>
  `).join('');
  updateStats();
}

function updateStats() {
  const p = KC.state.project;
  const scenes = p ? p.scenes : [];
  const words = scenes.reduce((a, s) => a + wordsOf(s.narration).length, 0);
  const secs = Math.round(words / 2.4);
  const target = Number(p ? p.duration : 60) || 60;

  $('#sceneCount').textContent = scenes.length;
  $('#statScenes').textContent = scenes.length;
  $('#statWords').textContent = words;
  $('#statDur').textContent = secs;

  const pct = clamp(Math.round((secs / target) * 100), 0, 100);
  const meter = $('#durMeter');
  meter.style.width = pct + '%';
  meter.classList.toggle('over', secs > target * 1.15);

  let hint = 'المدة التقديرية ' + secs + ' ثانية مقابل هدف ' + target + ' ثانية.';
  if (secs > target * 1.15) hint += ' أطول من الهدف: اختصر سطر أو اتنين.';
  else if (secs < target * 0.75) hint += ' أقصر من الهدف: زوّد تفصيلة أو مشهد.';
  else hint += ' داخل المدى المناسب.';
  $('#durHint').textContent = hint;

  // stepper state
  $$('#stepper .step').forEach((el, i) => {
    el.classList.toggle('done', i < (scenes.length ? 3 : 0) && i !== 2);
    el.classList.toggle('active', i === (scenes.length ? 1 : 0));
  });
}

/* ---------------- storage ---------------- */
function loadProjects() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function saveProjects(arr) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(arr)); return true; }
  catch (e) { toast('تعذّر الحفظ: مساحة المتصفح ممتلئة', 'err'); return false; }
}

function saveCurrent() {
  const p = KC.state.project;
  if (!p || !p.scenes.length) { toast('مفيش سيناريو للحفظ لسه', 'err'); return; }
  p.updatedAt = Date.now();
  if (!p.title) p.title = projectTitle(p);
  const arr = loadProjects();
  const i = arr.findIndex(x => x.id === p.id);
  if (i >= 0) arr[i] = p; else arr.unshift(p);
  if (saveProjects(arr)) {
    renderProjects();
    toast('تم الحفظ في مشاريعك', 'ok');
  }
}

function renderProjects() {
  const arr = loadProjects();
  $('#projectsCount').textContent = arr.length;
  const box = $('#projectsList');
  if (!arr.length) {
    box.innerHTML = '<div class="empty">مفيش مشاريع محفوظة. اعمل سيناريو واضغط «حفظ».</div>';
    return;
  }
  box.innerHTML = arr.map(p => `
    <div class="project-card" data-id="${esc(p.id)}">
      <h3>${esc(projectTitle(p))}</h3>
      <div class="meta">${p.scenes ? p.scenes.length : 0} مشهد · ${new Date(p.updatedAt || Date.now()).toLocaleDateString('ar-EG')}</div>
      <div class="acts">
        <button class="btn ghost small" data-pact="open">فتح</button>
        <button class="btn ghost small" data-pact="json">JSON</button>
        <button class="btn ghost small" data-pact="del">حذف</button>
      </div>
    </div>
  `).join('');
}
/* KIRA Creator — voice, translation, export, teleprompter, wiring */
'use strict';

/* ---------------- speech ---------------- */
const Speech = {
  synth: window.speechSynthesis || null,
  utt: null,
  queue: [],
  cursor: 0,
  running: false,

  available() { return !!this.synth; },

  loadVoices() {
    if (!this.synth) return [];
    const v = this.synth.getVoices() || [];
    KC.state.voices = v;
    return v;
  },

  pickVoice() {
    const list = KC.state.voices;
    if (!list.length) return null;
    const saved = KC.state.settings.voiceURI;
    let v = list.find(x => x.voiceURI === saved);
    if (v) return v;
    const ar = list.filter(x => (x.lang || '').toLowerCase().startsWith('ar'));
    if (ar.length) return ar[0];
    return list.find(x => (x.lang || '').toLowerCase().startsWith('en')) || list[0];
  },

  speakText(text, onEnd, onError) {
    if (!this.synth) { onError && onError('no-synth'); return; }
    const clean = String(text || '').trim();
    if (!clean) { onEnd && onEnd(); return; }
    try { this.synth.cancel(); } catch (e) {}
    const u = new SpeechSynthesisUtterance(clean);
    const v = this.pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = KC.state.settings.rate;
    u.pitch = KC.state.settings.pitch;
    u.onend = () => { onEnd && onEnd(); };
    u.onerror = (e) => { onError && onError(e && e.error ? e.error : 'error'); };
    this.utt = u;
    try { this.synth.speak(u); } catch (e) { onError && onError('speak-failed'); }
  },

  speakScene(i) {
    const p = KC.state.project;
    if (!p || !p.scenes[i]) return;
    KC.state.playing = i;
    renderScenes();
    const scenes = p.scenes;
    const go = (idx) => {
      if (idx >= scenes.length) { this.stopAll(); return; }
      KC.state.playing = idx;
      renderScenes();
      this.speakText(scenes[idx].narration,
        () => go(idx + 1),
        (err) => {
          this.stopAll();
          if (err === 'not-allowed' || err === 'no-synth' || err === 'synthesis-failed' || err === 'speak-failed') {
            toast('المتصفح مش قادر يشغّل النطق. جرّب تفعيل صوت الجهاز أو استخدم وضع الملقّن.', 'err');
          }
        });
    };
    go(i);
  },

  stopAll() {
    this.running = false;
    KC.state.playing = -1;
    if (this.synth) { try { this.synth.cancel(); } catch (e) {} }
    renderScenes();
  },

  pause() {
    if (this.synth && this.synth.speaking && !this.synth.paused) {
      this.synth.pause();
      toast('تم الإيقاف المؤقت', 'ok');
      return;
    }
    if (this.synth && this.synth.paused) { this.synth.resume(); toast('تم الاستئناف', 'ok'); }
  }
};

function renderVoicePanel() {
  const voices = KC.state.voices;
  const sel = $('#voiceSelect');
  const status = $('#voiceStatus');
  if (!voices.length) {
    sel.innerHTML = '<option value="">مفيش أصوات متاحة</option>';
    status.textContent = 'المتصفح ده مبيوفّرش أصوات نطق مثبّتة. التعليق الصوتي هيتعطّل، لكن السيناريو والتصدير شغالين، ووضع الملقّن بيتسجّل بصوتك.';
    status.style.color = 'var(--warn)';
    return;
  }
  const ar = voices.filter(v => (v.lang || '').toLowerCase().startsWith('ar'));
  const rest = voices.filter(v => !(v.lang || '').toLowerCase().startsWith('ar'));
  const opts = [];
  if (ar.length) opts.push('<optgroup label="أصوات عربية">' + ar.map(v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} — ${esc(v.lang)}</option>`).join('') + '</optgroup>');
  opts.push('<optgroup label="أصوات أخرى">' + rest.map(v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} — ${esc(v.lang)}</option>`).join('') + '</optgroup>');
  sel.innerHTML = opts.join('');
  const chosen = Speech.pickVoice();
  if (chosen) { sel.value = chosen.voiceURI; KC.state.settings.voiceURI = chosen.voiceURI; }
  status.textContent = ar.length
    ? `متاح ${voices.length} صوت، منهم ${ar.length} عربي.`
    : `متاح ${voices.length} صوت، مفيش صوت عربي مثبّت — النطق هيكون بالصوت الافتراضي.`;
  status.style.color = ar.length ? 'var(--ok)' : 'var(--warn)';
}

/* ---------------- translation ---------------- */
async function translateOne(text) {
  const q = encodeURIComponent(text);
  const url = `https://api.mymemory.translated.net/get?q=${q}&langpair=ar|en`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  const out = data && data.responseData && data.responseData.translatedText;
  if (!out) throw new Error('empty');
  if (/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(out)) throw new Error('limit');
  return out;
}

async function translateAll() {
  const p = KC.state.project;
  if (!p || !p.scenes.length) { toast('مفيش مشاهد للترجمة', 'err'); return; }
  const btn = $('#btnTranslate');
  btn.disabled = true;
  let ok = 0, fail = 0;
  for (let i = 0; i < p.scenes.length; i++) {
    $('#transHint').textContent = `بترجم المشهد ${i + 1} من ${p.scenes.length}…`;
    try {
      const en = await translateOne(p.scenes[i].narration);
      p.scenes[i].translation = en;
      ok++;
      renderScenes();
    } catch (e) {
      fail++;
    }
    await new Promise(r => setTimeout(r, 250));
  }
  btn.disabled = false;
  $('#transHint').textContent = `تم ترجمة ${ok} مشهد${fail ? `، وفشل ${fail} (ممكن بسبب حد الخدمة المجانية)` : ''}. راجع الترجمة قبل النشر.`;
  toast(fail ? 'تمت الترجمة جزئيًا' : 'تمت ترجمة كل المشاهد', fail ? 'err' : 'ok');
}

/* ---------------- export ---------------- */
function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec));
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${ss},000`;
}

function sceneTimeline(p) {
  let t = 0;
  return p.scenes.map(s => {
    const dur = Math.max(2, secondsOf(s.narration));
    const row = { start: t, end: t + dur, dur };
    t += dur;
    return row;
  });
}

function exportTxt() {
  const p = KC.state.project;
  if (!p || !p.scenes.length) return toast('مفيش سيناريو', 'err');
  const lines = [];
  lines.push('KIRA Creator — ' + projectTitle(p));
  lines.push('الفكرة: ' + p.idea);
  lines.push('النوع: ' + p.type + ' · النبرة: ' + p.tone + ' · المدة المستهدفة: ' + p.duration + ' ثانية');
  lines.push('');
  p.scenes.forEach((s, i) => {
    lines.push(`المشهد ${i + 1} — ${s.role} (${secondsOf(s.narration)}ث)`);
    lines.push('التعليق: ' + s.narration);
    lines.push('على الشاشة: ' + (s.onScreen || '—'));
    lines.push('بصريًا: ' + (s.visual || '—'));
    if (s.translation) lines.push('EN: ' + s.translation);
    lines.push('');
  });
  download(slug(p) + '.txt', lines.join('\n'));
  toast('تم تنزيل السيناريو', 'ok');
}

function exportSrt(bilingual) {
  const p = KC.state.project;
  if (!p || !p.scenes.length) return toast('مفيش سيناريو', 'err');
  const tl = sceneTimeline(p);
  const out = p.scenes.map((s, i) => {
    let text = s.narration;
    if (bilingual && s.translation) text = s.narration + '\n' + s.translation;
    else if (bilingual && !s.translation) text = s.narration;
    return `${i + 1}\n${fmtTime(tl[i].start)} --> ${fmtTime(tl[i].end)}\n${text}\n`;
  }).join('\n');
  download(slug(p) + (bilingual ? '-bilingual.srt' : '.srt'), out, 'application/x-subrip;charset=utf-8');
  toast('تم تنزيل ملف الترجمة SRT', 'ok');
}

function exportJson() {
  const p = KC.state.project;
  if (!p) return toast('مفيش مشروع', 'err');
  download(slug(p) + '.json', JSON.stringify(p, null, 2), 'application/json;charset=utf-8');
  toast('تم تنزيل مشروع JSON', 'ok');
}

function exportHtml() {
  const p = KC.state.project;
  if (!p || !p.scenes.length) return toast('مفيش سيناريو', 'err');
  const cards = p.scenes.map((s, i) => `
    <article>
      <div class="n">${i + 1} · ${esc(s.role)} · ${secondsOf(s.narration)}ث</div>
      <p class="say">${esc(s.narration)}</p>
      <p class="meta"><b>على الشاشة:</b> ${esc(s.onScreen || '—')}</p>
      <p class="meta"><b>بصريًا:</b> ${esc(s.visual || '—')}</p>
      ${s.translation ? `<p class="meta en">${esc(s.translation)}</p>` : ''}
    </article>`).join('');
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${esc(projectTitle(p))} — لوحة مشاهد</title>
<style>
body{background:#0b0a12;color:#efeaff;font-family:system-ui,Tahoma,sans-serif;margin:0;padding:32px}
h1{font-size:22px;margin:0 0 6px}
.sub{color:#a79fc4;font-size:13px;margin:0 0 24px}
main{display:grid;gap:14px;max-width:900px}
article{background:#16131f;border:1px solid #2a2438;border-radius:14px;padding:16px}
.n{color:#a78bfa;font-size:12px;margin-bottom:8px}
.say{font-size:17px;line-height:1.8;margin:0 0 10px}
.meta{color:#a79fc4;font-size:12.5px;margin:3px 0}
.en{color:#7b739a;direction:ltr;text-align:left}
</style></head><body>
<h1>${esc(projectTitle(p))}</h1>
<p class="sub">${esc(p.idea)}</p>
<main>${cards}</main></body></html>`;
  download(slug(p) + '-storyboard.html', html, 'text/html;charset=utf-8');
  toast('تم تنزيل لوحة المشاهد', 'ok');
}

function slug(p) {
  const t = projectTitle(p).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return t.slice(0, 40) || 'kira-creator';
}

async function copyScript() {
  const p = KC.state.project;
  if (!p || !p.scenes.length) return toast('مفيش سيناريو', 'err');
  const text = p.scenes.map((s, i) => `${i + 1}. ${s.narration}`).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    toast('تم نسخ السيناريو', 'ok');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
    toast('تم نسخ السيناريو', 'ok');
  }
}

/* ---------------- teleprompter ---------------- */
const Prompt = {
  i: 0,
  open() {
    const p = KC.state.project;
    if (!p || !p.scenes.length) return toast('مفيش مشاهد', 'err');
    this.i = 0; this.render();
    $('#promptMode').classList.remove('hidden');
  },
  close() { $('#promptMode').classList.add('hidden'); Speech.stopAll(); },
  render() {
    const p = KC.state.project;
    const s = p.scenes[this.i];
    $('#promptCounter').textContent = `${this.i + 1} / ${p.scenes.length}`;
    $('#promptOnScreen').textContent = s.onScreen || '';
    $('#promptText').textContent = s.narration || '';
    $('#promptVisual').textContent = s.visual || '';
  },
  next() { const p = KC.state.project; if (this.i < p.scenes.length - 1) { this.i++; this.render(); } },
  prev() { if (this.i > 0) { this.i--; this.render(); } },
  speak() {
    const p = KC.state.project;
    const s = p.scenes[this.i];
    Speech.speakText(s.narration, () => {}, (e) => toast('تعذّر النطق: ' + e, 'err'));
  }
};

/* ---------------- wiring ---------------- */
function switchView(view) {
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach(v => v.classList.add('hidden'));
  $('#view-' + view).classList.remove('hidden');
  const titles = {
    studio: ['فكرة جديدة', 'اكتب فكرتك، وKIRA Creator يبني لك سيناريو ومشاهد وتعليق صوتي وملفات تصدير.'],
    projects: ['مشاريعي', 'كل السيناريوهات المحفوظة على هذا الجهاز.'],
    guide: ['دليل الاستخدام', 'خطوات الاستوديو وإيه اللي شغال فعلًا.']
  };
  $('#pageTitle').textContent = titles[view][0];
  $('#pageSub').textContent = titles[view][1];
  if (view === 'projects') renderProjects();
}

function generateFromForm() {
  const idea = $('#ideaInput').value.trim();
  if (wordsOf(idea).length < 3) { toast('اكتب فكرة أطول شوية (٣ كلمات على الأقل)', 'err'); return; }
  const p = KC.state.project;
  p.idea = idea;
  p.type = $('#typeSelect').value;
  p.tone = $('#toneSelect').value;
  p.duration = Number($('#durSelect').value);
  p.audience = $('#audienceInput').value.trim();
  p.title = projectTitle(p);
  p.scenes = generateScript(p.idea, p.type, p.tone, p.duration, p.audience, KC.state.salt);
  p.updatedAt = Date.now();
  $('#studioGrid').classList.remove('hidden');
  $('#ideaPanel').classList.add('hidden');
  renderScenes();
  $('#genHint').textContent = '';
  toast('تم توليد ' + p.scenes.length + ' مشهد', 'ok');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openProject(p) {
  KC.state.project = p;
  $('#ideaInput').value = p.idea || '';
  $('#typeSelect').value = p.type || 'story';
  $('#toneSelect').value = p.tone || 'hype';
  $('#durSelect').value = String(p.duration || 60);
  $('#audienceInput').value = p.audience || '';
  if (p.scenes && p.scenes.length) {
    $('#studioGrid').classList.remove('hidden');
    $('#ideaPanel').classList.add('hidden');
  } else {
    $('#studioGrid').classList.add('hidden');
    $('#ideaPanel').classList.remove('hidden');
  }
  renderScenes();
  switchView('studio');
}

function addScene() {
  const p = KC.state.project;
  p.scenes.push({ id: uid(), role: 'مشهد جديد', key: 'idea', narration: '', onScreen: '', visual: '', translation: '' });
  renderScenes();
}

function moveScene(i, dir) {
  const p = KC.state.project;
  const j = i + dir;
  if (j < 0 || j >= p.scenes.length) return;
  const tmp = p.scenes[i]; p.scenes[i] = p.scenes[j]; p.scenes[j] = tmp;
  renderScenes();
}

function init() {
  KC.state.project = newProject();

  // settings
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (s) KC.state.settings = Object.assign(KC.state.settings, s);
  } catch (e) {}
  $('#rateRange').value = KC.state.settings.rate;
  $('#pitchRange').value = KC.state.settings.pitch;
  $('#rateVal').textContent = Number(KC.state.settings.rate).toFixed(2) + '×';
  $('#pitchVal').textContent = Number(KC.state.settings.pitch).toFixed(2);

  // voices
  if (Speech.available()) {
    renderVoicePanel();
    Speech.loadVoices(); renderVoicePanel();
    window.speechSynthesis.onvoiceschanged = () => { Speech.loadVoices(); renderVoicePanel(); };
    setTimeout(() => { Speech.loadVoices(); renderVoicePanel(); }, 600);
  } else {
    $('#voiceStatus').textContent = 'المتصفح ده مبيوفّرش نطق. السيناريو والتصدير شغالين.';
    $('#voiceStatus').style.color = 'var(--warn)';
  }

  // nav
  $$('.nav-item').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));

  // idea
  $('#btnGenerate').addEventListener('click', generateFromForm);
  $('#btnRegen').addEventListener('click', () => { KC.state.salt += 13; generateFromForm(); });
  $('#btnExample').addEventListener('click', () => {
    $('#ideaInput').value = 'ماذا لو رجعت بالزمن إلى عصر الفراعنة؟ هشوف كيف بنوا الأهرامات بأدوات بسيطة، وأعيش يوم كامل مع صانع أحجار، وأرجع بدرس واحد عن الوقت والبناء.';
    $('#audienceInput').value = 'شباب مهتم بمحتوى التاريخ القصير';
    $('#genHint').textContent = 'المثال جاهز — اضغط توليد.';
  });
  $('#btnAddScene').addEventListener('click', addScene);
  $('#btnSave').addEventListener('click', saveCurrent);
  $('#btnNew').addEventListener('click', () => {
    Speech.stopAll();
    KC.state.project = newProject();
    $('#ideaInput').value = ''; $('#audienceInput').value = '';
    $('#studioGrid').classList.add('hidden');
    $('#ideaPanel').classList.remove('hidden');
    renderScenes();
    switchView('studio');
  });

  // scenes (event delegation)
  $('#sceneList').addEventListener('input', (e) => {
    const card = e.target.closest('.scene');
    if (!card) return;
    const i = Number(card.dataset.i);
    const field = e.target.dataset.field;
    if (!field) return;
    KC.state.project.scenes[i][field] = e.target.value;
    if (field === 'narration') {
      const sec = card.querySelector('.scene-sec');
      if (sec) sec.textContent = secondsOf(e.target.value) + 'ث';
      updateStats();
    }
  });
  $('#sceneList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const i = Number(btn.closest('.scene').dataset.i);
    const act = btn.dataset.act;
    if (act === 'up') moveScene(i, -1);
    if (act === 'down') moveScene(i, 1);
    if (act === 'del') {
      KC.state.project.scenes.splice(i, 1);
      renderScenes();
    }
    if (act === 'play') Speech.speakScene(i);
  });

  // voice
  $('#voiceSelect').addEventListener('change', (e) => {
    KC.state.settings.voiceURI = e.target.value;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(KC.state.settings));
  });
  $('#rateRange').addEventListener('input', (e) => {
    KC.state.settings.rate = Number(e.target.value);
    $('#rateVal').textContent = Number(e.target.value).toFixed(2) + '×';
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(KC.state.settings));
  });
  $('#pitchRange').addEventListener('input', (e) => {
    KC.state.settings.pitch = Number(e.target.value);
    $('#pitchVal').textContent = Number(e.target.value).toFixed(2);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(KC.state.settings));
  });
  $('#btnPlayAll').addEventListener('click', () => {
    const p = KC.state.project;
    if (!p || !p.scenes.length) return toast('مفيش مشاهد', 'err');
    Speech.speakScene(0);
  });
  $('#btnPause').addEventListener('click', () => Speech.pause());
  $('#btnStop').addEventListener('click', () => Speech.stopAll());
  $('#btnPrompt').addEventListener('click', () => Prompt.open());
  $('#promptClose').addEventListener('click', () => Prompt.close());
  $('#promptNext').addEventListener('click', () => Prompt.next());
  $('#promptPrev').addEventListener('click', () => Prompt.prev());
  $('#promptSpeak').addEventListener('click', () => Prompt.speak());

  // translation
  $('#btnTranslate').addEventListener('click', translateAll);
  $('#btnClearTrans').addEventListener('click', () => {
    KC.state.project.scenes.forEach(s => s.translation = '');
    $('#transHint').textContent = 'تم مسح الترجمة.';
    renderScenes();
  });

  // export
  $$('[data-export]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.export;
    if (k === 'txt') exportTxt();
    if (k === 'srt') exportSrt(false);
    if (k === 'srtbi') exportSrt(true);
    if (k === 'json') exportJson();
    if (k === 'html') exportHtml();
    if (k === 'copy') copyScript();
  }));

  // projects
  $('#projectsList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pact]');
    if (!btn) return;
    const id = btn.closest('.project-card').dataset.id;
    const arr = loadProjects();
    const p = arr.find(x => x.id === id);
    if (!p) return;
    if (btn.dataset.pact === 'open') openProject(p);
    if (btn.dataset.pact === 'del') {
      saveProjects(arr.filter(x => x.id !== id));
      renderProjects();
      toast('تم الحذف', 'ok');
    }
    if (btn.dataset.pact === 'json') {
      const old = KC.state.project;
      KC.state.project = p;
      exportJson();
      KC.state.project = old;
    }
  });
  $('#btnImport').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const p = JSON.parse(r.result);
        if (!p || !Array.isArray(p.scenes)) throw new Error('bad');
        p.id = p.id || uid();
        const arr = loadProjects();
        arr.unshift(p);
        saveProjects(arr);
        renderProjects();
        openProject(p);
        toast('تم استيراد المشروع', 'ok');
      } catch (err) { toast('الملف مش مشروع KIRA Creator صالح', 'err'); }
    };
    r.readAsText(f);
    e.target.value = '';
  });

  renderProjects();
  renderScenes();
  switchView('studio');
}

document.addEventListener('DOMContentLoaded', init);
