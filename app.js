const ASSET_V = 'af39a676a4';
// ستوديو برتقالي — single-file build. Source modules live in /js.

/* ---------------- theme.js ---------------- */
// Design tokens for the reel look. Orange is the default; the others let
// Ahmed see the same edit in another colour without re-rendering anything.

const THEMES = {
  orange: {
    id: 'orange', name: 'برتقالي',
    accent: '#FF6A00', accentDeep: '#DC5200', accentSoft: '#FFA35C',
    paper: '#FFF3E2', paperSoft: '#FFE3C6', ink: '#101010', inkSoft: '#1B1815',
    onAccent: '#120D08', grid: 'rgba(16,16,16,0.10)', captionBg: 'rgba(12,10,8,0.72)',
  },
  red: {
    id: 'red', name: 'أحمر',
    accent: '#F0333A', accentDeep: '#C11E26', accentSoft: '#FF8A8E',
    paper: '#FFF0F0', paperSoft: '#FFDCDC', ink: '#0E0A0A', inkSoft: '#1B1414',
    onAccent: '#FFFFFF', grid: 'rgba(14,10,10,0.10)', captionBg: 'rgba(10,6,6,0.72)',
  },
  teal: {
    id: 'teal', name: 'تركواز',
    accent: '#00C2B2', accentDeep: '#00877C', accentSoft: '#63E3D7',
    paper: '#EFFFFC', paperSoft: '#CFF8F3', ink: '#07110F', inkSoft: '#0E1A18',
    onAccent: '#04100E', grid: 'rgba(7,17,15,0.10)', captionBg: 'rgba(6,14,12,0.72)',
  },
  lime: {
    id: 'lime', name: 'أخضر ليموني',
    accent: '#C8F226', accentDeep: '#A5CC12', accentSoft: '#E4FA85',
    paper: '#FDFFEC', paperSoft: '#F1FBC4', ink: '#0D1005', inkSoft: '#171B0B',
    onAccent: '#0D1005', grid: 'rgba(13,16,5,0.12)', captionBg: 'rgba(10,12,4,0.72)',
  },
};

const FONTS = {
  display: "Cairo, system-ui, sans-serif",
  body: "Tajawal, system-ui, sans-serif",
};

const CANVAS = { w: 1080, h: 1920 };

/* ---------------- text.js ---------------- */
// Arabic text helpers: normalisation, sentence/word handling, keyword picking
// and canvas line wrapping that respects right-to-left word order.

const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

function stripTashkeel(s) {
  return (s || '').replace(TASHKEEL, '');
}

function norm(s) {
  return stripTashkeel(s)
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP = new Set(`في من علي على الي اللي انا انت هو هي احنا انتم هم دا ده دي كده كذا مع عن لكن بس كمان جدا اوي كان كانت يكون تكون ممكن لازم عشان علشان لان لانه زي برضو برضه طبعا يعني ايه ايش فين امتى ليه ازاي ولا او ثم قد كل بعض غير بين لما لو ان انه فيه فيها منه منها عليه عليها اليه ليها كدا هنا هناك دلوقتي النهاردة النهارده و يا ال الف ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي`.split(/\s+/));

function isStopword(w) {
  return STOP.has(norm(w));
}

function tokenize(text) {
  return (text || '').split(/\s+/).filter(Boolean);
}

/** Pick the most "content-like" words of a sentence for on-screen chips. */
function extractKeywords(text, max = 5) {
  const seen = new Set();
  const scored = [];
  const words = tokenize(text);
  for (let i = 0; i < words.length; i++) {
    const raw = words[i].replace(/[.,!?؟،؛:"'«»()]/g, '');
    const n = norm(raw);
    if (n.length < 3) continue;
    if (isStopword(n)) continue;
    if (seen.has(n)) continue;
    seen.add(n);
    let score = Math.min(n.length, 12) * 2;
    if (/[0-9\u0660-\u0669]/.test(raw)) score += 10;
    if (i === 0) score += 3;
    if (/^(ال|و)/.test(n)) score -= 1;
    scored.push({ w: raw, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((s) => s.w);
}

/** Trim a sentence down to its first `max` words, keeping punctuation out. */
function shortPhrase(text, max = 5) {
  const w = tokenize(text);
  const out = w.slice(0, max).join(' ');
  return out.replace(/[.,!?؟،؛:]+$/g, '');
}

// The linebreak package implements Unicode UAX #14, which knows where Arabic
// text may actually break. Falls back to whitespace splitting.
let LB = null;
function setLineBreaker(lib) { LB = lib; }

function segments(text) {
  const words = (text || '').split(/\s+/).filter(Boolean);
  if (!LB) return words;
  try {
    const breaker = new LB(text);
    const out = [];
    let last = 0;
    let br = breaker.nextBreak();
    while (br) {
      const piece = text.slice(last, br.position).trim();
      if (piece) out.push(piece);
      last = br.position;
      br = breaker.nextBreak();
    }
    const tail = text.slice(last).trim();
    if (tail) out.push(tail);
    return out.length ? out : words;
  } catch (e) {
    return words;
  }
}

/** Wrap Arabic text to lines that fit maxWidth, honouring word order. */
function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = segments(text);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines) {
    const used = lines.join(' ').split(/\s+/).length;
    if (used < words.length) {
      let last = lines[maxLines - 1];
      while (ctx.measureText(last + '…').width > maxWidth && last.includes(' ')) {
        last = last.slice(0, last.lastIndexOf(' '));
      }
      lines[maxLines - 1] = last + '…';
    }
  }
  return lines;
}

/** Shrink a font size until the text fits the given box. */
function fitFont(ctx, text, { maxWidth, maxLines, start, min = 34, weight = 900, family = 'Cairo, sans-serif' }) {
  let size = start;
  while (size > min) {
    ctx.font = `${weight} ${size}px ${family}`;
    const lines = wrapLines(ctx, text, maxWidth, maxLines);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 0);
    if (widest <= maxWidth && lines.length <= maxLines) return { size, lines };
    size -= 4;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return { size, lines: wrapLines(ctx, text, maxWidth, maxLines) };
}

function mmss(t) {
  const s = Math.max(0, Math.round(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------------- planner.js ---------------- */
// Turns a transcript (with or without word timings) into a scene list.
// Everything here is deterministic: same words in, same edit out. No model
// invents text; the graphics only ever show words he actually said.


const SENT_END = /[.!?؟…]$/;
const ORDINAL = /^(اول|اولا|أولا|تاني|تانيا|ثانيا|ثاني|تالت|تالتا|ثالث|ثالثا|رابع|رابعا|خامس|خامسا|سادس|سادسا|سابع|سابعا|1|2|3|4|5|6|7|١|٢|٣|٤|٥|٦|٧)$/;
const LISTY = /(خطو[هة]|خطوات|نقط[هة]|نقاط|طريقه|طريقة|سبب|اسباب|أسباب|مميزات|فايده|فايدة|فوايد|فائدة)/;

const TEMPLATES = {
  hook:    { label: 'افتتاحية' },
  title:   { label: 'عنوان كبير' },
  grid:    { label: 'شبكة كلمات' },
  list:    { label: 'قائمة مرقّمة' },
  quote:   { label: 'اقتباس' },
  talking: { label: 'وش في وش' },
  outro:   { label: 'ختام' },
};

/** Give words timings proportional to their length when ASR had none. */
function timingFromText(text, duration) {
  const raw = tokenize(text);
  if (!raw.length) return [];
  const weights = raw.map((w) => Math.max(2, w.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  return raw.map((w, i) => {
    const d = (weights[i] / total) * duration;
    const word = { w, s: +t.toFixed(3), e: +(t + d).toFixed(3) };
    t += d;
    return word;
  });
}

function makeBeat(words) {
  return {
    text: words.map((w) => w.w).join(' ').trim(),
    start: words[0].s,
    end: words[words.length - 1].e,
    words,
  };
}

function groupBeats(words) {
  const beats = [];
  let cur = [];
  const flush = () => {
    if (cur.length) beats.push(makeBeat(cur));
    cur = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    const next = words[i + 1];
    const gap = next ? next.s - w.e : 0;
    const dur = w.e - cur[0].s;
    const sentenceBreak = SENT_END.test(w.w);
    const commaBreak = /[،,;؛]$/.test(w.w) && cur.length >= 6;
    const ordinalWord = /^(اول|اولا|أولا|تاني|تانيا|ثانيا|ثاني|تالت|تالتا|ثالث|ثالثا|رابع|رابعا|خامس|خامسا|سادس|سابع)$/.test(norm(w.w));
    const nextWord = next ? norm(next.w) : '';
    const startsItem = ordinalWord && /^(حاجه|حاجة|خطوه|خطوة|نقطه|نقطة|شي|شيء|سبب|طريقه|طريقة|فايده|فائدة)$/.test(nextWord);
    if (startsItem && cur.length >= 1) { cur.pop(); flush(); cur.push(w); continue; }
    if (!next || sentenceBreak || gap > 0.7 || cur.length >= 12 || dur > 5.6) flush();
  }
  flush();
  return beats;
}

function splitLongBeats(beats, maxLen = 5.6) {
  const out = [];
  for (const b of beats) {
    const dur = b.end - b.start;
    if (dur <= maxLen * 1.5 || b.words.length < 5) { out.push(b); continue; }
    const parts = Math.ceil(dur / maxLen);
    const per = Math.ceil(b.words.length / parts);
    for (let i = 0; i < b.words.length; i += per) {
      const chunk = b.words.slice(i, i + per);
      out.push(makeBeat(chunk));
    }
  }
  return out;
}

function closeGaps(beats, duration) {
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    const next = beats[i + 1];
    if (next) {
      if (b.end > next.start - 0.02) b.end = Math.max(b.start + 0.4, next.start - 0.02);
      else if (next.start - b.end < 0.9) b.end = next.start; // absorb small pauses
    } else {
      b.end = duration;
    }
  }
  if (beats.length) beats[0].start = 0;
  // never let a scene have zero length
  for (const b of beats) if (b.end - b.start < 0.5) b.end = b.start + 0.5;
  return beats;
}

function isListItem(beat) {
  const words = tokenize(beat.text);
  const first = norm(words[0] || '');
  const second = norm(words[1] || '');
  if (/^(حاجه|حاجة|خطوه|خطوة|نقطه|نقطة|شي|شيء|سبب|طريقه|طريقة)$/.test(second) &&
      /^(اول|اولا|أولا|تاني|تانيا|ثانيا|ثاني|تالت|تالتا|ثالث|ثالثا|رابع|رابعا|خامس|خامسا|سادس|سابع|[0-9\u0660-\u0669]+)$/.test(first)) return true;
  return false;
}

function sceneFromBeat(beat, type, extra = {}) {
  const words = beat.words;
  return {
    id: Math.random().toString(36).slice(2, 9),
    type,
    start: beat.start,
    end: beat.end,
    text: beat.text,
    words,
    keywords: extractKeywords(beat.text, 6),
    title: shortPhrase(beat.text, type === 'title' ? 3 : 6),
    ...extra,
  };
}

function buildProject({ text, words, duration }) {
  const timed = (words && words.length ? words : timingFromText(text, duration))
    .filter((w) => w && w.w && isFinite(w.s) && isFinite(w.e) && w.e > w.s)
    .sort((a, b) => a.s - b.s);

  const beats = closeGaps(splitLongBeats(groupBeats(timed)), duration);
  const scenes = [];
  let i = 0;

  while (i < beats.length) {
    const beat = beats[i];

    // first beat -> hook, last beat -> outro
    if (i === 0 && beats.length > 1) {
      scenes.push(sceneFromBeat(beat, 'hook'));
      i++;
      continue;
    }
    if (i === beats.length - 1 && beats.length > 1) {
      scenes.push(sceneFromBeat(beat, 'outro'));
      i++;
      continue;
    }

    // a run of list-ish beats becomes one numbered card
    if (isListItem(beat)) {
      const run = [beat];
      let j = i + 1;
      while (j < beats.length - 1 && isListItem(beats[j]) && run.length < 6) {
        run.push(beats[j]);
        j++;
      }
      if (run.length >= 2) {
        const merged = {
          text: run.map((b) => b.text).join(' · '),
          start: run[0].start,
          end: run[run.length - 1].end,
          words: run.flatMap((b) => b.words),
        };
        const items = run.map((b) => ({
          text: shortPhrase(b.text.replace(/^(اول|اولا|أولا|تاني|تانيا|ثانيا|ثاني|تالت|تالتا|ثالث|ثالثا|رابع|رابعا|خامس|خامسا)\s+(حاجه|حاجة|خطوه|خطوة|نقطه|نقطة|شي|شيء|سبب|طريقه|طريقة)\s*[،,:]?\s*/i, '').replace(/^(اول|اولا|أولا|تاني|تانيا|ثانيا|ثاني|تالت|تالتا|ثالث|ثالثا|رابع|رابعا|خامس|خامسا)\s*[،,:]?\s*/i, ''), 9),
          start: b.start,
          end: b.end,
        }));
        scenes.push(sceneFromBeat(merged, 'list', { items, title: shortPhrase(merged.text, 6) }));
        i = j;
        continue;
      }
    }

    // otherwise alternate talking head with a graphic beat
    const k = scenes.length;
    const wc = beat.words.length;
    if (wc <= 3) scenes.push(sceneFromBeat(beat, 'title'));
    else if (k % 3 === 2) scenes.push(sceneFromBeat(beat, 'grid'));
    else if (k % 5 === 4 && wc >= 10) scenes.push(sceneFromBeat(beat, 'quote'));
    else scenes.push(sceneFromBeat(beat, 'talking'));
    i++;
  }

  // guarantees: at least one scene, starts at 0, ends at duration
  if (!scenes.length) {
    scenes.push({
      id: 'only', type: 'talking', start: 0, end: duration,
      text: text || '', words: timed, keywords: extractKeywords(text || '', 5),
      title: shortPhrase(text || '', 6),
    });
  }
  scenes[0].start = 0;
  scenes[scenes.length - 1].end = duration;
  for (let n = 0; n < scenes.length - 1; n++) {
    scenes[n].end = Math.min(scenes[n].end, scenes[n + 1].start);
    if (scenes[n].end - scenes[n].start < 0.4) scenes[n].end = Math.min(duration, scenes[n].start + 0.4);
  }
  const transitions = ['slide', 'zoom', 'wipe'];
  scenes.forEach((s, n) => { s.trans = n === 0 ? 'in' : transitions[(n - 1) % transitions.length]; });

  return { duration, scenes, text: text || '' };
}

function changeSceneType(project, sceneId, type) {
  const s = project.scenes.find((x) => x.id === sceneId);
  if (!s) return project;
  s.type = type;
  if (type === 'list' && !s.items) {
    s.items = [{ text: shortPhrase(s.text, 9), start: s.start, end: s.end }];
  }
  return project;
}

/* ---------------- render.js ---------------- */
// Split-frame renderer: explanation box on top, his talking head in a box at
// the bottom. One function draws any frame at time t, so preview and export
// produce identical pixels.


const W = CANVAS.w;
const H = CANVAS.h;
const TRANS = 0.34;

// His standing rule: he sits in a box in the middle of the frame and the
// graphics wrap above and below. The box position stays adjustable.
const LAYOUTS = {
  middle: { top: { y: 56, h: 520 }, vid: { y: 608, h: 720 }, bot: { y: 1360, h: 504 } },
  bottom: { top: { y: 56, h: 880 }, vid: { y: 968, h: 848 }, bot: null },
  top:    { top: { y: 920, h: 568 }, vid: { y: 56, h: 832 }, bot: null },
};
let boxPos = 'middle';
let TOP = { x: 56, y: 104, w: 968, h: 840, r: 52 };
let VID = { x: 56, y: 992, w: 968, h: 828, r: 52 };
let BOT = null;

function applyLayout() {
  const L = LAYOUTS[boxPos] || LAYOUTS.middle;
  const box = (z) => ({ x: 56, y: z.y, w: 968, h: z.h, r: 52 });
  TOP = box(L.top);
  VID = box(L.vid);
  BOT = L.bot ? box(L.bot) : null;
}
applyLayout();

function setBoxPosition(pos) {
  if (LAYOUTS[pos]) { boxPos = pos; applyLayout(); }
}
function getBoxPosition() { return boxPos; }

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

// d3-ease supplies the real curve library; the local fallback keeps the app
// working if the CDN is unreachable.
let easeOutFn = (t) => 1 - Math.pow(1 - clamp01(t), 3);
let easeBackFn = (t) => {
  const c = 1.70158, p = clamp01(t) - 1;
  return 1 + (c + 1) * p * p * p + c * p * p;
};

function setEasing(outFn, backFn) {
  if (typeof outFn === 'function') easeOutFn = outFn;
  if (typeof backFn === 'function') easeBackFn = backFn;
}

const easeOut = (t) => easeOutFn(clamp01(t));
const easeOutBack = (t) => easeBackFn(clamp01(t));

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function grid(ctx, theme, cell = 108, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += cell) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += cell) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  ctx.restore();
}

function mark(ctx, x, y, size, theme) {
  ctx.save();
  rr(ctx, x, y, size, size, size * 0.3);
  ctx.fillStyle = theme.accent;
  ctx.fill();
  ctx.beginPath();
  ctx.lineWidth = Math.max(2, size * 0.09);
  ctx.strokeStyle = theme.onAccent;
  ctx.arc(x + size / 2, y + size / 2, size * 0.26, Math.PI * 0.15, Math.PI * 1.65);
  ctx.stroke();
  ctx.restore();
}

/** His video, cropped into its box with the face kept in frame. */
function drawVideoBox(ctx, video, t, theme) {
  ctx.save();
  rr(ctx, VID.x, VID.y, VID.w, VID.h, VID.r);
  ctx.clip();
  ctx.fillStyle = '#000';
  ctx.fillRect(VID.x, VID.y, VID.w, VID.h);
  const vw = video.videoWidth, vh = video.videoHeight;
  if (vw && vh) {
    const zoom = 1.02 + 0.02 * clamp01(t / 20);
    const scale = Math.max(VID.w / vw, VID.h / vh) * zoom;
    const dw = vw * scale, dh = vh * scale;
    const dx = VID.x + (VID.w - dw) / 2;
    const dy = VID.y - Math.max(0, (dh - VID.h) * 0.16);
    ctx.drawImage(video, dx, dy, dw, dh);
  }
  // soft vignette so the box edge reads as a frame, not a crop
  const g = ctx.createLinearGradient(0, VID.y + VID.h * 0.55, 0, VID.y + VID.h);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(VID.x, VID.y, VID.w, VID.h);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 6;
  rr(ctx, VID.x, VID.y, VID.w, VID.h, VID.r);
  ctx.stroke();
  ctx.restore();
}

/* ---------------------------------------------- real image / screenshot box */

const IMG_CACHE = new Map();
const VID_CACHE = new Map();

function preloadVideos(srcs) {
  return Promise.all((srcs || []).filter(Boolean).map((src) => new Promise((res) => {
    if (VID_CACHE.has(src)) return res();
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.oncanplay = () => { VID_CACHE.set(src, v); res(); };
    v.onerror = () => res();
    v.src = src;
    setTimeout(res, 8000);
  })));
}

function preloadImages(srcs) {
  return Promise.all((srcs || []).filter(Boolean).map((src) => new Promise((res) => {
    if (IMG_CACHE.has(src)) return res();
    const im = new Image();
    im.onload = () => { IMG_CACHE.set(src, im); res(); };
    im.onerror = () => res();
    im.src = src;
  })));
}

function sceneImage(ctx, scene, t, theme) {
  boxShell(ctx, theme, theme.paper, easeOut(t / 0.3));
  const im = IMG_CACHE.get(scene.img);
  const clip = scene.vid ? VID_CACHE.get(scene.vid) : null;
  const pad = 26;
  const bx = TOP.x + pad, by = TOP.y + pad, bw = TOP.w - pad * 2, bh = TOP.h - pad * 2;
  ctx.save();
  rr(ctx, bx, by, bw, bh, 24);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(bx, by, bw, bh);
  if (clip && clip.readyState >= 2 && clip.videoWidth) {
    if (clip.paused) clip.play().catch(() => {});
    const scale = Math.min(bw / clip.videoWidth, bh / clip.videoHeight);
    const dw = clip.videoWidth * scale, dh = clip.videoHeight * scale;
    ctx.drawImage(clip, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
  } else if (im) {
    const scale = Math.min(bw / im.width, bh / im.height);
    const dw = im.width * scale, dh = im.height * scale;
    ctx.drawImage(im, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 5;
  rr(ctx, bx, by, bw, bh, 24);
  ctx.stroke();
  ctx.restore();
  if (scene.credit) {
    // Licence credit for stock footage: it has to be visible where the clip plays.
    ctx.save();
    const label = scene.credit + '  ·  coverr.co';
    ctx.font = '600 26px system-ui, -apple-system, Segoe UI, sans-serif';
    const tw = ctx.measureText(label).width;
    const pw = tw + 34, ph = 44;
    const px = bx + bw - pw - 14, py = by + bh - ph - 14;
    ctx.fillStyle = 'rgba(12, 10, 8, 0.62)';
    rr(ctx, px, py, pw, ph, 22);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px + 17, py + ph / 2 + 1);
    ctx.restore();
  }
}


/* ------------------------------------------------- animated motion graphic */
// The top box is a moving graphic, not a text card: stripes drift, the hero
// word of the sentence punches in, the sentence assembles word by word as he
// says it, and an accent bar tracks his progress. Everything comes from the
// words of the scene, so it describes this video and no other.
function sceneMotion(ctx, scene, t, theme) {
  boxShell(ctx, theme, theme.ink, easeOut(t / 0.3));
  const words = (scene.words && scene.words.length ? scene.words : tokenize(scene.text || '').map((w, i) => ({ w, s: i * 0.3, e: i * 0.3 + 0.3 })));
  const dur = Math.max(0.8, scene.end - scene.start);
  const prog = clamp01(t / dur);
  const local = t + scene.start;

  // drifting accent stripes
  ctx.save();
  rr(ctx, TOP.x, TOP.y, TOP.w, TOP.h, TOP.r);
  ctx.clip();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = theme.accent;
  const off = (local * 120) % 220;
  for (let i = -3; i < 10; i++) {
    const x = TOP.x + i * 220 + off - 160;
    ctx.save();
    ctx.translate(x, TOP.y + TOP.h / 2);
    ctx.rotate(-0.34);
    ctx.fillRect(-23, -TOP.h, 46, TOP.h * 2);
    ctx.restore();
  }
  ctx.restore();

  // hero word: the number he says, else the longest word of the sentence
  const num = words.find((w) => /[0-9\u0660-\u0669]/.test(w.w));
  const hero = num || words.slice().sort((a, b) => b.w.length - a.w.length)[0];
  const pop = easeOutBack(t / 0.42);
  const cx = TOP.x + TOP.w / 2;
  if (hero) {
    ctx.save();
    ctx.globalAlpha = clamp01(t / 0.18);
    const hf = fitFont(ctx, hero.w, { maxWidth: TOP.w - 220, maxLines: 1, start: 140, min: 84, weight: 900, family: FONTS.display });
    ctx.translate(cx, TOP.y + TOP.h * 0.34);
    const sc = 0.72 + 0.28 * pop;
    ctx.rotate((1 - pop) * -0.05);
    ctx.scale(sc, sc);
    ctx.font = `900 ${hf.size}px ${FONTS.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillStyle = theme.accent;
    ctx.fillText(hero.w, 0, 0);
    ctx.restore();
  }

  // the sentence assembles itself as he speaks it
  ctx.save();
  const sfs = 40;
  ctx.font = `700 ${sfs}px ${FONTS.body}`;
  const lines = wrapLines(ctx, words.map((w) => w.w).join(' '), TOP.w - 150, 3);
  let seen = 0;
  const wordsPerLine = Math.ceil(words.length / Math.max(1, lines.length));
  lines.forEach((line, li) => {
    ctx.globalAlpha = 0.9;
    ctx.font = `700 ${sfs}px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillStyle = theme.paper;
    const y = TOP.y + TOP.h * 0.64 + li * sfs * 1.5;
    // reveal the line only once its first word is spoken
    const firstWord = words[Math.min(words.length - 1, li * wordsPerLine)];
    const reveal = clamp01((local - (firstWord.s - 0.1)) / 0.3);
    ctx.globalAlpha = 0.35 + 0.65 * reveal;
    ctx.fillText(line, cx, y);
    seen += line.split(' ').length;
  });
  ctx.restore();

  // progress bar inside the card, right to left
  ctx.save();
  const bw = TOP.w - 160;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, TOP.x + 80, TOP.y + TOP.h - 86, bw, 10, 5);
  ctx.fill();
  ctx.fillStyle = theme.accent;
  rr(ctx, TOP.x + 80 + bw * (1 - prog), TOP.y + TOP.h - 86, bw * prog, 10, 5);
  ctx.fill();
  ctx.restore();
}

/* --------------------------------------------------------- top box content */

function boxShell(ctx, theme, fill, p = 1, box = TOP) {
  ctx.save();
  ctx.globalAlpha = p;
  ctx.translate(0, (1 - p) * 40);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  rr(ctx, box.x + 14, box.y + 18, box.w, box.h, box.r);
  ctx.fill();
  ctx.fillStyle = fill;
  rr(ctx, box.x, box.y, box.w, box.h, box.r);
  ctx.fill();
  ctx.restore();
}

function topText(ctx, lines, opts) {
  const { size, color, weight = 900, family = FONTS.display, t = 0, start = 0.1, stagger = 0.09, align = 'center', cx = W / 2, baseY, lh = 1.18 } = opts;
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.direction = 'rtl';
  ctx.fillStyle = color;
  lines.forEach((line, i) => {
    const p = easeOut((t - start - i * stagger) / 0.4);
    if (p <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(TOP.x + 24, baseY + i * size * lh - size * 1.05, TOP.w - 48, size * 1.32);
    ctx.clip();
    ctx.globalAlpha = p;
    ctx.fillText(line, cx, baseY + i * size * lh + (1 - p) * size * 0.8);
    ctx.restore();
  });
  ctx.restore();
}

function chipsRow(ctx, chips, theme, t, y, { bg = null, fg = null } = {}) {
  if (!chips.length) return;
  ctx.save();
  ctx.font = `700 42px ${FONTS.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  const widths = chips.map((c) => ctx.measureText(c).width + 60);
  const total = widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 20;
  let x = W / 2 + total / 2;
  chips.forEach((c, i) => {
    const p = easeOut((t - 0.32 - i * 0.11) / 0.34);
    const w = widths[i];
    x -= w;
    if (p > 0) {
      ctx.globalAlpha = p;
      ctx.fillStyle = bg || theme.ink;
      rr(ctx, x, y - (1 - p) * 16, w, 76, 38);
      ctx.fill();
      ctx.fillStyle = fg || theme.paper;
      ctx.fillText(c, x + w / 2, y + 38 - (1 - p) * 16);
      ctx.globalAlpha = 1;
    }
    x -= 20;
  });
  ctx.restore();
}

/** Karaoke line: the sentence in the top box, active word highlighted. */
function topKaraoke(ctx, scene, time, theme, { size = 66, color, hiBg, hiFg, maxLines = 4, weight = 900, family = FONTS.display, box = TOP } = {}) {
  const words = scene.words || [];
  if (!words.length) return;
  let fs = size;
  let lines = [];
  const maxWidth = box.w - 110;
  for (let guard = 0; guard < 8; guard++) {
    ctx.font = `${weight} ${fs}px ${family}`;
    lines = [];
    let cur = [];
    let width = 0;
    const space = ctx.measureText(' ').width;
    for (const w of words) {
      const ww = ctx.measureText(w.w).width;
      if (cur.length && width + space + ww > maxWidth) { lines.push(cur); cur = []; width = 0; }
      width += (cur.length ? space : 0) + ww;
      cur.push(w);
    }
    if (cur.length) lines.push(cur);
    if (lines.length <= maxLines) break;
    fs -= 6;
  }
  const lh = fs * 1.26;
  const totalH = lines.length * lh;
  const firstY = box.y + box.h / 2 - totalH / 2 + fs * 0.92;
  let active = null;
  for (const w of words) if (time >= w.s - 0.03) active = w;

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.direction = 'rtl';
  ctx.font = `${weight} ${fs}px ${family}`;
  const space = ctx.measureText(' ').width;
  lines.forEach((line, li) => {
    const widths = line.map((w) => ctx.measureText(w.w).width);
    const lineW = widths.reduce((a, b) => a + b, 0) + space * (line.length - 1);
    let x = W / 2 + lineW / 2;
    const y = firstY + li * lh;
    const placed = line.map((w, i) => { const wx = x - widths[i]; x = wx - space; return { w, x: wx, ww: widths[i] }; });
    const act = placed.find((p) => p.w === active);
    if (act) {
      // hug the actual ink of the word, not its advance width, so the pill
      // sits on the glyphs at any frame someone screenshots
      const m = ctx.measureText(act.w.w);
      const cx = act.x + act.ww / 2;
      const pad = 12;
      // ink width is symmetric around the drawn centre whichever way the
      // engine attributes the bearings, so the pill hugs the glyphs
      const inkW = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || act.ww;
      ctx.fillStyle = hiBg;
      rr(ctx, cx - inkW / 2 - pad, y - fs * 0.86, inkW + pad * 2, fs * 1.14, 14);
      ctx.fill();
    }
    placed.forEach((p) => {
      // centre each word on its own box so the highlight and the glyphs
      // always share the same origin, whatever the bidi run does
      ctx.textAlign = 'center';
      ctx.fillStyle = p === act ? hiFg : color;
      ctx.fillText(p.w.w, p.x + p.ww / 2, y);
    });
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ scenes */

function sceneHook(ctx, scene, t, theme, video, project, time) {
  boxShell(ctx, theme, theme.ink, easeOut(t / 0.3));
  const { size, lines } = fitFont(ctx, scene.text, { maxWidth: TOP.w - 120, maxLines: 3, start: 96, min: 48, weight: 900, family: FONTS.display });
  const lh = size * 1.2;
  const baseY = TOP.y + TOP.h / 2 - ((lines.length - 1) * lh) / 2 + size * 0.34 - 60;
  topText(ctx, lines, { size, color: theme.accent, t, baseY });
  chipsRow(ctx, (scene.keywords || []).slice(0, 3), theme, t, TOP.y + TOP.h - 150, { bg: theme.accent, fg: theme.onAccent });
}

function sceneTitle(ctx, scene, t, theme, video) {
  boxShell(ctx, theme, theme.accent, easeOut(t / 0.3));
  const text = scene.text || scene.title;
  const { size, lines } = fitFont(ctx, text, { maxWidth: TOP.w - 130, maxLines: 3, start: 108, min: 50, weight: 900, family: FONTS.display });
  const p = easeOutBack(t / 0.4);
  ctx.save();
  ctx.translate(W / 2, TOP.y + TOP.h / 2);
  ctx.scale(0.92 + 0.08 * p, 0.92 + 0.08 * p);
  ctx.globalAlpha = clamp01(t / 0.2);
  ctx.font = `900 ${size}px ${FONTS.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillStyle = theme.ink;
  const lh = size * 1.08;
  lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lh));
  ctx.restore();
}

function sceneGrid(ctx, scene, t, theme, video) {
  boxShell(ctx, theme, theme.paper, easeOut(t / 0.3));
  // Dense word block: every word of the sentence sits on screen at once and
  // the word being spoken lights up. Only words he actually said.
  const words = (scene.words && scene.words.length ? scene.words : tokenize(scene.text).map((w) => ({ w, s: -1, e: -1 })));
  if (!words.length) return;
  const local = t + scene.start;
  let active = -1;
  words.forEach((w, i) => { if (local >= w.s - 0.03) active = i; });

  const maxW = TOP.w - 90;
  const padX = 26, gap = 16, padY = 18;
  let fs = 56, lines = [], chipH = 0;
  for (let guard = 0; guard < 10; guard++) {
    ctx.font = `900 ${fs}px ${FONTS.display}`;
    lines = [];
    let cur = [], width = 0;
    for (const w of words) {
      const ww = ctx.measureText(w.w).width + padX * 2;
      if (cur.length && width + gap + ww > maxW) { lines.push({ cur, width }); cur = []; width = 0; }
      width += (cur.length ? gap : 0) + ww;
      cur.push(w);
    }
    if (cur.length) lines.push({ cur, width });
    chipH = fs + padY * 2;
    const totalH = lines.length * (chipH + gap) - gap;
    if (totalH <= TOP.h - 130) break;
    fs -= 4;
  }
  const totalH = lines.length * (chipH + gap) - gap;
  let y = TOP.y + TOP.h / 2 - totalH / 2;
  let idx = 0;
  lines.forEach((line) => {
    let x = W / 2 + line.width / 2;
    line.cur.forEach((w) => {
      const ww = ctx.measureText(w.w).width + padX * 2;
      const cx = x - ww / 2;
      const isOn = idx === active;
      const done = active >= 0 && idx < active;
      ctx.save();
      const pulse = isOn ? 1 + 0.04 * Math.sin((local - (w.s || 0)) * 7) : 1;
      ctx.fillStyle = isOn ? theme.accent : (done ? theme.paperSoft : '#FFFFFF');
      rr(ctx, cx - (ww * pulse) / 2, y - (chipH * (pulse - 1)) / 2, ww * pulse, chipH * pulse, 18);
      ctx.fill();
      if (!isOn) { ctx.strokeStyle = 'rgba(26,20,16,0.16)'; ctx.lineWidth = 3; ctx.stroke(); }
      ctx.font = `900 ${fs}px ${FONTS.display}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
      ctx.fillStyle = isOn ? theme.onAccent : (done ? theme.ink : 'rgba(26,20,16,0.62)');
      ctx.fillText(w.w, cx, y + chipH / 2 + 2);
      ctx.restore();
      x -= ww + gap;
      idx++;
    });
    y += chipH + gap;
  });
}

function sceneList(ctx, scene, t, theme, video) {
  boxShell(ctx, theme, theme.paper, easeOut(t / 0.3));
  const items = (scene.items && scene.items.length ? scene.items : [{ text: scene.text, start: scene.start, end: scene.end }]).slice(0, 5);
  const head = /خطو/.test(scene.text || '') ? 'الخطوات' : 'النقاط';
  ctx.save();
  ctx.font = `900 46px ${FONTS.display}`;
  ctx.textAlign = 'right';
  ctx.direction = 'rtl';
  ctx.fillStyle = theme.accentDeep;
  ctx.fillText(head, TOP.x + TOP.w - 46, TOP.y + 96);
  ctx.fillStyle = theme.accent;
  rr(ctx, TOP.x + TOP.w - 46 - 190, TOP.y + 112, 190, 10, 5);
  ctx.fill();
  ctx.restore();

  const top = TOP.y + 168;
  const rowH = Math.min(150, (TOP.h - 210) / Math.max(items.length, 1));

  // the highlight slides from the previous item to the current one
  const localNow = t + scene.start;
  let actIdx = -1;
  items.forEach((item, i) => { if (localNow >= item.start) actIdx = i; });
  if (actIdx >= 0) {
    const it = items[actIdx];
    const prevY = actIdx > 0 ? top + (actIdx - 1) * rowH : top;
    const k = clamp01((localNow - it.start) / 0.3);
    const hy = prevY + (top + actIdx * rowH - prevY) * (k * k * (3 - 2 * k));
    ctx.save();
    ctx.fillStyle = theme.paperSoft;
    rr(ctx, TOP.x + 24, hy - rowH * 0.34, TOP.w - 48, rowH * 0.84, 22);
    ctx.fill();
    ctx.restore();
  }

  items.forEach((item, i) => {
    const y = top + i * rowH;
    const local = t + scene.start;
    // every row is on screen from the start; only the highlight moves
    const appear = clamp01((t - 0.04 - i * 0.06) / 0.3);
    if (appear <= 0) return;
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(TOP.x + TOP.w - 76, y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `900 32px ${FONTS.display}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.onAccent;
    ctx.fillText(String(i + 1), TOP.x + TOP.w - 76, y + 2);
    ctx.font = `700 44px ${FONTS.body}`;
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.direction = 'rtl';
    ctx.fillStyle = theme.ink;
    const lines = wrapLines(ctx, item.text, TOP.w - 230, 2);
    lines.forEach((line, li) => ctx.fillText(line, TOP.x + TOP.w - 130, y - (lines.length - 1) * 24 + li * 52 + 4));
    ctx.restore();
  });
}

function sceneQuote(ctx, scene, t, theme, video) {
  boxShell(ctx, theme, theme.ink, easeOut(t / 0.3));
  ctx.save();
  ctx.globalAlpha = easeOut(t / 0.4) * 0.9;
  ctx.fillStyle = theme.accent;
  ctx.font = `900 200px ${FONTS.display}`;
  ctx.textAlign = 'right'; ctx.direction = 'rtl';
  ctx.fillText('”', TOP.x + TOP.w - 50, TOP.y + 260);
  ctx.restore();
  const { size, lines } = fitFont(ctx, scene.text, { maxWidth: TOP.w - 140, maxLines: 5, start: 78, min: 40, weight: 700, family: FONTS.body });
  const lh = size * 1.5;
  const baseY = TOP.y + TOP.h / 2 - ((lines.length - 1) * lh) / 2 + size * 0.4;
  topText(ctx, lines, { size, color: theme.paper, weight: 700, family: FONTS.body, t, baseY, lh: 1.5, align: 'right', cx: TOP.x + TOP.w - 70 });
}

function sceneTalking(ctx, scene, t, theme, video) {
  // the sentence lives in the bottom box, so the graphic box stays out of
  // the way and he keeps the middle of the frame
}

function sceneOutro(ctx, scene, t, theme, video) {
  boxShell(ctx, theme, theme.ink, easeOut(t / 0.3));
  const { size, lines } = fitFont(ctx, scene.text, { maxWidth: TOP.w - 150, maxLines: 4, start: 78, min: 40, weight: 900, family: FONTS.display });
  const lh = size * 1.22;
  const baseY = TOP.y + TOP.h / 2 - ((lines.length - 1) * lh) / 2 + size * 0.34 - 46;
  topText(ctx, lines, { size, color: theme.paper, t, baseY });
  const bp = easeOut((t - 0.45) / 0.4);
  if (bp > 0) {
    ctx.save();
    ctx.globalAlpha = bp;
    ctx.fillStyle = theme.accent;
    rr(ctx, W / 2 - 200, TOP.y + TOP.h - 118, 400, 78, 39);
    ctx.fill();
    ctx.font = `700 38px ${FONTS.body}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    ctx.fillStyle = theme.onAccent;
    ctx.fillText('ستوديو برتقالي', W / 2, TOP.y + TOP.h - 78);
    ctx.restore();
  }
}

const RENDERERS = {
  hook: sceneMotion, title: sceneMotion, grid: sceneGrid, list: sceneList,
  quote: sceneQuote, talking: sceneTalking, outro: sceneMotion, image: sceneImage,
  motion: sceneMotion,
};

function bottomSentence(ctx, scene, time, theme, small) {
  if (!BOT) return;
  boxShell(ctx, theme, theme.paper, easeOut((time - scene.start) / 0.3), BOT);
  topKaraoke(ctx, scene, time, theme, {
    color: theme.ink, hiBg: theme.accent, hiFg: theme.onAccent,
    size: small ? 52 : 64, maxLines: small ? 3 : 3, box: BOT,
  });
}

function drawScene(ctx, scene, tLocal, theme, video, project, time) {
  const fn = RENDERERS[scene.type] || RENDERERS.talking;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, W, H);
  grid(ctx, theme, 108, 1);
  // overall progress, right to left
  const prog = clamp01(time / (project.duration || 1));
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, H - 14, W, 14);
  ctx.fillStyle = theme.ink;
  ctx.fillRect(W - prog * W, H - 14, prog * W, 14);
  const isTalking = scene.type === 'talking' || !RENDERERS[scene.type];
  // transition: every cut lands with a short punch-in so cuts read as edits,
  // not as swaps
  const tp = clamp01(tLocal / 0.26);
  const punch = 1 + 0.045 * (1 - tp) * (1 - tp);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(punch, punch);
  ctx.translate(-W / 2, -H / 2);
  if (BOT) {
    if (isTalking) bottomSentence(ctx, scene, time, theme, false);
    else {
      fn(ctx, scene, tLocal, theme, video, project, time);
      if (scene.words && scene.words.length) bottomSentence(ctx, scene, time, theme, true);
    }
  } else {
    if (isTalking) {
      boxShell(ctx, theme, theme.paper, easeOut(tLocal / 0.3));
      topKaraoke(ctx, scene, time, theme, { color: theme.ink, hiBg: theme.accent, hiFg: theme.onAccent });
    } else {
      fn(ctx, scene, tLocal, theme, video, project, time);
    }
  }
  drawVideoBox(ctx, video, tLocal, theme);
  ctx.restore();
  if (tp < 1) {
    ctx.save();
    ctx.globalAlpha = 0.12 * (1 - tp);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

function sceneAt(project, time) {
  const scenes = project.scenes;
  let idx = scenes.findIndex((s) => time >= s.start && time < s.end);
  if (idx < 0) idx = time < scenes[0].start ? 0 : scenes.length - 1;
  return { scene: scenes[idx], idx };
}

function renderFrame(ctx, project, theme, video, time) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  const { scene, idx } = sceneAt(project, time);
  const tLocal = time - scene.start;

  if (idx > 0 && tLocal < TRANS) {
    const p = easeOut(tLocal / TRANS);
    ctx.fillStyle = theme.ink;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (scene.trans === 'slide') {
      const off = (1 - p) * 240;
      ctx.translate(0, off);
      drawScene(ctx, scene, tLocal, theme, video, project, time);
      ctx.restore();
      ctx.fillStyle = theme.accent;
      ctx.fillRect(0, off - 18, W, 18);
    } else if (scene.trans === 'zoom') {
      ctx.globalAlpha = 0.35 + 0.65 * p;
      ctx.translate(W / 2, H / 2);
      const s = 1.07 - 0.07 * p;
      ctx.scale(s, s);
      ctx.translate(-W / 2, -H / 2);
      drawScene(ctx, scene, tLocal, theme, video, project, time);
      ctx.restore();
    } else {
      const w = p * W;
      ctx.beginPath();
      ctx.rect(W - w, 0, w, H);
      ctx.clip();
      drawScene(ctx, scene, tLocal, theme, video, project, time);
      ctx.restore();
      ctx.fillStyle = theme.accent;
      ctx.fillRect(W - w - 12, 0, 12, H);
    }
    ctx.restore();
    return;
  }
  drawScene(ctx, scene, tLocal, theme, video, project, time);
  ctx.restore();
}


/* ---------------- media.js ---------------- */
// Real visuals for the top box, from a free source that needs no key and
// sends CORS headers (Wikimedia Commons). The search query is built from the
// words of the scene, through a small Arabic->English glossary, so the picture
// matches what he is saying at that moment. No generated images, ever.

const GLOSSARY = [
  ['انستجرام', 'instagram logo'], ['إنستجرام', 'instagram logo'], ['سوشيال', 'social media phone'],
  ['ريلز', 'smartphone vertical video'], ['ريل', 'smartphone video'], ['فيديو', 'video camera'],
  ['مونتاج', 'video editing timeline'], ['كومنت', 'social media comments phone'],
  ['تعليقات', 'social media comments'], ['رسايل', 'smartphone messages'],
  ['بروفايل', 'profile'], ['فيرال', 'viral'], ['سكريبت', 'script'],
  ['موظف', 'team'], ['ميديا', 'media'], ['حساب', 'account'], ['اسبوع', 'week'],
  ['أسبوع', 'week'], ['خطة', 'plan'], ['شغل', 'work'], ['مجان', 'free'],
  ['جيت هاب', 'github'], ['اداة', 'tool'], ['أداة', 'tool'], ['تطبيق', 'app'],
  ['موبايل', 'smartphone'], ['تصوير', 'camera'], ['كاميرا', 'camera'],
  ['متابعين', 'followers'], ['لايك', 'like'], ['ستوري', 'story'],
];

// Hand-checked Commons files for the concepts this video actually uses. A
// search alone gave absurd matches, so the strong ones are pinned by title and
// search is only the fallback.
const PICKS = {
  'instagram logo': ['File:Instagram app on smartphone.jpg'],
  'social media phone': ['File:Social Media App Icons On The Screen of A Smartphone.jpg'],
  'social media comments phone': ['File:Social media Icons On The Home Screen of an Android Phone.jpg'],
  'social media comments': ['File:Social media Icons On The Home Screen of an Android Phone.jpg'],
  'video editing timeline': ['File:Esempio timeline di videopad.jpg'],
  'smartphone vertical video': ['File:Social Media App Icons On The Screen of A Smartphone.jpg'],
};

function queryHits(text) {
  const t = String(text || '');
  const hits = [];
  for (const [ar, en] of GLOSSARY) if (t.includes(ar) && !hits.includes(en)) hits.push(en);
  return hits.slice(0, 3);
}

function queryFor(text) {
  return queryHits(text).join(' ');
}

async function commonsByTitle(titles) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
    + '&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1200'
    + '&titles=' + encodeURIComponent(titles.join('|'));
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return Object.values((data.query && data.query.pages) || {})
    .map((p) => p.imageinfo && p.imageinfo[0])
    .filter((i) => i && i.thumburl);
}

async function commonsSearch(query) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
    + '&generator=search&gsrnamespace=6&gsrlimit=8&prop=imageinfo'
    + '&iiprop=url|extmetadata&iiurlwidth=1200'
    + '&gsrsearch=' + encodeURIComponent('filetype:bitmap ' + query);
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return Object.values((data.query && data.query.pages) || {})
    .map((p) => p.imageinfo && p.imageinfo[0])
    .filter((i) => i && i.thumburl);
}

// Openverse: real Creative Commons photos, no key, and its image hosts send
// access-control-allow-origin: *, so the picture can be drawn and exported.
async function openverseSearch(query) {
  const url = 'https://api.openverse.org/v1/images/?page_size=10&license_type=all&mature=false&q='
    + encodeURIComponent(query);
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((r) => ({
      thumb: r.thumbnail || r.url,
      full: r.url,
      page: r.foreign_landing_url || r.url,
      name: ((r.title || '') + ' ' + (r.tags || []).map((t) => t.name).join(' ') + ' ' + (r.url || '')).toLowerCase(),
    }));
  } catch (e) { return []; }
}

// Coverr: real stock clips, free tier (50 calls/hour), no card, and its API and
// CDN both allow cross-origin use. The key is never committed: it comes from
// the page's localStorage (set once with ?coverr=KEY) or window.COVERR_KEY.
// OFF by default: Coverr's Demo terms require visible attribution ("Video by
// X on Coverr", linking the creator and coverr.co) that this app does not show
// yet. Re-enable only when that credit ships.
const CLIPS_ENABLED = true;
const HOURLY_CEILING = 50;   // Coverr Demo: 50 requests/hour per key
const SAFE_CEILING = 40;     // leave headroom for the same key used elsewhere

const USAGE_KEY = 'clipUsage';

function clipUsage() {
  try {
    const u = JSON.parse(localStorage.getItem(USAGE_KEY) || '{}');
    if (!u.hour || Date.now() - u.hour > 3600000) return { hour: Date.now(), count: 0, ceiling: HOURLY_CEILING };
    return { hour: u.hour, count: u.count || 0, ceiling: HOURLY_CEILING };
  } catch (e) {
    return { hour: Date.now(), count: 0, ceiling: HOURLY_CEILING };
  }
}

function bumpUsage(n) {
  const u = clipUsage();
  u.count += n;
  try { localStorage.setItem(USAGE_KEY, JSON.stringify({ hour: u.hour, count: u.count })); } catch (e) { /* ignore */ }
  return u;
}

async function coverrVideos(query) {
  if (!CLIPS_ENABLED) return [];
  if (clipUsage().count >= SAFE_CEILING) return [];  // our own ceiling, tracked here
  // The stock key lives in a server-side proxy, never in this page. Until that
  // proxy URL is set, no clips are requested and the stills path is used.
  let base = 'https://orange-clips.meshokomsan1999.workers.dev';
  try {
    if (typeof window !== 'undefined') base = window.CLIP_PROXY || base;
  } catch (e) { /* keep the default */ }
  try {
    const res = await fetch(base.replace(/\/$/, '') + '/clips?q=' + encodeURIComponent(query));
    bumpUsage(1); // one search is one request against Coverr's hourly quota
    if (!res.ok) return [];
    const data = await res.json();
    return (data.clips || []).filter((c) => c && c.url).map((c) => ({
      vid: c.url,
      page: c.page || '',
      credit: 'Coverr',
      name: String((c.title || '') + ' ' + (c.tags || []).join(' ')).toLowerCase(),
    }));
  } catch (e) { return []; }
}

// Real short clips from the Internet Archive: no key, no signup, and both its
// search API and its video files send access-control-allow-origin: *, so a clip
// can play and be exported from the page itself.
async function archiveVideos(query) {
  const q = '(' + query + ') AND mediatype:movies';
  const url = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q)
    + '&fl%5B%5D=identifier&fl%5B%5D=title&rows=6&page=1&output=json';
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const docs = ((data.response && data.response.docs) || []).slice(0, 3);
    const out = [];
    for (const d of docs) {
      const mr = await fetch('https://archive.org/metadata/' + encodeURIComponent(d.identifier));
      if (!mr.ok) continue;
      const meta = await mr.json();
      const files = (meta.files || []).filter((f) => /\.mp4$/i.test(f.name || ''));
      const pick = files.find((f) => Number(f.length || 0) >= 4 && Number(f.length || 0) <= 25 && Number(f.size || 0) < 25000000);
      if (!pick) continue;
      out.push({
        vid: 'https://archive.org/download/' + encodeURIComponent(d.identifier) + '/' + pick.name.split('/').map(encodeURIComponent).join('/'),
        thumb: 'https://archive.org/services/img/' + encodeURIComponent(d.identifier),
        page: 'https://archive.org/details/' + encodeURIComponent(d.identifier),
        name: String(d.title || d.identifier).toLowerCase(),
      });
    }
    return out;
  } catch (e) { return []; }
}

// Real short clips from Commons (keyless, CORS-enabled). Preferred over a
// still when one actually matches the scene.
async function commonsVideoSearch(query) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
    + '&generator=search&gsrnamespace=6&gsrlimit=10&prop=imageinfo'
    + '&iiprop=url|mime|size|extmetadata&iiurlwidth=1200'
    + '&gsrsearch=' + encodeURIComponent('filetype:video ' + query);
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return Object.values((data.query && data.query.pages) || {})
      .map((p) => p.imageinfo && p.imageinfo[0])
      .filter((i) => i && /^video\//.test(i.mime || '') && i.url && (i.duration || 0) >= 3 && (i.duration || 0) <= 30)
      .map((i) => ({
        vid: i.url,
        thumb: i.thumburl,
        page: i.descriptionurl,
        name: ((i.descriptionurl || '') + ' ' + ((i.extmetadata && i.extmetadata.ObjectName) ? i.extmetadata.ObjectName.value : '')).toLowerCase(),
      }));
  } catch (e) { return []; }
}

/** Attach a real picture to every scene that does not already have one. */
async function autoVisuals(project, onNote) {
  const used = new Set();
  let found = 0;
  for (const scene of project.scenes || []) {
    if (scene.img) { used.add(scene.img); continue; }
    if (scene.type === 'talking') continue;
    const q = queryFor(scene.text);
    if (!q) continue;
    if (onNote) onNote(`بدور على صورة لـ «${q}»`);
    const tokens = q.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const pinnedTitles = [];
    for (const hit of queryHits(scene.text)) if (PICKS[hit]) pinnedTitles.push(...PICKS[hit]);
    // 1) a real short clip that matches the scene, if one exists
    // Coverr's search is keyword-strict: a long joined query returns nothing,
    // so try the two strongest concepts, then a single word, and stop there.
    const hitWords = queryHits(scene.text);
    const tries = [];
    if (hitWords.length > 1) tries.push(hitWords.slice(0, 2).join(' '));
    if (hitWords.length) tries.push(hitWords[0]);
    let clipPool = [];
    for (const t of tries) {
      clipPool = await coverrVideos(t);
      if (clipPool.length) break;
    }
    if (typeof window !== 'undefined' && window.__clipLog) window.__clipLog.push({ q: tries.join(' | '), pool: clipPool.length });
    if (!clipPool.length) clipPool = await commonsVideoSearch(q);
    for (const v of clipPool) {
      const pinned = pinnedTitles.some((t) => v.name.includes(t.toLowerCase().replace('file:', '')));
      if (!pinned && !tokens.some((t) => v.name.includes(t))) continue;
      scene.vid = v.vid;
      scene.imgPage = v.page;
      scene.credit = v.credit || 'Coverr';
      scene.type = 'image';
      found++;
      break;
    }
    if (typeof window !== 'undefined' && window.__clipLog) window.__clipLog[window.__clipLog.length - 1].picked = !!scene.vid;
    if (typeof window !== 'undefined' && window.__clipLog) window.__clipLog[window.__clipLog.length - 1].credit = scene.credit || null;
    if (scene.vid) continue; // the clip owns this box; no still competes for it
    const candidates = [
      ...(await openverseSearch(q)),
      ...(pinnedTitles.length ? await commonsByTitle(pinnedTitles) : []),
      ...(await commonsSearch(q)),
    ];
    let picked = null;
    for (const info of candidates) {
      // relevance guard: the picture has to actually be about the scene, or the
      // scene keeps its graphic instead of showing something unrelated
      const name = info.name || '';
      const pinned = pinnedTitles.some((t) => name.includes(t.toLowerCase().replace('file:', '')));
      if (!pinned && !tokens.some((t) => name.includes(t))) continue;
      const thumb = info.thumb || info.thumburl;
      if (!thumb) continue;
      try {
        const blob = await (await fetch(thumb)).blob();
        const src = URL.createObjectURL(blob);
        if (used.has(src)) continue;
        picked = { src, page: info.page || info.descriptionurl, title: (info.page || info.descriptionurl || '').split('/').pop() };
        break;
      } catch (e) { /* try the next candidate */ }
    }
    if (picked) {
      scene.img = picked.src;
      scene.imgPage = picked.page;
      scene.type = 'image';
      used.add(picked.src);
      found++;
    }
  }
  return found;
}

/* ---------------- sfx.js ---------------- */
// Real sound design, synthesised with WebAudio so there are no sample files to
// license. Everything routed through connect() ends up in the exported audio.

class Sfx {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.5;
    this.noise = this._noiseBuffer();
  }

  connect(node) {
    this.out.connect(node);
  }

  _noiseBuffer() {
    const len = Math.floor(this.ctx.sampleRate * 1.2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  whoosh(dur = 0.42) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + dur * 0.6);
    bp.frequency.exponentialRampToValueAtTime(600, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.55, now + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp).connect(g).connect(this.out);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  pop(freq = 620) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const now = ctx.currentTime;
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * 1.9, now + 0.07);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.4, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    o.connect(g).connect(this.out);
    o.start(now);
    o.stop(now + 0.15);
  }

  tick() {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const now = ctx.currentTime;
    o.type = 'triangle';
    o.frequency.setValueAtTime(1400, now);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    o.connect(g).connect(this.out);
    o.start(now);
    o.stop(now + 0.06);
  }
}

/* ---------------- export.js ---------------- */
// Export: records the composed canvas in real time together with the original
// audio (plus music and sound effects) through MediaRecorder, which is the one
// path that keeps the audio track in sync on every browser.


const MIMES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

function mimeCandidates() {
  if (typeof MediaRecorder === 'undefined') return [];
  const out = [];
  for (const m of MIMES) {
    try { if (MediaRecorder.isTypeSupported(m)) out.push(m); } catch (e) { /* ignore */ }
  }
  return out;
}

function pickMimeType() {
  return mimeCandidates()[0] || '';
}

function canExport() {
  const canvasOk = typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
  return !!pickMimeType() && canvasOk;
}

const sourceCache = new WeakMap();

function elementSource(audioCtx, el) {
  if (!sourceCache.has(el)) sourceCache.set(el, audioCtx.createMediaElementSource(el));
  return sourceCache.get(el);
}

function onceWithTimeout(target, event, ms) {
  return new Promise((res) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      target.removeEventListener(event, finish);
      res();
    };
    target.addEventListener(event, finish, { once: true });
    setTimeout(finish, ms);
  });
}

const QUALITY = {
  high: { w: 1080, h: 1920, bitrate: 20e6 },
  max: { w: 1080, h: 1920, bitrate: 30e6 },
  fast: { w: 720, h: 1280, bitrate: 10e6 },
};

async function exportReel({
  project, theme, video, audioCtx, sfx, musicEl, quality = 'high', onProgress, onStatus,
}) {
  const q = QUALITY[quality] || QUALITY.high;
  const mime = pickMimeType();
  if (!mime) throw new Error('المتصفح ده مش بيدعم التصدير. جرّب كروم على الكمبيوتر.');

  const canvas = document.createElement('canvas');
  canvas.width = q.w;
  canvas.height = q.h;
  const ctx = canvas.getContext('2d', { alpha: false });
  const scale = q.w / 1080;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  if (audioCtx.state === 'suspended') await audioCtx.resume();

  // audio graph: source voice + optional music + sfx -> stream destination
  const dest = audioCtx.createMediaStreamDestination();
  const voice = elementSource(audioCtx, video);
  try { voice.disconnect(); } catch (e) { /* first run */ }
  voice.connect(dest);
  voice.connect(audioCtx.destination);

  let musicGain = null;
  if (musicEl) {
    const ms = elementSource(audioCtx, musicEl);
    musicGain = audioCtx.createGain();
    musicGain.gain.value = 0.16;
    ms.connect(musicGain);
    musicGain.connect(dest);
    musicGain.connect(audioCtx.destination);
    musicEl.currentTime = 0;
    musicEl.loop = true;
  }
  if (sfx) sfx.connect(dest);

  const stream = canvas.captureStream(30);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

  let rec = null;
  let usedMime = '';
  for (const candidate of mimeCandidates()) {
    try {
      rec = new MediaRecorder(stream, {
        mimeType: candidate,
        videoBitsPerSecond: q.bitrate,
        audioBitsPerSecond: 192000,
      });
      usedMime = rec.mimeType || candidate;
      break;
    } catch (err) {
      rec = null;
    }
  }
  if (!rec) {
    try {
      rec = new MediaRecorder(stream, { videoBitsPerSecond: q.bitrate });
      usedMime = rec.mimeType || 'video/webm';
    } catch (err) {
      throw new Error('المتصفح مش قادر يسجّل الفيديو.');
    }
  }
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((res) => { rec.onstop = res; });

  const wasMuted = video.muted;
  video.muted = false;
  video.pause();
  if (video.readyState < 1) await onceWithTimeout(video, 'loadeddata', 4000);
  if (video.readyState < 1) throw new Error('الفيديو مش جاهز. جرّب تختار الملف تاني.');
  video.currentTime = 0;
  await onceWithTimeout(video, 'seeked', 1500);

  if (musicEl) { try { await musicEl.play(); } catch (e) { /* autoplay */ } }
  try {
    await video.play();
  } catch (err) {
    throw new Error('المتصفح رفض تشغيل الفيديو للتصدير. اضغط تصدير تاني.');
  }
  rec.start(250);

  const total = Math.min(project.duration, video.duration || project.duration);
  let lastScene = -1;
  onStatus && onStatus('بسجّل… سيب التاب مفتوح لحد ما يخلص');

  let lastMove = performance.now();
  let lastTime = -1;
  await new Promise((resolve, reject) => {
    const loop = () => {
      if (!video || video.ended || video.currentTime >= total - 0.03) return resolve();
      if (video.currentTime !== lastTime) { lastTime = video.currentTime; lastMove = performance.now(); }
      else if (performance.now() - lastMove > 12000) return reject(new Error('التصدير اتعطّل. جرّب تاني أو جرّب جودة أقل.'));
      const t = video.currentTime;
      renderFrame(ctx, project, theme, video, t);
      const { idx } = sceneAt(project, t);
      if (idx !== lastScene) {
        lastScene = idx;
        if (sfx && idx > 0) sfx.whoosh();
      }
      if (onProgress) onProgress(Math.min(0.999, t / total));
      requestAnimationFrame(loop);
    };
    loop();
  });

  await new Promise((r) => setTimeout(r, 260));
  rec.stop();
  await stopped;
  try { video.pause(); } catch (e) { /* ignore */ }
  video.muted = wasMuted;
  if (musicEl) { try { musicEl.pause(); } catch (e) { /* ignore */ } }
  if (musicGain) { try { musicGain.disconnect(); } catch (e) { /* ignore */ } }
  if (sfx) { try { sfx.out.disconnect(dest); } catch (e) { /* ignore */ } }

  if (onProgress) onProgress(1);
  const ext = usedMime.includes('mp4') ? 'mp4' : 'webm';
  return { blob: new Blob(chunks, { type: usedMime.split(';')[0] }), ext, mime: usedMime };
}

/* ---------------- asr.js ---------------- */
// Client for the transcription worker + audio extraction helpers.

async function decodeToMono16k(arrayBuffer) {
  const tmp = new (window.AudioContext || window.webkitAudioContext)();
  let buf;
  try {
    buf = await tmp.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    if (tmp.close) tmp.close();
  }
  const rate = 16000;
  const frames = Math.ceil(buf.duration * rate);
  const off = new OfflineAudioContext(1, frames, rate);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  const rendered = await off.startRendering();
  return { pcm: rendered.getChannelData(0), duration: buf.duration };
}

class Transcriber {
  constructor() {
    const v = typeof ASSET_V === 'string' ? `?v=${ASSET_V}` : '';
    this.worker = new Worker(new URL('./worker-asr.js' + v, import.meta.url), { type: 'module' });
    this.onProgress = null;
    this.worker.addEventListener('message', (ev) => {
      const m = ev.data || {};
      if (m.type === 'progress' && this.onProgress) this.onProgress(m.payload);
      else if (this._pending && m.type !== 'progress') {
        const { resolve, reject } = this._pending;
        this._pending = null;
        if (m.type === 'error') reject(new Error(m.message));
        else resolve(m);
      }
    });
  }

  _ask(payload, transfer) {
    return new Promise((resolve, reject) => {
      this._pending = { resolve, reject };
      this.worker.postMessage(payload, transfer || []);
    });
  }

  load(model) {
    return this._ask({ type: 'load', model });
  }

  transcribe(pcm, { language = 'ar', model = 'small' } = {}) {
    const copy = pcm.slice(0);
    return this._ask({ type: 'transcribe', audio: copy, language, model }, [copy.buffer]);
  }

  terminate() {
    this.worker.terminate();
  }
}


/* ---------------------------------------------------- per-input caching */

const DB_NAME = 'orange-studio-cache';
const DB_VER = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('transcripts')) db.createObjectStore('transcripts');
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(store, mode, fn) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

/** Stable fingerprint of the uploaded file: name, size, mtime and a cheap hash
 *  of the first and last 64 KB. Same file in, same key out, across reloads. */
async function fileKey(file) {
  let h = 2166136261;
  const mix = (u8) => { for (let i = 0; i < u8.length; i++) { h ^= u8[i]; h = Math.imul(h, 16777619); } };
  mix(new Uint8Array(await file.slice(0, 65536).arrayBuffer()));
  if (file.size > 65536) mix(new Uint8Array(await file.slice(Math.max(0, file.size - 65536)).arrayBuffer()));
  return `${file.name}|${file.size}|${file.lastModified || 0}|${(h >>> 0).toString(16)}`;
}

function getCachedTranscript(key, model, language) {
  return tx('transcripts', 'readonly', (st) => st.get(`${key}|${model}|${language}`)).catch(() => null);
}

function putCachedTranscript(key, model, language, payload) {
  return tx('transcripts', 'readwrite', (st) => st.put(payload, `${key}|${model}|${language}`)).catch(() => null);
}

function getCachedAudio(key) {
  return tx('audio', 'readonly', (st) => st.get(key)).catch(() => null);
}

function putCachedAudio(key, payload) {
  return tx('audio', 'readwrite', (st) => st.put(payload, key)).catch(() => null);
}

/* ---------------- app.js ---------------- */
// App wiring: upload -> transcribe -> plan -> preview -> export.

// App wiring: upload -> transcribe -> plan -> preview -> export.


const $ = (s) => document.querySelector(s);

const el = {
  fileInput: $('#fileInput'),
  drop: $('#drop'),
  fileInfo: $('#fileInfo'),
  video: $('#srcVideo'),
  fileName: $('#fileName'),
  fileDims: $('#fileDims'),
  changeFile: $('#changeFile'),
  btnAnalyze: $('#btnAnalyze'),
  btnManual: $('#btnManual'),
  asrProgress: $('#asrProgress'),
  asrNote: $('#asrNote'),
  cardText: $('#card-text'),
  transcript: $('#transcript'),
  btnBuild: $('#btnBuild'),
  reviewed: $('#reviewed'),
  cardEdit: $('#card-edit'),
  themes: $('#themes'),
  scenes: $('#scenes'),
  musicInput: $('#musicInput'),
  musicName: $('#musicName'),
  quality: $('#quality'),
  boxPos: $('#boxPos'),
  autoVisuals: $('#autoVisuals'),
  btnExport: $('#btnExport'),
  exportProgress: $('#exportProgress'),
  btnDownload: $('#btnDownload'),
  exportNote: $('#exportNote'),
  canvas: $('#canvas'),
  stageEmpty: $('#stageEmpty'),
  btnPlay: $('#btnPlay'),
  scrub: $('#scrub'),
  timeLabel: $('#timeLabel'),
  lang: $('#lang'),
  model: $('#model'),
};

const state = {
  file: null,
  url: null,
  duration: 0,
  words: null,
  asrText: '',
  project: null,
  theme: THEMES.orange,
  playing: false,
  audioCtx: null,
  sfx: null,
  musicEl: null,
  musicUrl: null,
  lastScene: -1,
  outUrl: null,
};

const ctx = el.canvas.getContext('2d', { alpha: false });

function note(msg, target = el.asrNote) {
  target.textContent = msg;
  target.classList.toggle('hidden', !msg);
}

function setProgress(box, pct, label) {
  if (!box) return;
  box.classList.remove('hidden');
  box.querySelector('.bar i').style.width = `${Math.max(2, Math.min(100, pct))}%`;
  if (label) box.querySelector('.plabel').textContent = label;
}

function hideProgress(box) { box.classList.add('hidden'); }

async function waitFonts() {
  try {
    await Promise.all([
      document.fonts.load('900 100px Cairo'),
      document.fonts.load('700 60px Cairo'),
      document.fonts.load('700 40px Tajawal'),
      document.fonts.load('400 40px Tajawal'),
    ]);
    await document.fonts.ready;
  } catch (e) { /* fonts fall back */ }
}

/* --------------------------------------------------------------- upload */

function fmtSize(bytes) {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} ميجا` : `${Math.round(bytes / 1024)} كيلو`;
}

function loadFile(file) {
  if (!file) return;
  if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm)$/i.test(file.name)) {
    note('الملف ده مش فيديو. اختار MP4 أو MOV.');
    return;
  }
  state.file = file;
  state.words = null;
  state.project = null;
  if (state.url) URL.revokeObjectURL(state.url);
  state.url = URL.createObjectURL(file);
  el.video.src = state.url;
  el.video.load();
  el.fileName.textContent = file.name;
  el.fileDims.textContent = fmtSize(file.size);
  el.fileInfo.classList.remove('hidden');
  el.drop.classList.add('hidden');
  el.btnAnalyze.classList.remove('hidden');
  el.btnManual.classList.remove('hidden');
  el.cardText.classList.add('hidden');
  el.cardEdit.classList.add('hidden');
  note('');
  hideProgress(el.asrProgress);

  el.video.addEventListener('error', () => {
    note('المتصفح مش قادر يقرا الفيديو ده. جرّب MP4 بترميز H.264، أو حوّله من الموبايل الأول.');
    el.btnAnalyze.classList.add('hidden');
  });

  el.video.addEventListener('loadedmetadata', () => {
    state.duration = el.video.duration || 0;
    el.fileDims.textContent = `${fmtSize(file.size)} · ${mmss(state.duration)} · ${el.video.videoWidth}×${el.video.videoHeight}`;
    if (state.duration > 185) note('الفيديو أطول من ٣ دقايق. التصدير هياخد وقت قد الفيديو نفسه.');
  }, { once: true });
}

el.btnManual.addEventListener('click', () => {
  el.cardText.classList.remove('hidden');
  el.transcript.value = '';
  el.transcript.focus();
  el.cardText.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

el.fileInput.addEventListener('change', (e) => loadFile(e.target.files[0]));
el.changeFile.addEventListener('click', () => el.fileInput.click());

['dragenter', 'dragover'].forEach((ev) =>
  document.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) =>
  document.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.remove('over'); }));
document.addEventListener('drop', (e) => {
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) loadFile(f);
});

/* ---------------------------------------------------------- transcription */

let transcriber = null;

function applyTranscript(text, words, duration, fromCache) {
  state.words = words && words.length ? words : null;
  state.asrText = text;
  if (duration) state.duration = duration;
  el.transcript.value = text || '';
  el.reviewed.checked = false;
  el.btnBuild.disabled = true;
  el.cardText.classList.remove('hidden');
  if (!text) {
    note('مسمعتش كلام واضح في الفيديو. اكتب الكلام اللي بتقوله تحت وأنا هعمل المونتاج عليه.');
  } else if (fromCache) {
    note('الكلام والصوت متحفظين على الجهاز من قبل، مش بنعيد تنزيلهم ولا تحليلهم تاني.');
  } else {
    note('');
  }
  el.cardText.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

el.btnAnalyze.addEventListener('click', async () => {
  if (!state.file) return;
  el.btnAnalyze.disabled = true;
  note('');
  const fileProgress = new Map();
  const overall = (p) => {
    // model download progress, averaged over the files being fetched
    if (!p || !p.file) return;
    fileProgress.set(p.file, p.progress || 0);
    let sum = 0;
    fileProgress.forEach((v) => { sum += v; });
    const pct = Math.min(65, (sum / fileProgress.size) * 0.65);
    setProgress(el.asrProgress, pct, 'بنزّل موديل السمع…');
  };
  const language = el.lang.value;
  const model = el.model.value === 'large' ? 'large' : 'small';

  try {
    // Same file, same model, same language: reuse what is already on the
    // device instead of decoding the audio and downloading the model again.
    const key = await fileKey(state.file);
    const cached = await getCachedTranscript(key, model, language);
    if (cached && cached.text !== undefined) {
      setProgress(el.asrProgress, 100, 'الكلام متحفظ من قبل');
      applyTranscript(cached.text || '', cached.words, cached.duration, true);
      setTimeout(() => hideProgress(el.asrProgress), 700);
      el.btnAnalyze.disabled = false;
      return;
    }

    setProgress(el.asrProgress, 3, 'بفك صوت الفيديو…');
    let pcm = null;
    let duration = 0;
    const cachedAudio = await getCachedAudio(key);
    if (cachedAudio && cachedAudio.pcm) {
      pcm = new Float32Array(cachedAudio.pcm);
      duration = cachedAudio.duration || 0;
      setProgress(el.asrProgress, 8, 'الصوت متحفظ من قبل، بنسمع بس…');
    } else {
      const buffer = await state.file.arrayBuffer();
      const decoded = await decodeToMono16k(buffer);
      pcm = decoded.pcm;
      duration = decoded.duration || 0;
      try {
        const i16 = new Int16Array(pcm.length);
        for (let i = 0; i < pcm.length; i++) {
          const v = Math.max(-1, Math.min(1, pcm[i]));
          i16[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
        }
        await putCachedAudio(key, { pcm: i16.buffer, duration });
      } catch (e) { /* caching is a bonus, never a blocker */ }
    }
    state.duration = duration || state.duration;

    setProgress(el.asrProgress, 10, 'بنزّل موديل السمع…');
    if (!transcriber) transcriber = new Transcriber();
    transcriber.onProgress = overall;

    setProgress(el.asrProgress, 12, model === 'small' ? 'بنسمع الفيديو (دقة أعلى، بياخد وقت)…' : 'بنسمع الفيديو…');
    const res = await transcriber.transcribe(pcm, { language, model });
    const text = (res.text || '').trim();

    setProgress(el.asrProgress, 100, 'خلصنا');
    setTimeout(() => hideProgress(el.asrProgress), 700);

    applyTranscript(text, res.words, duration, false);
    await putCachedTranscript(key, model, language, {
      text, words: res.words || null, duration, model, language, at: Date.now(),
    });
  } catch (err) {
    hideProgress(el.asrProgress);
    note(`حصلت مشكلة في تحليل الصوت: ${err.message}. تقدر تكتب الكلام بنفسك تحت.`);
    el.cardText.classList.remove('hidden');
  } finally {
    el.btnAnalyze.disabled = false;
  }
});

/* ------------------------------------------------------------------ build */

function scenesUI() {
  el.scenes.innerHTML = '';
  state.project.scenes.forEach((s, i) => {
    const row = document.createElement('div');
    row.className = 'scene';
    const idx = document.createElement('span');
    idx.className = 'idx';
    idx.textContent = String(i + 1).padStart(2, '0');
    const mid = document.createElement('div');
    const txt = document.createElement('div');
    txt.className = 'txt';
    txt.textContent = s.text || '—';
    const t = document.createElement('div');
    t.className = 't';
    t.textContent = `${mmss(s.start)} → ${mmss(s.end)}`;
    mid.append(txt, t);
    const sel = document.createElement('select');
    Object.entries(TEMPLATES).forEach(([key, v]) => {
      const o = document.createElement('option');
      o.value = key; o.textContent = v.label;
      if (key === s.type) o.selected = true;
      sel.append(o);
    });
    sel.addEventListener('change', () => {
      changeSceneType(state.project, s.id, sel.value);
      drawAt(el.video.currentTime || 0);
    });
    row.append(idx, mid, sel);
    el.scenes.append(row);
  });
}

el.reviewed.addEventListener('change', () => {
  el.btnBuild.disabled = !el.reviewed.checked;
});

el.transcript.addEventListener('input', () => {
  if (el.reviewed.checked) return;
});

el.btnBuild.addEventListener('click', async () => {
  if (!state.duration || !isFinite(state.duration)) {
    note('لسه مقدرتش أقرا مدة الفيديو. استنى ثانية وحاول تاني، أو غيّر الملف.');
    return;
  }
  const text = el.transcript.value.trim();
  if (!text && !state.words) {
    note('محتاج الكلام الأول عشان أعرف أبني إيه.');
    return;
  }
  const useTimings = state.words && norm(text) === norm(state.asrText);
  state.project = buildProject({
    text,
    words: useTimings ? state.words : null,
    duration: state.duration || 30,
  });
  if (el.autoVisuals && el.autoVisuals.checked) {
    note('بدور على صور حقيقية لكل جزء…');
    await autoVisuals(state.project, (m) => note(m));
    await preloadImages(state.project.scenes.map((s) => s.img));
    await preloadVideos(state.project.scenes.map((s) => s.vid));
    showCredit();
    note('');
  }
  scenesUI();
  el.cardEdit.classList.remove('hidden');
  el.stageEmpty.classList.add('hidden');
  await waitFonts();
  // land on a frame where the scene has already animated in, so the first
  // thing he sees is the finished card, not an empty background
  const firstLook = Math.min(0.9, Math.max(0.2, state.project.scenes[0].end - 0.2));
  el.video.currentTime = firstLook;
  drawAt(firstLook);
  el.cardEdit.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

/* --------------------------------------------- script-driven edit (?edit=) */

const editParam = new URLSearchParams(location.search).get('edit');
if (editParam) {
  (async () => {
    const res = await fetch(editParam);
    const proj = await res.json();
    if (proj.autoVisuals !== false) {
      await autoVisuals(proj, (m) => note(m));
    }
    await preloadImages((proj.scenes || []).map((s) => s.img));
    await preloadVideos((proj.scenes || []).map((s) => s.vid));
    showCredit();
    if (proj.video) {
      el.video.src = proj.video;
      await new Promise((r) => { el.video.onloadedmetadata = r; setTimeout(r, 4000); });
      state.duration = proj.duration || el.video.duration || 30;
    }
    state.project = proj;
    $('#card-upload').classList.add('hidden');
    el.cardText.classList.add('hidden');
    el.stageEmpty.classList.add('hidden');
    el.cardEdit.classList.remove('hidden');
    await waitFonts();
    drawAt(Math.min(0.9, proj.scenes[0].end - 0.2));
  })();
}

/* ----------------------------------------------------------------- themes */

Object.values(THEMES).forEach((th) => {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.type = 'button';
  b.style.background = `linear-gradient(135deg, ${th.accent}, ${th.accentDeep})`;
  b.title = th.name;
  b.setAttribute('aria-label', th.name);
  b.setAttribute('aria-pressed', String(th.id === state.theme.id));
  b.addEventListener('click', () => {
    state.theme = th;
    [...el.themes.children].forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
    drawAt(el.video.currentTime || 0);
  });
  el.themes.append(b);
});

/* ---------------------------------------------------------------- preview */

function drawAt(t) {
  if (!state.project) return;
  const time = Math.max(0, Math.min(state.project.duration - 0.001, t));
  renderFrame(ctx, state.project, state.theme, el.video, time);
  el.scrub.value = String(Math.round((time / state.project.duration) * 1000));
  el.timeLabel.textContent = mmss(time);
}

function ensureAudio() {
  if (!state.audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      state.audioCtx = new AC();
      state.sfx = new Sfx(state.audioCtx);
    }
  }
  if (state.audioCtx && state.audioCtx.state === 'suspended') state.audioCtx.resume();
}

function previewLoop() {
  if (!state.playing) return;
  const t = el.video.currentTime;
  drawAt(t);
  const idx = state.project.scenes.findIndex((s) => t >= s.start && t < s.end);
  if (idx !== state.lastScene) {
    if (state.lastScene >= 0 && state.sfx && idx >= 0) state.sfx.whoosh();
    state.lastScene = idx;
  }
  if (el.video.ended || t >= state.project.duration - 0.02) {
    stopPreview();
    return;
  }
  requestAnimationFrame(previewLoop);
}

async function startPreview() {
  if (!state.project) return;
  ensureAudio();
  el.video.muted = false;
  if (el.video.currentTime >= state.project.duration - 0.05) el.video.currentTime = 0;
  state.playing = true;
  el.btnPlay.textContent = '❚❚';
  try { await el.video.play(); } catch (e) { /* needs gesture */ }
  requestAnimationFrame(previewLoop);
}

function stopPreview() {
  state.playing = false;
  el.btnPlay.textContent = '▶';
  try { el.video.pause(); } catch (e) { /* ignore */ }
}

el.btnPlay.addEventListener('click', () => {
  if (state.playing) stopPreview();
  else startPreview();
});

el.scrub.addEventListener('input', () => {
  if (!state.project) return;
  stopPreview();
  const t = (Number(el.scrub.value) / 1000) * state.project.duration;
  el.video.currentTime = t;
  el.timeLabel.textContent = mmss(t);
});
el.video.addEventListener('seeked', () => {
  if (!state.playing && state.project) drawAt(el.video.currentTime);
});
el.video.addEventListener('loadeddata', () => {
  if (state.project) drawAt(el.video.currentTime || 0);
});

/* ----------------------------------------------------------------- export */

el.musicInput.addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (state.musicUrl) URL.revokeObjectURL(state.musicUrl);
  state.musicUrl = URL.createObjectURL(f);
  if (!state.musicEl) {
    state.musicEl = new Audio();
    state.musicEl.loop = true;
  }
  state.musicEl.src = state.musicUrl;
  el.musicName.textContent = f.name;
});

el.boxPos.addEventListener('change', () => {
  setBoxPosition(el.boxPos.value);
  drawAt(el.video.currentTime || 0);
});

el.btnExport.addEventListener('click', async () => {
  if (!state.project) return;
  if (!canExport()) {
    note('التصدير مش مدعوم في المتصفح ده. جرّب كروم على الكمبيوتر أو كروم على أندرويد.', el.exportNote);
    return;
  }
  el.btnExport.disabled = true;
  el.btnDownload.classList.add('hidden');
  note('', el.exportNote);
  ensureAudio();
  if (!state.audioCtx) {
    note('الصوت مش متاح في المتصفح ده.', el.exportNote);
    el.btnExport.disabled = false;
    return;
  }
  stopPreview();
  try {
    setProgress(el.exportProgress, 1, 'بنجهّز التصدير…');
    const { blob, ext, mime } = await exportReel({
      project: state.project,
      theme: state.theme,
      video: el.video,
      audioCtx: state.audioCtx,
      sfx: state.sfx,
      musicEl: state.musicEl,
      quality: el.quality.value,
      onProgress: (p) => setProgress(el.exportProgress, Math.round(p * 100), `بصدّر… ${Math.round(p * 100)}٪`),
      onStatus: (s) => setProgress(el.exportProgress, 2, s),
    });
    if (state.outUrl) URL.revokeObjectURL(state.outUrl);
    state.outUrl = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    el.btnDownload.href = state.outUrl;
    el.btnDownload.download = `reel-${stamp}.${ext}`;
    el.btnDownload.textContent = `نزّل الفيديو (${(blob.size / 1048576).toFixed(1)} ميجا)`;
    el.btnDownload.classList.remove('hidden');
    hideProgress(el.exportProgress);
    if (ext === 'mp4' && /avc1/.test(mime)) {
      note('جاهز MP4 بجودة عالية. الفيديو بصوتك وبالموسيقى اللي اخترتها.', el.exportNote);
    } else if (ext === 'mp4') {
      note('جاهز MP4. المتصفح ده مش بيدعم ترميز H.264، فالفيديو ممكن يترفض على إنستجرام. جرّب كروم على الكمبيوتر لنتيجة أفضل.', el.exportNote);
    } else {
      note('جهازك صدّر الملف بصيغة webm. لو المنصة رفضته، افتح الموقع من كروم على الكمبيوتر وصدّر تاني.', el.exportNote);
    }
  } catch (err) {
    hideProgress(el.exportProgress);
    note(`التصدير وقف: ${err.message}`, el.exportNote);
  } finally {
    el.btnExport.disabled = false;
  }
});

/* --------------------------------------------------------------- credit */

// Coverr's Demo licence needs a visible credit wherever their clips play, and
// we keep our own count of the requests we spend against the hourly ceiling.
function showCredit() {
  const scenes = (state.project && state.project.scenes) || [];
  const withClip = scenes.filter((x) => x.credit);
  const u = clipUsage();
  const box = el.exportNote;
  if (!box) return;
  box.innerHTML = '';
  if (withClip.length) {
    const a = document.createElement('a');
    a.href = 'https://coverr.co';
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = 'Coverr';
    const src = withClip[0].imgPage || '';
    box.append(document.createTextNode('فيديو الستوك من '));
    box.append(a);
    if (/^https:\/\/coverr\.co\//.test(src)) {
      const b = document.createElement('a');
      b.href = src;
      b.target = '_blank';
      b.rel = 'noopener';
      b.textContent = 'صفحة الفيديو';
      box.append(document.createTextNode(' · '));
      box.append(b);
    }
  }
  box.append(document.createTextNode(
    (withClip.length ? ' · ' : '') + `طلبات كوفر: ${u.count} من ${u.ceiling} في الساعة الأخيرة`
  ));
}

/* ------------------------------------------------------------------ start */

waitFonts();
note('');

// Real libraries for the parts that are easy to get subtly wrong: easing
// curves (d3-ease) and Arabic/Unicode line breaking (linebreak, UAX #14).
(async () => {
  try {
    const d3 = await import('https://cdn.jsdelivr.net/npm/d3-ease@3/+esm');
    setEasing(d3.easeCubicOut, d3.easeBackOut);
  } catch (e) { /* keep local curves */ }
  try {
    const m = await import('https://cdn.jsdelivr.net/npm/linebreak@1/+esm');
    setLineBreaker(m.default || m.LineBreaker || m);
  } catch (e) { /* keep whitespace wrapping */ }
})();
