import { Renderer } from './gl/renderer.js';
import { hear } from './audio/hear.js';
import { Player } from './audio/player.js';
import { filmOf, idle as idling } from './film/film.js';
import { tell } from './film/director.js';
import { Show } from './film/show.js';

const $ = id => document.getElementById(id), canvas = $('film'), ask = new URLSearchParams(location.search);
const R = new Renderer(canvas), show = new Show(R), player = new Player(), heard = new Map();
let state = 'opening', title = '', seed = 1, problem = '';

const say = text => { if ($('say').textContent !== text) $('say').textContent = text; };
const name = s => s.replace(/\.[^.]+$/, '');
const size = () => R.resize(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio));
size();

// ---- a song comes in ----
let coming = 0;
async function take(getBytes, called) {
  const mine = ++coming; player.pause(); state = 'listening'; title = name(called); problem = ''; dress();
  try {
    let got = heard.get(called);
    if (!got) { got = await hear(await getBytes(), player.context, x => { if (mine === coming) say(`listening to ${title} ${Math.round(x * 100)}%`); }); heard.clear(); heard.set(called, got); }
    if (mine !== coming) return;
    await R.ready(); seed = 1; roll(got.song); player.load(got.buffer); await start(0);
  } catch (e) { console.warn(e); if (mine === coming) { state = 'waiting'; problem = `couldn't read ${title}`; dress(); } }
}
function roll(song) { show.load(filmOf(song, seed)); warm(); }
// Draws one frame of every kind of moment before any of them are needed, so nothing is met for the first time while it plays
function warm() { const f = show.film; for (const s of f.plan.scenes) for (const q of [.03, .5, .97]) show.draw(f.clock.timeAt(s.w0 + (s.w1 - s.w0) * q)); show.draw(f.clock.timeAt(f.plan.out + 1)); show.look.colour = 'always'; show.draw(3); show.look.colour = ''; R.finish(); show.last = -1; }
async function start(from) { await player.play(from); state = 'playing'; dress(); }

// ---- what the page says ----
function dress() {
  document.body.classList.toggle('playing', state === 'playing' || state === 'paused' || state === 'listening');
  say(state === 'playing' || state === 'paused' ? title : state === 'listening' ? `listening to ${title}` : problem || 'drop a song');
  $('keys').textContent = state === 'playing' || state === 'paused' ? 'space  ← →  n new film  c colour  f full screen  h hide' : '';
}
fetch('songs.json').then(r => r.json()).then(list => { for (const f of list) { const b = document.createElement('button'); b.textContent = name(f); b.onclick = () => { b.blur(); take(async () => (await fetch('media/' + encodeURIComponent(f))).arrayBuffer(), f); }; $('songs').append(b); } const want = ask.get('song'); const f = want && list.find(x => name(x) === want); if (f) take(async () => (await fetch('media/' + encodeURIComponent(f))).arrayBuffer(), f); }).catch(() => {});
$('file').onchange = e => { const f = e.target.files[0]; if (f) take(() => f.arrayBuffer(), f.name); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) take(() => f.arrayBuffer(), f.name); });
let idle; const awake = () => { document.body.classList.remove('away'); clearTimeout(idle); idle = setTimeout(() => { if (state === 'playing') document.body.classList.add('away'); }, 1600); };
addEventListener('pointermove', awake); addEventListener('pointerdown', awake);
const COLOUR = ['', 'always', 'never'];
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase();
  if (k === 'h') return document.body.classList.toggle('bare');
  if (k === 'f') return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  if (!show.film || state === 'listening') return;
  if (k === ' ') { e.preventDefault(); if (player.playing) { player.pause(); state = 'paused'; } else { start(player.at >= player.duration - .2 ? 0 : player.at); } dress(); }
  else if (k === 'arrowright' || k === 'arrowleft') player.seek(player.time(performance.now()) + (k === 'arrowright' ? 10 : -10));
  else if (k === 'n') { seed++; roll(show.film.song); }
  else if (k === 'c') show.look.colour = COLOUR[(COLOUR.indexOf(show.look.colour || '') + 1) % 3];
});
player.ended = () => { state = 'paused'; dress(); };

// ---- every frame ----
let resized = false; addEventListener('resize', () => { resized = true; });
function tick(stamp) {
  requestAnimationFrame(tick);
  if (window.T.hold) return;
  if (resized) { resized = false; size(); }
  if (show.film && (state === 'playing' || state === 'paused')) show.draw(player.time(stamp) + (player.playing ? .012 : 0));
  else R.draw(idling(stamp / 1000, show.view()), stamp / 1000);
}

// For looking at any moment from a script (tools/)
window.T = {
  ready: false, hold: false, R, show, player,
  async load(which, s = 1) { T.hold = true; if (!heard.has(which)) heard.set(which, await hear(await (await fetch('media/' + which + '.mp3')).arrayBuffer(), player.context)); show.load(filmOf(heard.get(which).song, s)); return tell(show.film.plan, show.film.clock); },
  at: t => show.still(t),
};
R.ready().then(() => { T.ready = true; if (state === 'opening') state = 'waiting'; requestAnimationFrame(tick); }).catch(e => { console.error(e); say(String(e.message).slice(0, 200)); });
