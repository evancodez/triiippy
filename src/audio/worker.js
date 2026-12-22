import { listen } from './listen.js';
onmessage = ({ data: { left, right } }) => { try { postMessage({ song: listen(left, right, done => postMessage({ done })) }); } catch (e) { postMessage({ error: String(e?.stack || e) }); } };
