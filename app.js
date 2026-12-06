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

/** Wrap Arabic text to lines that fit maxWidth, honouring word order. */
function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = tokenize(text);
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
    if (!next || sentenceBreak || commaBreak || gap > 0.5 || cur.length >= 8 || dur > 4.2) flush();
  }
  flush();
  return beats;
}

function splitLongBeats(beats, maxLen = 4.2) {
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
// Canvas renderer. One function draws any frame of the edit at time t, so the
// preview and the export use exactly the same pixels.


const W = CANVAS.w;
const H = CANVAS.h;
const TRANS = 0.36;

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutBack = (t) => {
  const c = 1.70158, p = clamp01(t) - 1;
  return 1 + (c + 1) * p * p * p + c * p * p;
};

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

function grid(ctx, theme, cell = 96, lineWidth = 2) {
  ctx.save();
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = lineWidth;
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

function drawVideoCover(ctx, video, { x = 0, y = 0, w = W, h = H, zoom = 1 } = {}) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return false;
  const scale = Math.max(w / vw, h / vh) * zoom;
  const dw = vw * scale, dh = vh * scale;
  ctx.drawImage(video, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return true;
}

/* ---------------------------------------------------------------- captions */

function captionChunks(words, maxWords = 3, maxChars = 18) {
  const chunks = [];
  let cur = [];
  let chars = 0;
  for (const w of words) {
    if (cur.length && (cur.length >= maxWords || chars + w.w.length > maxChars)) {
      chunks.push(cur); cur = []; chars = 0;
    }
    cur.push(w); chars += w.w.length + 1;
  }
  if (cur.length) chunks.push(cur);
  return chunks.map((ws) => ({ words: ws, start: ws[0].s, end: ws[ws.length - 1].e }));
}

function chunkLines(ctx, chunk, maxWidth, fontSize) {
  ctx.font = `900 ${fontSize}px ${FONTS.display}`;
  const lines = [];
  let cur = [];
  let width = 0;
  const space = ctx.measureText(' ').width;
  for (const w of chunk.words) {
    const ww = ctx.measureText(w.w).width;
    if (cur.length && width + space + ww > maxWidth) { lines.push(cur); cur = []; width = 0; }
    width += (cur.length ? space : 0) + ww;
    cur.push(w);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

function drawKaraoke(ctx, chunk, t, theme) {
  const maxWidth = 900;
  let fontSize = 88;
  let lines = chunkLines(ctx, chunk, maxWidth, fontSize);
  while (lines.length > 2 && fontSize > 48) {
    fontSize -= 6;
    lines = chunkLines(ctx, chunk, maxWidth, fontSize);
  }
  ctx.font = `900 ${fontSize}px ${FONTS.display}`;
  const space = ctx.measureText(' ').width;
  const lh = fontSize * 1.22;
  const cx = W / 2;
  const lastBaseline = H - 250;
  const firstBaseline = lastBaseline - (lines.length - 1) * lh;

  // which word is being spoken right now
  let active = null;
  for (const w of chunk.words) if (t >= w.s - 0.02) active = w;

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.direction = 'rtl';

  lines.forEach((line, li) => {
    const widths = line.map((w) => ctx.measureText(w.w).width);
    const total = widths.reduce((a, b) => a + b, 0) + space * (line.length - 1);
    let x = cx + total / 2;
    const baseline = firstBaseline + li * lh;
    const placed = line.map((w, i) => {
      const wx = x - widths[i];
      x = wx - space;
      return { w, x: wx, ww: widths[i] };
    });
    // highlight pill behind the active word
    const act = placed.find((p) => p.w === active);
    if (act) {
      ctx.fillStyle = theme.accent;
      rr(ctx, act.x - 14, baseline - fontSize * 0.92, act.ww + 28, fontSize * 1.24, 16);
      ctx.fill();
    }
    for (const p of placed) {
      ctx.font = `900 ${fontSize}px ${FONTS.display}`;
      ctx.textAlign = 'left';
      if (p === act) {
        ctx.fillStyle = theme.onAccent;
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillText(p.w.w, p.x + 3, baseline + 4);
        ctx.fillStyle = '#FFFFFF';
      }
      ctx.fillText(p.w.w, p.x, baseline);
    }
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ scenes */

function sceneHook(ctx, scene, t, theme, video, project, time) {
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, W, H);
  grid(ctx, theme, 96);

  // decorative squares top-left
  const squares = [0, 1, 2, 3];
  squares.forEach((i) => {
    const p = easeOut((t - 0.02 - i * 0.05) / 0.3);
    if (p <= 0) return;
    const sx = 92 + (i % 2) * 84;
    const sy = 300 + Math.floor(i / 2) * 84;
    ctx.globalAlpha = p;
    ctx.fillStyle = i === 3 ? theme.ink : theme.paper;
    rr(ctx, sx, sy, 68, 68, 16);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  const px = 76, py = 620, pw = W - 152, ph = 660;
  const pp = easeOut(t / 0.32);
  ctx.save();
  ctx.globalAlpha = pp;
  ctx.fillStyle = 'rgba(16,12,8,0.16)';
  rr(ctx, px + 14, py + 18, pw, ph, 56); ctx.fill();
  ctx.fillStyle = theme.paper;
  rr(ctx, px, py, pw, ph, 56); ctx.fill();
  ctx.restore();

  const { size, lines } = fitFont(ctx, scene.text, {
    maxWidth: pw - 110, maxLines: 3, start: 108, min: 52, weight: 900, family: FONTS.display,
  });
  ctx.save();
  ctx.font = `900 ${size}px ${FONTS.display}`;
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillStyle = theme.ink;
  const lh = size * 1.2;
  const startY = py + ph / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((line, i) => {
    const p = easeOut((t - 0.14 - i * 0.1) / 0.42);
    if (p <= 0) return;
    const baseline = startY + i * lh + size * 0.34;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px + 20, baseline - size * 1.05, pw - 40, size * 1.35);
    ctx.clip();
    ctx.globalAlpha = p;
    ctx.fillText(line, W / 2, baseline + (1 - p) * size * 0.9);
    ctx.restore();
  });
  ctx.restore();

  // keyword chips
  const chips = (scene.keywords || []).slice(0, 3);
  ctx.save();
  ctx.font = `700 40px ${FONTS.body}`;
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  let totalW = 0;
  const pads = chips.map((c) => ctx.measureText(c).width + 56);
  totalW = pads.reduce((a, b) => a + b, 0) + Math.max(0, chips.length - 1) * 18;
  let x = W / 2 + totalW / 2;
  chips.forEach((c, i) => {
    const p = easeOut((t - 0.34 - i * 0.12) / 0.34);
    const w = pads[i];
    x -= w;
    if (p > 0) {
      ctx.globalAlpha = p;
      ctx.fillStyle = theme.ink;
      rr(ctx, x, 1360 - (1 - p) * 20, w, 72, 36); ctx.fill();
      ctx.fillStyle = theme.paper;
      ctx.fillText(c, x + w / 2, 1408 - (1 - p) * 20);
      ctx.globalAlpha = 1;
    }
    x -= 18;
  });
  ctx.restore();

  mark(ctx, W - 140, 140, 68, theme);
}

function sceneTitle(ctx, scene, t, theme, video) {
  ctx.fillStyle = theme.ink;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 120) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  ctx.stroke();
  ctx.restore();

  const text = scene.title || scene.text;
  const { size, lines } = fitFont(ctx, text, {
    maxWidth: W - 200, maxLines: 2, start: 200, min: 90, weight: 900, family: FONTS.display,
  });
  const p = easeOutBack(t / 0.42);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(0.9 + 0.1 * p, 0.9 + 0.1 * p);
  ctx.globalAlpha = clamp01(t / 0.22);
  ctx.font = `900 ${size}px ${FONTS.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  const lh = size * 1.1;
  lines.forEach((line, i) => {
    ctx.fillStyle = theme.accent;
    ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lh);
  });
  // underline sweep
  const up = easeOut((t - 0.2) / 0.45);
  const barW = Math.min(W - 260, ctx.measureText(lines[0] || '').width + 40) * up;
  ctx.fillStyle = theme.paper;
  rr(ctx, -barW / 2, (lines.length / 2) * lh + 40, barW, 12, 6);
  ctx.fill();
  ctx.restore();
}

function sceneGrid(ctx, scene, t, theme) {
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, W, H);
  grid(ctx, theme, 90);

  const chips = (scene.keywords || []).slice(0, 6);
  if (!chips.length) chips.push(...tokenize(scene.text).slice(0, 4));

  ctx.save();
  ctx.font = `900 52px ${FONTS.display}`;
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillStyle = theme.ink;
  const head = fitFont(ctx, scene.title || scene.text, { maxWidth: W - 220, maxLines: 1, start: 52, min: 34, weight: 900, family: FONTS.display });
  ctx.font = `900 ${head.size}px ${FONTS.display}`;
  ctx.fillText(head.lines[0] || '', W / 2, 330);
  ctx.restore();

  const cols = 2;
  const rows = Math.ceil(chips.length / cols);
  const cw = 400, chh = 236, gap = 40;
  const totalW = cols * cw + (cols - 1) * gap;
  const startX = W / 2 + totalW / 2;
  const startY = 430 + (3 - rows) * 40;

  chips.forEach((c, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX - (col + 1) * cw - col * gap;
    const y = startY + row * (chh + gap);
    const p = easeOutBack((t - 0.06 - i * 0.09) / 0.4);
    if (p <= 0) return;
    const isAccent = i === chips.length - 1 && chips.length > 2;
    ctx.save();
    ctx.globalAlpha = clamp01(p);
    ctx.translate(x + cw / 2, y + chh / 2);
    ctx.scale(0.9 + 0.1 * p, 0.9 + 0.1 * p);
    ctx.fillStyle = isAccent ? theme.ink : theme.paper;
    rr(ctx, -cw / 2, -chh / 2, cw, chh, 30);
    ctx.fill();
    if (!isAccent) { ctx.strokeStyle = theme.ink; ctx.lineWidth = 3; ctx.stroke(); }
    ctx.font = `900 58px ${FONTS.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillStyle = isAccent ? theme.paper : theme.ink;
    const fitted = fitFont(ctx, c, { maxWidth: cw - 50, maxLines: 2, start: 58, min: 30, weight: 900, family: FONTS.display });
    ctx.font = `900 ${fitted.size}px ${FONTS.display}`;
    fitted.lines.forEach((line, li) => {
      ctx.fillText(line, 0, (li - (fitted.lines.length - 1) / 2) * fitted.size * 1.15);
    });
    ctx.restore();
  });
}

function sceneList(ctx, scene, t, theme) {
  ctx.fillStyle = theme.ink;
  ctx.fillRect(0, 0, W, H);
  grid(ctx, theme, 120);

  const items = (scene.items && scene.items.length ? scene.items : [{ text: scene.text, start: scene.start, end: scene.end }]).slice(0, 6);
  const cw = W - 140;
  const rowH = items.length <= 3 ? 190 : items.length === 4 ? 175 : 160;
  const chh = Math.min(1420, 300 + (items.length - 1) * rowH + 140);
  const cx = 70, cy = (H - chh) / 2;

  const p0 = easeOut(t / 0.3);
  ctx.save();
  ctx.globalAlpha = p0;
  ctx.translate(0, (1 - p0) * 60);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, cx + 16, cy + 20, cw, chh, 44); ctx.fill();
  ctx.fillStyle = theme.paper;
  rr(ctx, cx, cy, cw, chh, 44); ctx.fill();
  ctx.restore();

  // window dots
  [theme.accent, theme.accentDeep, theme.ink].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(cx + cw - 58 - i * 40, cy + 52, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  // header title
  ctx.save();
  ctx.font = `900 50px ${FONTS.display}`;
  ctx.textAlign = 'right';
  ctx.direction = 'rtl';
  ctx.fillStyle = theme.ink;
  const headText = /خطو/.test(scene.text || '') ? 'الخطوات' : 'النقاط';
  const head = fitFont(ctx, headText, { maxWidth: cw - 240, maxLines: 1, start: 50, min: 30, weight: 900, family: FONTS.display });
  ctx.font = `900 ${head.size}px ${FONTS.display}`;
  ctx.fillText(head.lines[0] || '', cx + cw - 40, cy + 190);
  ctx.fillStyle = theme.accent;
  const hw = Math.min(300, ctx.measureText(head.lines[0] || '').width);
  rr(ctx, cx + cw - 40 - hw, cy + 208, hw, 10, 5);
  ctx.fill();
  ctx.restore();

  const top = cy + 290;
  items.forEach((item, i) => {
    const y = top + i * rowH;
    const local = t + scene.start;
    const appear = clamp01((local - item.start) / 0.35 + 0.35);
    if (appear <= 0) return;
    const isActive = local >= item.start && local <= item.end;
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.translate((1 - appear) * 60, 0);
    if (isActive) {
      ctx.fillStyle = theme.accentSoft;
      rr(ctx, cx + 28, y - rowH * 0.34, cw - 56, rowH * 0.86, 22);
      ctx.fill();
    }
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(cx + cw - 82, y, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `900 34px ${FONTS.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.onAccent;
    ctx.fillText(String(i + 1), cx + cw - 82, y + 2);

    ctx.font = `700 40px ${FONTS.body}`;
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';
    ctx.fillStyle = theme.ink;
    const lines = wrapLines(ctx, item.text, cw - 240, 2);
    lines.forEach((line, li) => {
      ctx.fillText(line, cx + cw - 140, y - (lines.length - 1) * 22 + li * 48 + 4);
    });
    ctx.restore();
  });
}

function sceneQuote(ctx, scene, t, theme) {
  ctx.fillStyle = theme.ink;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.18;
  grid(ctx, theme, 140);
  ctx.restore();

  const p = easeOut(t / 0.4);
  ctx.save();
  ctx.globalAlpha = p;
  ctx.fillStyle = theme.accent;
  ctx.font = `900 260px ${FONTS.display}`;
  ctx.textAlign = 'right';
  ctx.direction = 'rtl';
  ctx.fillText('”', W - 130, 620);
  ctx.restore();

  const { size, lines } = fitFont(ctx, scene.text, {
    maxWidth: W - 220, maxLines: 5, start: 96, min: 48, weight: 700, family: FONTS.body,
  });
  ctx.save();
  ctx.font = `700 ${size}px ${FONTS.body}`;
  ctx.textAlign = 'right';
  ctx.direction = 'rtl';
  ctx.fillStyle = theme.paper;
  const lh = size * 1.5;
  const startY = 780;
  lines.forEach((line, i) => {
    const lp = easeOut((t - 0.08 - i * 0.08) / 0.4);
    if (lp <= 0) return;
    ctx.globalAlpha = lp;
    ctx.fillText(line, W - 110, startY + i * lh + (1 - lp) * 30);
  });
  ctx.restore();
}

function sceneTalking(ctx, scene, t, theme, video, project, time) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const d = Math.max(0.1, scene.end - scene.start);
  const zoom = 1.02 + 0.05 * (t / d);
  drawVideoCover(ctx, video, { zoom });

  // bottom gradient for caption legibility
  const g = ctx.createLinearGradient(0, H * 0.5, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0.86)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.5, W, H * 0.5);

  // overall progress
  const prog = clamp01(time / (project.duration || 1));
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(W - prog * W, 0, prog * W, 10);

  // keyword chips
  const chips = (scene.keywords || []).slice(0, 2);
  ctx.save();
  ctx.font = `700 36px ${FONTS.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  chips.forEach((c, i) => {
    const p = easeOut((t - 0.2 - i * 0.14) / 0.35);
    if (p <= 0) return;
    const w = ctx.measureText(c).width + 52;
    const x = W - 90 - w;
    const y = 150 + i * 84 - (1 - p) * 24;
    ctx.globalAlpha = p;
    ctx.fillStyle = theme.accent;
    rr(ctx, x, y, w, 64, 32); ctx.fill();
    ctx.fillStyle = theme.onAccent;
    ctx.fillText(c, x + w / 2, y + 34);
    ctx.globalAlpha = 1;
  });
  ctx.restore();

  const chunks = captionChunks(scene.words || []);
  if (chunks.length) {
    let chunk = chunks[chunks.length - 1];
    for (const c of chunks) if (time >= c.start - 0.05) chunk = c;
    drawKaraoke(ctx, chunk, time, theme);
  }
}

function sceneOutro(ctx, scene, t, theme) {
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, W, H);
  grid(ctx, theme, 96);

  const { size, lines } = fitFont(ctx, scene.text, {
    maxWidth: W - 180, maxLines: 4, start: 110, min: 50, weight: 900, family: FONTS.display,
  });
  ctx.save();
  ctx.font = `900 ${size}px ${FONTS.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillStyle = theme.ink;
  const lh = size * 1.2;
  lines.forEach((line, i) => {
    const p = easeOut((t - 0.1 - i * 0.1) / 0.4);
    if (p <= 0) return;
    ctx.globalAlpha = p;
    ctx.fillText(line, W / 2, H / 2 + (i - (lines.length - 1) / 2) * lh + (1 - p) * 40);
  });
  ctx.restore();

  const bp = easeOut((t - 0.5) / 0.4);
  if (bp > 0) {
    ctx.save();
    ctx.globalAlpha = bp;
    ctx.fillStyle = theme.ink;
    rr(ctx, W / 2 - 190, H - 420, 380, 92, 46); ctx.fill();
    ctx.font = `700 40px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillStyle = theme.paper;
    ctx.fillText('ستوديو برتقالي', W / 2, H - 372);
    ctx.restore();
  }
}

const RENDERERS = {
  hook: sceneHook,
  title: sceneTitle,
  grid: sceneGrid,
  list: sceneList,
  quote: sceneQuote,
  talking: sceneTalking,
  outro: sceneOutro,
};

function drawScene(ctx, scene, tLocal, theme, video, project, time) {
  const fn = RENDERERS[scene.type] || RENDERERS.talking;
  if (scene.type === 'talking') {
    fn(ctx, scene, tLocal, theme, video, project, time);
    return;
  }
  const d = Math.max(0.4, scene.end - scene.start);
  const k = 1 + 0.028 * Math.min(1, tLocal / d);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(k, k);
  ctx.translate(-W / 2, -H / 2);
  fn(ctx, scene, tLocal, theme, video, project, time);
  ctx.restore();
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
      const off = (1 - p) * 220;
      ctx.translate(0, off);
      drawScene(ctx, scene, tLocal, theme, video, project, time);
      ctx.restore();
      ctx.fillStyle = theme.accent;
      ctx.fillRect(0, off - 16, W, 16);
    } else if (scene.trans === 'zoom') {
      ctx.globalAlpha = 0.4 + 0.6 * p;
      ctx.translate(W / 2, H / 2);
      const s = 1.08 - 0.08 * p;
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
      ctx.fillRect(W - w - 10, 0, 10, H);
    }
    ctx.restore();
    return;
  }

  drawScene(ctx, scene, tLocal, theme, video, project, time);
  ctx.restore();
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
    this.worker = new Worker(new URL('./worker-asr.js', import.meta.url), { type: 'module' });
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

  transcribe(pcm, { language = 'ar', model = 'base' } = {}) {
    const copy = pcm.slice(0);
    return this._ask({ type: 'transcribe', audio: copy, language, model }, [copy.buffer]);
  }

  terminate() {
    this.worker.terminate();
  }
}

/* ---------------- app.js ---------------- */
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
  cardEdit: $('#card-edit'),
  themes: $('#themes'),
  scenes: $('#scenes'),
  musicInput: $('#musicInput'),
  musicName: $('#musicName'),
  quality: $('#quality'),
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

  try {
    setProgress(el.asrProgress, 3, 'بفك صوت الفيديو…');
    const buffer = await state.file.arrayBuffer();
    const { pcm, duration } = await decodeToMono16k(buffer);
    state.duration = duration || state.duration;

    setProgress(el.asrProgress, 10, 'بنزّل موديل السمع…');
    if (!transcriber) transcriber = new Transcriber();
    transcriber.onProgress = overall;

    const language = el.lang.value;
    const model = el.model.value;
    setProgress(el.asrProgress, 12, model === 'small' ? 'بنسمع الفيديو (دقة أعلى، بياخد وقت)…' : 'بنسمع الفيديو…');
    const res = await transcriber.transcribe(pcm, { language, model });
    const text = (res.text || '').trim();
    state.words = res.words && res.words.length ? res.words : null;
    state.asrText = text;

    setProgress(el.asrProgress, 100, 'خلصنا');
    setTimeout(() => hideProgress(el.asrProgress), 700);

    el.transcript.value = text || '';
    el.cardText.classList.remove('hidden');
    if (!text) {
      note('مسمعتش كلام واضح في الفيديو. اكتب الكلام اللي بتقوله تحت وأنا هعمل المونتاج عليه.');
    } else {
      note('');
    }
    el.cardText.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

/* ------------------------------------------------------------------ start */

waitFonts();
note('');
