// Watches a whole film for things that hurt or jar: patches that flicker, the whole picture flashing, and jumps.
//   node tools/lab.mjs tools/eyes.mjs --novsync --song mgmt [--from 0 --to 60] [--fps 30]
// The picture is averaged down to patches about 120 pixels across on a 1080-line screen. A flash is a patch going up and back by a fifth of the full range.
export default async ({ page, args }) => {
  await page.until(() => window.T && T.ready, 30000); await page.eval((s, k) => T.load(s, k), args.song, +(args.seed || 1));
  const r = await page.eval(async (from, to, fps, look) => {
    const { R, show } = T, gl = R.gl, W = 1024, H = 576; Object.assign(show.look, look);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RG8, W, H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const fb = gl.createFramebuffer(), rd = [5, 6].map(l => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, l); return f; }); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const read = (f, w, h) => { const o = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); return Float32Array.from({ length: w * h }, (_, i) => o[i * 4] / 255); };
    to = Math.min(to, show.film.song.duration - .1); const N = Math.floor((to - from) * fps), P = 16 * 9, state = Array.from({ length: P + 1 }, () => ({ lo: 1, hi: 0, dir: 0, ext: .5, flips: [] })), bad = [], whole = [], jump = []; let before = null;
    const feed = (s, v, t, need) => { if (s.dir >= 0) { if (v > s.ext) s.ext = v; else if (s.ext - v > need) { s.dir = -1; s.ext = v; s.flips.push(t); } } else { if (v < s.ext) s.ext = v; else if (v - s.ext > need) { s.dir = 1; s.ext = v; s.flips.push(t); } } while (s.flips.length && s.flips[0] < t - 1) s.flips.shift(); return s.flips.length / 2; };
    for (let i = 0; i < N; i++) {
      const t = from + i / fps; show.draw(t);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.blitFramebuffer(0, 0, R.w, R.h, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
      const big = read(rd[1], 16, 9), small = read(rd[0], 32, 18); let over = 0, mean = 0; for (let k = 0; k < P; k++) { if (feed(state[k], big[k], t, .2) > 2) over++; mean += big[k] / P; }
      const scene = show.frame.scene, kind = (scene.world || '') + (scene.k ?? ''); bad.push([over / P, t, kind]); const f = feed(state[P], mean, t, .1); if (f >= 1) whole.push([f, t, kind, mean]);
      if (before) { let d = 0; for (let k = 0; k < 576; k++) d += Math.abs(small[k] - before[k]); jump.push([d / 576, t, kind]); } before = small;
    }
    const byKind = {}; for (const [o, , k] of bad) { (byKind[k] ||= []).push(o); } const peaks = (v, gap) => { const s = [...v].sort((a, b) => b[0] - a[0]), out = []; for (const x of s) { if (out.length > 9) break; if (out.every(y => Math.abs(y[1] - x[1]) > gap)) out.push(x); } return out; };
    const jl = jump.map((x, i) => { const near = jump.slice(Math.max(0, i - 12), i + 13).map(y => y[0]).sort((a, b) => a - b); return [x[0] / (near[near.length >> 1] + .012), x[1], x[2], x[0]]; });
    return { n: N, share: bad.filter(b => b[0] > .1).length / N, bad: peaks(bad, 3).filter(b => b[0] > .04), kinds: Object.entries(byKind).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length, Math.max(...v)]).sort((a, b) => b[1] - a[1]).slice(0, 9), whole: peaks(whole, 3), jumps: peaks(jl.filter(j => j[0] > 3.5 && j[3] > .05), 1), motion: jump.reduce((a, b) => a + b[0], 0) / jump.length * fps };
  }, +(args.from || 0), +(args.to || 1e9), +(args.fps || 30), args.look ? JSON.parse(args.look) : {});
  const m = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  console.log(`${args.song} ${m(+(args.from || 0))}+${r.n} frames. ${(r.share * 100).toFixed(1)}% of the time more than a tenth of the picture flickers over twice a second. Movement ${r.motion.toFixed(2)}`);
  console.log('  flicker peaks', r.bad.map(b => `${m(b[1])} ${b[2]} ${(b[0] * 100).toFixed(0)}%`).join(', ') || 'none'); console.log('  by scene (mean/most of the picture)', r.kinds.map(k => `${k[0]} ${(k[1] * 100).toFixed(0)}/${(k[2] * 100).toFixed(0)}`).join(', '));
  console.log('  whole picture flashes', r.whole.map(b => `${m(b[1])} ${b[2]} ${b[0]}/s`).join(', ') || 'none'); console.log('  jumps', r.jumps.map(b => `${m(b[1])} ${b[2]} x${b[0].toFixed(1)} (${b[3].toFixed(2)})`).join(', ') || 'none');
};
