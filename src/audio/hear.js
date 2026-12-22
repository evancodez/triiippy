// A dropped file in, a heard song out: { song (audio/listen.js), buffer (to play) }
import { RATE } from './listen.js';
export async function hear(bytes, context, say = () => {}) {
  const buffer = await context.decodeAudioData(bytes.slice(0)); say(.12);
  const off = new OfflineAudioContext(2, Math.ceil(buffer.duration * RATE), RATE), src = off.createBufferSource(); src.buffer = buffer; src.connect(off.destination); src.start();
  const small = await off.startRendering(); say(.2);
  const left = small.getChannelData(0).slice(), right = (small.numberOfChannels > 1 ? small.getChannelData(1) : left).slice();
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const song = await new Promise((ok, no) => { worker.onmessage = ({ data }) => { if (data.song) ok(data.song); else if (data.error) no(new Error(data.error)); else say(.2 + .8 * data.done); }; worker.onerror = e => no(new Error(e.message || 'the listener stopped')); worker.postMessage({ left, right }, right.buffer === left.buffer ? [left.buffer] : [left.buffer, right.buffer]); });
  worker.terminate(); return { song, buffer };
}
