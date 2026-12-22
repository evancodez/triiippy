import { Renderer } from './gl/renderer.js';
import { hear } from './audio/hear.js';
import { Player } from './audio/player.js';
import { Idle, filmOf } from './film/film.js';
import { tell } from './film/director.js';
import { under } from './film/record.js';
import { Show } from './film/show.js';

const $ = id => document.getElementById(id), canvas = $('film'), ask = new URLSearchParams(location.search);
const R = new Renderer(canvas), show = new Show(R), player = new Player(), idle = new Idle(), heard = new Map();
let state = 'opening', title = '', seed = 1, problem = '';                    // opening, waiting, listening, playing, paused

const say = text => { if ($('say').textContent !== text) $('say').textContent = text; };
const name = s => s.replace(/\.[^.]+$/, '');
const size = () => R.resize(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio));
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
size();

// ---- a song comes in ----
let coming = 0; const jobs = [];
async function take(getBytes, called) {
  const mine = ++coming, late = () => mine !== coming; player.pause(); state = 'listening'; title = name(called); problem = ''; jobs.length = 0; idle.back(); go = 0; dress();
  try {
    let got = heard.get(called);
    if (!got) { got = await hear(await getBytes(), player.context, x => { if (!late()) say(`listening to ${title} ${Math.round(x * 100)}%`); }); heard.clear(); heard.set(called, got); }
    await R.ready(); if (late()) return;
    seed = 1; const film = filmOf(got.song, seed); show.load(film); await warm(film); if (late()) return;
    player.load(got.buffer); await idle.leave(film.opening(show.view())); if (late()) return;
    await start(0);
  } catch (e) { console.warn(e); if (!late()) { state = 'waiting'; problem = `couldn't read ${title}`; dress(); } }
}
// Draws a frame of every kind of moment before any of them are needed, one behind each picture on the screen, so nothing is met for the first time while it plays
function warm(film) {
  const met = new Set(), { scenes, out } = film.plan;
  for (const s of scenes) { const kind = s.world + (s.k ?? ''); if (met.has(kind)) continue; met.add(kind); for (const q of [.03, .5, .97]) jobs.push(() => show.draw(film.clock.timeAt(s.w0 + (s.w1 - s.w0) * q))); }
  jobs.push(() => show.draw(film.clock.timeAt(out + 1)), () => { show.look.colour = 'always'; show.draw(3); show.look.colour = ''; }, () => show.draw(3, null, { go: .7, t: 0 }));
  return new Promise(done => jobs.push(() => { R.finish(); show.last = -1; done(); }));
}
async function start(from) { await player.play(from); state = 'playing'; dress(); awake(); }

// ---- what the page says ----
function dress() {
  document.body.classList.toggle('playing', state === 'playing' || state === 'listening'); document.body.classList.toggle('paused', state === 'paused');
  say(state === 'playing' || state === 'paused' ? title : state === 'listening' ? `listening to ${title}` : problem || 'drop a song');
  $('keys').textContent = state === 'playing' ? 'space  ← →  n new film  c colour  3 magic eye  f full screen  h hide' : state === 'paused' ? 'click a ring to go there  space play' : '';
}
fetch('songs.json').then(r => r.json()).then(list => { for (const f of list) { const b = document.createElement('button'); b.textContent = name(f); b.onclick = () => { b.blur(); take(async () => (await fetch('media/' + encodeURIComponent(f))).arrayBuffer(), f); }; $('songs').append(b); } const want = ask.get('song'); const f = want && list.find(x => name(x) === want); if (f) take(async () => (await fetch('media/' + encodeURIComponent(f))).arrayBuffer(), f); }).catch(() => {});
$('file').onchange = e => { const f = e.target.files[0]; if (f) take(() => f.arrayBuffer(), f.name); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) take(() => f.arrayBuffer(), f.name); });
let quiet; const awake = () => { document.body.classList.remove('away'); clearTimeout(quiet); quiet = setTimeout(() => { if (state === 'playing') document.body.classList.add('away'); }, 1600); };

// ---- hands ----
const COLOUR = ['', 'always', 'never']; let next = null;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase();
  if (k === 'h') return document.body.classList.toggle('bare');
  if (k === 'f') return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  if (!show.film || (state !== 'playing' && state !== 'paused')) return;
  if (k === ' ') { e.preventDefault(); if (player.playing) stop(); else start(player.at >= player.duration - .2 ? 0 : player.at); }
  else if (k === 'arrowright' || k === 'arrowleft') player.seek(player.time(performance.now()) + (k === 'arrowright' ? 10 : -10));
  else if (k === 'n') next = filmOf(show.film.song, ++seed, show.film.clock);
  else if (k === 'c') show.look.colour = COLOUR[(COLOUR.indexOf(show.look.colour || '') + 1) % 3];
  else if (k === '3') show.look.eyes = show.look.eyes ? 0 : 1;
});
function stop() { player.pause(); state = 'paused'; document.body.classList.remove('away'); dress(); }
player.ended = () => { state = 'paused'; document.body.classList.remove('away'); dress(); };

// The pointer: over the record it finds a moment of the song, in the film it turns your head
const hand = { x: 0, y: 0, on: false, from: null, moved: 0, at: null, look: false }, head = [0, 0];
const where = e => { hand.x = e.clientX / innerWidth * 2 - 1; hand.y = 1 - e.clientY / innerHeight * 2; hand.on = hand.look = true; };
addEventListener('pointermove', e => { awake(); where(e); if (hand.from) hand.moved = Math.max(hand.moved, Math.hypot(hand.x - hand.from[0], hand.y - hand.from[1])); });
document.addEventListener('pointerleave', () => { hand.on = false; hand.at = null; });
canvas.addEventListener('pointerdown', e => { awake(); where(e); hand.from = [hand.x, hand.y]; hand.moved = 0; });
addEventListener('pointerup', () => { if (hand.from && hand.moved < .02 && state === 'paused' && go > .6) start(moment ?? (player.at >= player.duration - .2 ? 0 : player.at)); hand.from = null; });

// ---- every frame ----
let resized = false; addEventListener('resize', () => { resized = true; });
let go = 0, disc = null, moment = null, stopped = 0, before = 0;               // how far back the camera is from the label, and the moment under the pointer
const rec = { go: 0, t: 0, ridge: 0, up: 0, turned: 0 };
function film(stamp, dt) {
  const now = player.time(stamp) + (player.playing ? .012 : 0), beat = show.film.clock.now(now), f = show.film;
  if (next && (!player.playing || Math.floor(beat.walk) > Math.floor(f.clock.now(now - dt).walk))) { show.load(next); next = null; }   // another film comes in on the beat
  const drag = hand.from && state === 'playing', k = 1 - Math.exp(-dt * (drag ? 6 : 2)); head[0] += ((drag ? (hand.from[0] - hand.x) * 1.1 : 0) - head[0]) * k; head[1] += ((drag ? (hand.from[1] - hand.y) * .6 : 0) - head[1]) * k; show.look.turn = Math.hypot(...head) > .0005 ? head : undefined;
  go = state === 'playing' ? Math.max(0, go - dt / 1.8) : Math.min(1, go + dt / 3);
  if (go <= 0) { disc = moment = null; stopped = 0; canvas.style.cursor = ''; rec.up = 0; return show.draw(now); }
  if (state !== 'paused' || go < .8) { hand.at = null; hand.look = false; } else if (hand.look && disc) { hand.look = false; hand.at = hand.on ? under(f, disc.S, hand.x, hand.y) : null; }   // only when it moves, not when the record sways under it
  const at = hand.at;
  if (state === 'paused') { moment = at === null ? null : f.clock.timeAt(at); say(moment === null ? title : `${title}  ${clock(moment)}`); canvas.style.cursor = moment === null ? '' : 'pointer'; }
  const to = at ?? beat.walk, q = 1 - Math.exp(-dt * 12); if (!disc) rec.ridge = to; rec.ridge += (to - rec.ridge) * q; rec.up += ((at === null ? .45 : 1) - rec.up) * (1 - Math.exp(-dt * 5));
  stopped += dt; rec.go = go; rec.t = stamp / 1000; rec.turned += dt * .07; disc = show.draw(moment !== null && state === 'paused' ? moment : now, null, rec, now + stopped);
}
function tick(stamp) {
  requestAnimationFrame(tick);
  if (window.T.hold) return;
  if (resized) { resized = false; size(); show.last = -1; }
  const dt = Math.min(.1, Math.max(0, (stamp - before) / 1000)); before = stamp;
  if (show.film && (state === 'playing' || state === 'paused')) return film(stamp, dt);
  jobs.shift()?.(); R.draw(idle.frame(stamp / 1000, show.view(), state === 'listening'), stamp / 1000);
}

// For looking at any moment from a script (tools/)
window.T = {
  ready: false, hold: false, R, show, player,
  async load(which, s = 1) { T.hold = true; if (!heard.has(which)) heard.set(which, await hear(await (await fetch('media/' + which + '.mp3')).arrayBuffer(), player.context)); show.load(filmOf(heard.get(which).song, s)); return tell(show.film.plan, show.film.clock); },
  at: t => show.still(t),
  record: (t, go, more = {}) => { show.last = -1; return show.draw(t, null, { go, t: 3, ridge: show.film.clock.now(t).walk, up: .45, turned: .3, ...more }); },
};
R.ready().then(() => { T.ready = true; if (state === 'opening') state = 'waiting'; requestAnimationFrame(tick); }).catch(e => { console.error(e); say(String(e.message).slice(0, 200)); });
