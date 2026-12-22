// A muted, GPU-backed Chrome that a script can drive and look at.
//
//   node tools/lab.mjs script.mjs [--url http://localhost:5500/] [--size 1280,720] [--dpr 1] [--out dir] [--novsync]
//
// The script's default export gets { page, out, args, sleep, sheet }.
//   page.eval(fn, ...args)   run a function in the page and bring its JSON result back
//   page.shot(name)          a PNG of the page
//   page.problems            console errors, warnings and exceptions so far
// Sound is always off here: Chrome runs with --mute-audio.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const args = {};
const loose = [];
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) { loose.push(argv[i]); continue; }
  const key = argv[i].slice(2), next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[key] = true; else { args[key] = next; i++; }
}
if (!loose[0]) { console.error('usage: node tools/lab.mjs script.mjs [--url U] [--size W,H] [--dpr N] [--out DIR]'); process.exit(2); }

export const sleep = ms => new Promise(done => setTimeout(done, ms));
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(chrome)) { console.error('no Chrome at ' + chrome + '; set CHROME'); process.exit(2); }

const [W, H] = String(args.size || '1280,720').split(/[,x]/).map(Number);
if (!(W > 0 && H > 0)) { console.error('--size is W,H'); process.exit(2); }
const out = resolve(String(args.out || join(tmpdir(), 'triiippy-lab')));
mkdirSync(out, { recursive: true });
const port = await new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => done(p)); }); });
const profile = mkdtempSync(join(tmpdir(), 'triiippy-lab-'));
const child = spawn(chrome, [
  '--headless=new', '--mute-audio', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`,
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', ...(args.novsync ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), 'about:blank',
], { stdio: 'ignore' });

let over = false;
async function end(code) {
  if (over) return; over = true;
  child.kill('SIGKILL'); await sleep(200);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the OS clears it */ }
  process.exit(code);
}
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => end(130));

let target;
for (let i = 0; i < 100 && !target; i++) {
  try { target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); } catch { await sleep(100); }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(ok => { ws.onopen = ok; });
let seq = 0; const waiting = new Map();
const page = { problems: [], quiet: false };
const send = (method, params = {}) => new Promise(ok => { waiting.set(++seq, ok); ws.send(JSON.stringify({ id: seq, method, params })); });
const problem = text => { page.problems.push(text); if (!page.quiet) console.log('  ! ' + text.slice(0, 1500)); };
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') problem('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled') {
    const text = m.params.args.map(a => a.value ?? a.description ?? '').join(' ');
    if (m.params.type === 'error' || m.params.type === 'warning') problem(m.params.type + ': ' + text);
    else if (args.log) console.log('  · ' + text.slice(0, 400));
  }
  if (m.method === 'Inspector.targetCrashed') { console.log('the page crashed'); end(3); }
};
await send('Runtime.enable'); await send('Page.enable'); await send('Inspector.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: +(args.dpr || 1), mobile: false });

Object.assign(page, {
  send,
  async goto(url) { await send('Page.navigate', { url }); await sleep(250); },
  async eval(fn, ...list) {
    const expression = typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(list)})`;
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    const bad = r.result?.exceptionDetails;
    if (bad) throw new Error('in page: ' + (bad.exception?.description || bad.text));
    return r.result?.result?.value;
  },
  async until(fn, ms = 60000) {
    const stop = Date.now() + ms;
    while (Date.now() < stop) { if (await page.eval(fn)) return true; await sleep(120); }
    throw new Error('waited too long for ' + String(fn).slice(0, 80));
  },
  async key(key, extra = {}) {
    const p = { key, text: key.length === 1 ? key : undefined, code: extra.code, windowsVirtualKeyCode: extra.vk || key.toUpperCase().charCodeAt(0), ...extra };
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p });
  },
  async mouse(type, x, y, extra = {}) { await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra }); },
  async shot(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    return page.keep(name + '.png', Buffer.from(r.result.data, 'base64'));
  },
  keep(name, data) {
    const file = join(out, name);
    writeFileSync(file, typeof data === 'string' && data.startsWith('data:') ? Buffer.from(data.split(',')[1], 'base64') : data);
    return file;
  },
});

try {
  if (args.url !== 'none') await page.goto(String(args.url || process.env.LAB_URL || 'http://localhost:5500/'));
  await (await import(pathToFileURL(resolve(loose[0])).href)).default({ page, out, args, sleep });
  await end(0);
} catch (e) { console.error('lab: ' + (e.stack || e)); await end(1); }
