// Speech-to-text worker. Runs Whisper locally in the browser through
// transformers.js (Hugging Face's JS port of the ONNX runtime), so the video
// never leaves the device.

import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

env.allowLocalModels = false;
env.useBrowserCache = true;

let asr = null;
let loadedModel = '';

const MODELS = {
  small: 'onnx-community/whisper-small',
  large: 'onnx-community/whisper-large-v3-turbo',
};

async function ensure(modelKey) {
  const id = MODELS[modelKey] || MODELS.small;
  if (asr && loadedModel === id) return;
  asr = await pipeline('automatic-speech-recognition', id, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p) => {
      self.postMessage({ type: 'progress', payload: p });
    },
  });
  loadedModel = id;
}

function splitChunks(chunks) {
  // Whisper returns timed segments; word mode returns timed words. Either way
  // we spread each segment's time range over its words by length.
  const out = [];
  if (!chunks) return out;
  for (const c of chunks) {
    const text = (c.text || '').trim();
    if (!text) continue;
    const ts = c.timestamp || [];
    const s = typeof ts[0] === 'number' ? ts[0] : 0;
    const e = typeof ts[1] === 'number' ? ts[1] : s + 0.3;
    const words = text.split(/\s+/).filter(Boolean);
    const total = words.reduce((a, w) => a + w.length, 0) || 1;
    let t = s;
    for (const w of words) {
      const d = Math.max(0.05, ((w.length / total) * (e - s)));
      out.push({ w, s: +t.toFixed(3), e: +(t + d).toFixed(3) });
      t += d;
    }
  }
  return out;
}

self.addEventListener('message', async (ev) => {
  const msg = ev.data || {};
  try {
    if (msg.type === 'load') {
      await ensure(msg.model);
      self.postMessage({ type: 'ready' });
      return;
    }
    if (msg.type === 'transcribe') {
      await ensure(msg.model);
      const audio = msg.audio;
      const baseOpts = {
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
      };
      if (msg.language && msg.language !== 'auto') baseOpts.language = msg.language;
      let result;
      try {
        result = await asr(audio, { ...baseOpts, return_timestamps: 'word' });
      } catch (e) {
        result = await asr(audio, { ...baseOpts, return_timestamps: true });
      }
      self.postMessage({
        type: 'done',
        text: (result.text || '').trim(),
        words: splitChunks(result.chunks),
      });
      return;
    }
  } catch (err) {
    self.postMessage({ type: 'error', message: String((err && err.message) || err) });
  }
});
