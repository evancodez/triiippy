// Serves the page on this machine only. No dependencies.
//   node tools/serve.mjs [--port 5500] [--media folder-of-songs]
// Songs in the media folder are listed on the page and read where they are; nothing is copied.
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : d; };
const port = +arg('port', process.env.PORT || 5500), root = resolve(fileURLToPath(import.meta.url), '..', '..'), media = arg('media') && resolve(arg('media'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.flac': 'audio/flac', '.ogg': 'audio/ogg' };
const AUDIO = /\.(mp3|m4a|wav|flac|ogg|aac)$/i;

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const send = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
  if (path === '/songs.json') { let list = []; try { list = media ? readdirSync(media).filter(f => AUDIO.test(f)).sort() : []; } catch { /* no such folder: no list */ } return send(200, TYPES['.json'], JSON.stringify(list)); }
  const inMedia = path.startsWith('/media/'), base = inMedia ? media : root;
  if (!base) return send(404, 'text/plain', 'not found');
  const file = join(base, normalize(inMedia ? path.slice(7) : path.endsWith('/') ? path + 'index.html' : path));
  if (!file.startsWith(base + sep) || /(^|\/)\./.test(path) || (inMedia && !AUDIO.test(file))) return send(404, 'text/plain', 'not found');
  try {
    const st = statSync(file); if (!st.isFile()) throw 0;
    res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' });
    createReadStream(file).pipe(res);
  } catch { send(404, 'text/plain', 'not found'); }
}).listen(port, '127.0.0.1', () => console.log(`triiippy: http://localhost:${port}/`));
