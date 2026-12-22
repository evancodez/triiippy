// Makes many films from WAVs and goes through each one without drawing it, looking for numbers that aren't numbers, scenes too short or too long, and repeats.
//   node tools/films.mjs a.wav b.wav ... [--films 8]
import { listen } from '../src/audio/listen.js';
import { filmOf } from '../src/film/film.js';
import { readWav } from './hear.mjs';
const argv = process.argv.slice(2), at = argv.indexOf('--films'), many = at < 0 ? 8 : +argv[at + 1], view = { w: 1920, h: 1080 };
for (const file of at < 0 ? argv : argv.slice(0, at)) {
  const song = listen(...readWav(file)), used = {}; let bad = 0, frames = 0, slowest = 0, short = 1e9, long = 0, clock;
  for (let seed = 1; seed <= many; seed++) {
    const film = filmOf(song, seed, clock); clock = film.clock;
    film.plan.scenes.forEach((s, i, all) => { used[s.world] = (used[s.world] || 0) + 1; short = Math.min(short, s.len); long = Math.max(long, s.len); if (s.world === all[i - 1]?.world) console.log(`  film ${seed}: ${s.world} twice in a row at ${film.clock.timeAt(s.w0).toFixed(1)}`); });
    for (let t = 0; t < song.duration; t += .5) {
      const a = performance.now(), f = film.frame(t, view); slowest = Math.max(slowest, performance.now() - a); frames++;
      for (const p of [f.main, f.window]) if (p && !([p.S, p.vp, p.projector, ...p.items.flatMap(i => [i.G, i.P])].every(x => x.every(Number.isFinite)))) { if (!bad++) console.log(`  film ${seed}: a number is broken at ${t} in ${f.scene.world}`); }
    }
  }
  console.log(`${file.split('/').pop()}: ${many} films, ${frames} moments, ${bad} broken, scenes ${short.toFixed(1)} to ${long.toFixed(1)}s, slowest moment ${slowest.toFixed(1)} ms.  ` + Object.entries(used).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
}
