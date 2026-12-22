// Directs the film. In goes what was heard, out comes a list of scenes, each starting on a bar, and which flat pattern stands between every two of them.
//
// How it thinks:
//   A scene lasts about a phrase or two: shorter where the song is big, longer where it's calm. Something in it changes every few bars.
//   Every world is left and entered through a flat pattern: the picture closes into it (lock), and on the beat it turns out to be the next place (crack).
//   When something big is coming, the film goes flat early and holds its breath, the lines doubling, until it lands.
//   When a part of the song comes back, so does its world, taken further.
//   One quiet, sung passage is the ghost. One is the pattern that grows. The ending goes back out through everything there was.
import { LOOK, DOORS } from './looks.js';
import { shots } from './worlds.js';
import { clamp, lerp } from './picture.js';

export const dice = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// Worlds good enough to land the biggest moment on, and how good
const HERO = { torus: 1.25, blocks: 1.3, columns: 1.2, pipe: 1.1, cards: 1.15, gates: 1, land: .95, orbs: .8, ribbons: .8, pins: 1.2 };
// How each world feels, so neighbours differ: through it, round it
const SORT = { pipe: 'in', land: 'open', columns: 'in', ribbons: 'in', gates: 'in', blocks: 'round', orbs: 'round', torus: 'round', cards: 'round', pins: 'round', endless: 'flat', flat: 'flat', ghost: 'still', living: 'flat' };

export function direct(song, clock, seed = 1) {
  const roll = dice(seed * 7919 + Math.round(song.duration * 100)), pick = v => v[Math.floor(roll() * v.length)];
  const strong = song.strong, beatS = (strong[strong.length - 1].t - strong[0].t) / (strong.length - 1), secs = s => s / beatS;   // seconds into strides
  const per = Math.max(1, Math.round(song.barLen / beatS)), at = t => { let best = 0; for (let i = 0; i < strong.length; i++) if (strong[i].one && Math.abs(strong[i].t - t) < Math.abs(strong[best].t - t) + 1e-6) best = i; return best; };
  const mean = (key, a, b) => { let s = 0, n = 0; for (let w = a; w < b; w += .25) { s += clock.now(clock.timeAt(w))[key]; n++; } return n ? s / n : 0; };
  let audible = song.duration; while (audible > song.duration * .7 && clock.now(audible).loud < .16) audible -= .1;
  const end = Math.min(clock.walk(audible), strong.length - 1), loudest = Math.max(...song.sections.map(s => s.loud)), quietest = Math.min(...song.sections.filter(s => s.t1 - s.t0 > 7).map(s => s.loud));

  // where scenes can change
  const cuts = []; let endAt = 0, brief = false;
  for (const s of song.sections) {
    if (s.loud < .12 && s.t1 > song.duration - 14 && s.t0 > song.duration * .8) continue;            // the tail after the music stops belongs to the ending
    const a = at(s.t0), b = Math.min(at(s.t1) || strong.length - 1, strong.length - 1), big = song.arrivals.find(x => Math.abs(x.t - s.t0) < 1.2), len = (b - a) * beatS;
    if (b <= a) continue; endAt = Math.max(endAt, b);
    const e = clamp((s.loud - quietest) / Math.max(.12, loudest - quietest)), aim = lerp(15, 10.5, e), n = Math.max(1, Math.round(len / aim)), step = per * (song.barLen > 2.6 ? 2 : 4);
    if (brief) { brief = false; if (!(big?.size > .3)) continue; }                       // what lands gets room: it runs on into the next part
    if (len < 6 && cuts.length && !big) continue;                          // too short to be its own scene
    brief = len < 6 && !!big;
    for (let i = 0; i < n; i++) { const w = a + (i ? Math.round(i * (b - a) / n / step) * step : 0); if (!i || (w > cuts[cuts.length - 1].w + secs(6) && b - w > secs(6))) cuts.push({ w, e, first: !i, label: s.label, times: s.times, big: !i && big ? big.size : 0, section: s }); }
  }
  cuts[0].w = 0;
  // the way out: the last stretch, about a bar or two for each pattern
  const level = Math.max(per, Math.round(secs(4.9) / per) * per), last = Math.max(Math.floor(end), 1); let levels = clamp(Math.round(secs(22) / level), 3, 5), out = last - levels * level;
  while (levels > 3 && out < last * .72) { levels--; out += level; }
  // nothing goes on for longer than about 19 seconds
  const kept = cuts.filter(c => c.w < out - secs(6)); for (let i = 0; i < kept.length; i++) { const c = kept[i], next = kept[i + 1]?.w ?? out, half = Math.round((next - c.w) / 2 / per) * per; if ((next - c.w) * beatS > 19) kept.splice(i-- + 1, 0, { ...c, w: c.w + half, first: false, big: 0 }); }
  const scenes = kept.map((c, i, all) => ({ ...c, w0: c.w, w1: all[i + 1]?.w ?? out }));
  scenes.forEach((s, i) => { s.e = lerp(s.e, clamp((mean('slow', s.w0, s.w1) - .3) / .5), .4); s.on = mean('on', s.w0, s.w1); s.i = i; s.len = (s.w1 - s.w0) * beatS; });

  // the breath before something lands: the end of the scene before becomes flat
  for (let i = scenes.length - 1; i > 0; i--) {
    const s = scenes[i], b = scenes[i - 1]; if (s.big < .3) continue;
    const want = Math.max(per, Math.round(secs(3.7) / per) * per); if (b.len - want * beatS < 6) { if (b.len < 9) { b.world = 'hold'; continue; } }
    scenes.splice(i, 0, { ...b, first: false, big: 0, w0: s.w0 - want, w1: s.w0, world: 'hold', len: want * beatS }); b.w1 = s.w0 - want; b.len = (b.w1 - b.w0) * beatS;
  }

  // the two passages that are neither place nor pattern
  const free = s => !s.world && !s.big && s !== scenes[0] && s.len > 7.5, near = (a, b) => Math.abs(scenes.indexOf(a) - scenes.indexOf(b));
  const haunts = s => s.on * 1.2 - s.e - Math.max(0, s.len - 11) * .12 - (scenes.indexOf(s) < 3 ? .8 : 0), ghost = scenes.filter(free).sort((a, b) => haunts(b) - haunts(a))[0]; if (ghost) ghost.world = 'ghost';
  const living = scenes.filter(s => free(s) && (!ghost || near(s, ghost) > 2)).map(s => ({ s, v: .6 - Math.abs(s.e - .45) + roll() * .25 - (scenes.indexOf(s) < 2 ? .3 : 0) })).sort((a, b) => b.v - a.v)[0]?.s; if (living) living.world = 'living';
  // and one is the endless check: somewhere with a pulse, past the middle if there's room, never leading into something that has to land
  const room = i => scenes[i + 1] && !scenes[i + 1].world && !scenes[i + 1].big && (i === 0 || !['ghost', 'living'].includes(scenes[i - 1].world));
  const endless = scenes.map((s, i) => ({ s, i })).filter(({ s, i }) => free(s) && s.len > 9 && i > 2 && room(i)).map(({ s, i }) => ({ s, v: 1 - Math.abs(s.e - .7) - Math.abs(i / scenes.length - .55) * .8 + roll() * .2 })).sort((a, b) => b.v - a.v)[0]?.s; if (endless) endless.world = 'endless';
  if (scenes[0] && !scenes[0].world) scenes[0].world = 'flat';

  // everywhere else. Whatever happens, the biggest landing of all is a showpiece
  const biggest = scenes.reduce((a, b) => (b.big > (a?.big ?? .3) ? b : a), null), SHOW = ['torus', 'blocks', 'orbs'];
  const seen = {}, seenShot = {}, homes = {}; let since = 0;
  scenes.forEach((s, i) => {
    since++; const back = scenes[i - 1], ahead = scenes[i + 1];
    if (!s.world && since >= 3 && !s.big && s.len < 13 && ahead?.world !== 'hold' && !['flat', 'living', 'ghost', 'endless'].includes(ahead?.world) && !['flat', 'living', 'ghost', 'endless'].includes(back?.world) && roll() < .75) s.world = 'flat';
    if (['flat', 'hold', 'living', 'ghost', 'endless'].includes(s.world)) { if (s.world !== 'hold') since = 0; return; }
    const home = s.first && s.times > 1 ? homes[s.label] : null; let best = null;
    for (const [world, list] of Object.entries(shots)) list.forEach((shot, k) => {
      const [lo, hi] = shot.e, out = Math.max(lo - s.e, s.e - hi, 0), gap = i - (seen[world] ?? -9), gapS = i - (seenShot[world + k] ?? -20), kin = scenes.slice(Math.max(0, i - 2), i).filter(b => b.world && SORT[b.world] === SORT[world]).length;
      let v = (1 - out * 1.6) * (1 - .7 * Math.abs(shot.sings - clamp(s.on * 1.3))) * (1 - .95 * Math.exp(-(gap - 1) / 2.2)) * (1 - .6 * Math.exp(-(gapS - 1) / 6)) * (1 - .22 * kin) * (.78 + .44 * roll()) * (world === 'pins' && back?.world === 'endless' ? 0 : 1);
      if (s.big > .3) v *= HERO[world] ** 2.4; if (s === biggest && !SHOW.includes(world)) v *= .1; if (s !== biggest && world === 'torus' && Math.abs(i - scenes.indexOf(biggest)) < 4) v *= .3; if (home === world && gap > 2) v *= 1.9;
      if (!best || v > best.v) best = { v, world, k, shot };
    });
    s.world = best.world; s.k = best.k; s.v = { ...best.shot.v }; seen[s.world] = i; seenShot[s.world + s.k] = i; if (s.first && !homes[s.label]) homes[s.label] = s.world;
  });

  // the flat patterns: one at every border, others inside the flat scenes
  const used = {}; let turnNo = 0, lastSort = null, lastName = null;
  const flatPick = (e, ok = () => true) => { turnNo++; let best = null; for (const [name, [busy, sort]] of Object.entries(LOOK)) { if (name === 'living' || name === 'nest' || !ok(name)) continue; const gap = turnNo - (used[name] ?? -12); const v = (1 - .55 * Math.abs(busy - lerp(.3, .75, e))) * (1 - Math.exp(-gap / 5)) * (sort === lastSort ? .45 : 1) * (.7 + .6 * roll()) * (name === lastName ? 0 : 1); if (!best || v > best.v) best = { v, name }; } used[best.name] = turnNo; lastName = best.name; lastSort = LOOK[best.name][1]; return best.name; };
  const track = []; const lay = (w, d, name, more = {}) => track.push({ w, d, name, v: name === 'corners' ? { sides: pick([4, 4, 6, 3]) } : {}, spread: pick([.4, .9, 1.4]), from: [(roll() - .5) * 1.6, (roll() - .5) * 1.1], ...more });
  lay(-99, .001, 'rings', { spread: 0 }); used.rings = 0; lastSort = 'ring'; lastName = 'rings';
  const slow = Math.max(1, secs(2.1));
  // fine rings rush past too fast when you're travelling through them, so places you travel through are entered and left through other patterns
  const moves = s => ['pipe', 'land', 'columns', 'ribbons', 'gates'].includes(s?.world), FINE = ['dart', 'whirl', 'pair', 'corners'];
  scenes.forEach((s, i) => {
    const ahead = scenes[i + 1], flat = s.world === 'flat', hold = s.world === 'hold', then = ahead?.world === 'hold' ? scenes[i + 2] : ahead, ok = moves(s) || moves(then) ? q => !FINE.includes(q) : () => true;
    s.k0 = secs(lerp(3.6, 2.7, s.e)); s.k1 = secs(ahead?.world === 'hold' ? 2.4 : lerp(3.4, 2.5, s.e));
    if (!flat && !hold) { const fit = Math.min(1, .92 * (s.w1 - s.w0) / (s.k0 + s.k1)); s.k0 *= fit; s.k1 *= fit; }   // a short one still gets both its ways, in and out
    const inside = (a, b) => Math.round((s.w0 + a * (s.w1 - s.w0)) / per) * per;
    if (flat) {
      // changes every couple of bars, the last one into whatever the next place opens with; it dives if there's time and nothing big is coming
      s.dive = !!ahead && !ahead.big && !['ghost', 'living', 'hold', 'flat', 'endless', 'pins'].includes(ahead.world) && s.len > 8 && i > 0; const dive = s.dive ? Math.round(secs(4.4)) : 0;
      const n = Math.max(1, Math.round((s.len - dive * beatS - 1.5) / 4.4)), step = Math.max(per, Math.round((s.w1 - s.w0 - dive) / (n + (dive ? 0 : 1)) / per) * per);
      for (let j = 1; j <= n; j++) { const w = s.w0 + j * step - (dive ? Math.min(step - per, per) : 0); if (w > s.w1 - dive - slow * .7 && j > 1) break; lay(w - slow * .5, slow, flatPick(s.e, j < n ? undefined : dive ? q => DOORS.includes(q) : ok)); }
      if (dive) { if (!DOORS.includes(track[track.length - 1].name)) track[track.length - 1].name = 'checks'; s.diveAt = s.w1 - dive; }
    } else if (hold) { /* what it locked into is what it holds */ }
    else if (s.world === 'living') { lay(s.w0, .001, 'living'); lay(s.w1 - .001, .001, flatPick(s.e, ok)); }
    else if (s.world === 'endless') { lay(s.w0, .001, 'nest'); lay(s.w1 - .001, .001, flatPick(s.e)); }
    else if (s.world === 'ghost') lay((s.w0 + s.w1) / 2, .001, flatPick(s.e, ok));
    else lay((s.w0 + Math.max(s.w0 + s.k0, s.w1 - s.k1)) / 2, .001, i === scenes.length - 1 ? pick(['checks', moves(s) ? 'rings' : 'dart']) : flatPick(s.e, ahead?.world === 'hold' ? q => ['checks', 'rings', 'dart', 'spiral', 'corners', 'whirl', 'pair', 'waves', 'garden', 'chevrons'].includes(q) && ok(q) : ok));
    // its own changes, on bars: one or two, spread through the part of it you see
    const a = s.w0 + s.k0 * .8, b = s.w1 - s.k1 * .8, on = q => Math.max(a, Math.round(lerp(a, b, q) / per) * per); s.turns = b - a > secs(7.5) ? [on(.3), on(.68)] : [on(.35), on(.55)]; s.slow = Math.max(1, secs(2.2));
    s.r = [roll(), roll(), roll(), roll()];
  });
  const passed = []; for (const q of track) if (DOORS.includes(q.name) && q.name !== 'rays' && passed[passed.length - 1]?.name !== q.name) passed.push(q);
  // colour: once the song has shown what it is, the biggest moment that's left. And again on the way out
  const top = scenes.filter(s => !['hold', 'ghost', 'flat'].includes(s.world) && s.w0 > last * .3 && s.len > 9).sort((a, b) => (b.big * .6 + b.e + b.w0 / last * .25) - (a.big * .6 + a.e + a.w0 / last * .25))[0]; if (top) top.colour = 1;
  return { scenes, track, out, level, levels, last: end, beatS, per, passed };
}
export const tell = (plan, clock) => { const m = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; return [...plan.scenes.map(s => `${m(clock.timeAt(s.w0)).padStart(6)}  ${s.len.toFixed(1).padStart(4)}s  ${s.world}${s.k ?? ''}${s.big > .3 ? '  LANDS ' + s.big.toFixed(2) : ''}${s.dive ? '  dive' : ''}${s.colour ? '  colour' : ''}  e ${s.e.toFixed(2)} on ${s.on.toFixed(2)}  ${'ABCDEFGH'[s.label]}${s.times}`), `${m(clock.timeAt(plan.out)).padStart(6)}  the way out, ${plan.levels} levels of ${(plan.level * plan.beatS).toFixed(1)}s`, '  flat: ' + plan.track.map(q => `${m(clock.timeAt(Math.max(0, q.w)))} ${q.name}`).join(', ')].join('\n'); };
