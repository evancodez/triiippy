// Prints what the listener hears in a WAV (16-bit, 22050 Hz, stereo):  node tools/hear.mjs song.wav
// macOS can make one from any song: afconvert -f WAVE -d LEI16@22050 -c 2 song.mp3 song.wav
import { readFileSync } from 'node:fs';
import { listen } from '../src/audio/listen.js';
export function readWav(file) {
  const b = readFileSync(file); let at = 12; while (b.toString('latin1', at, at + 4) !== 'data') at += 8 + b.readUInt32LE(at + 4) + (b.readUInt32LE(at + 4) & 1);
  const n = Math.min(b.readUInt32LE(at + 4), b.length - at - 8) >> 2, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = b.readInt16LE(at + 8 + i * 4) / 32768; R[i] = b.readInt16LE(at + 10 + i * 4) / 32768; } return [L, R];
}
if (process.argv[1].endsWith('hear.mjs')) {
  const t = Date.now(), a = listen(...readWav(process.argv[2])), m = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  console.log(`${process.argv[2].split('/').pop()}: heard in ${((Date.now() - t) / 1000).toFixed(1)} s. ${a.bpm.toFixed(1)} bpm, ${a.meter}/4 (3: ${a.meterScores[0].toFixed(2)}, 4: ${a.meterScores[1].toFixed(2)}), bar ${a.barLen.toFixed(2)} s, ${a.strong.length} strong beats, ${a.key}, drums ${a.drums.toFixed(2)}, starts ${a.start.toFixed(2)}`);
  for (const s of a.sections) console.log(`  ${m(s.t0)}-${m(s.t1)}  ${'ABCDEFGHIJKLMNOPQRS'[s.label]}${s.times}  bars ${String(s.bars).padStart(2)}  loud ${s.loud.toFixed(2)} low ${s.low.toFixed(2)} bright ${s.bright.toFixed(2)} dense ${s.dense.toFixed(2)}  jump ${s.jump.toFixed(2)}`);
  console.log('  arrivals', a.arrivals.map(x => `${m(x.t)}(${x.size.toFixed(2)})`).join(' '), '\n  builds', a.builds.map(x => `${m(x.t0)}+${x.bars}`).join(' '), '\n  stops', a.rests.map(x => `${m(x.t0)}/${(x.t1 - x.t0).toFixed(2)}`).join(' '));
  console.log('  chords', a.harmony.slice(0, 24).map(h => h.name).join(' '), `(${a.harmony.length})`, '\n  phrases', a.lines.length, a.lines.slice(0, 14).map(l => `${m(l.t0)}-${m(l.t1)}`).join(' '), ' notes', a.notes.length);
}
