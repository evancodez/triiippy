// What frames cost: draws the film frame by frame as fast as it will go, waiting for the GPU each time.
//   node tools/lab.mjs tools/cost.mjs --novsync --song mgmt [--size 1920,1080] [--step .25] [--tries 4]
// Each moment is tried a few times and the best counts, since the rest of the computer gets in the way of the others.
export default async ({ page, args }) => {
  await page.until(() => window.T && T.ready, 30000); await page.eval((s, k) => T.load(s, k), args.song, +(args.seed || 1));
  const rows = await page.eval(async (step, look, from, to, tries) => {
    const { R, show } = T, out = {}, all = []; Object.assign(show.look, look); const px = new Uint8Array(4), gl = R.gl, end = show.film.song.duration;
    for (let i = 0; i < 6; i++) { show.draw(5 + i); R.finish(); }
    let cpu = 0, n = 0;
    for (let t = from; t < Math.min(to, end); t += step) {
      show.draw(t); R.finish();                                              // get there
      let ms = 1e9, b = 0; for (let go = 0; go < tries; go++) { const a = performance.now(); for (let k = 1; k <= 2; k++) { const c = performance.now(); show.draw(t + (go * 2 + k) / 60); b += performance.now() - c; } R.finish(); ms = Math.min(ms, (performance.now() - a) / 2); } cpu += b / 2 / tries; n++;
      const f = show.frame, key = (f.scene.world || '?') + (f.scene.k ?? '') + (f.window ? '+window' : ''); (out[key] ||= []).push(ms); all.push([ms, t, key]);
    }
    all.sort((x, y) => y[0] - x[0]);
    return { size: [R.w, R.h], cpu: cpu / n, median: all[all.length >> 1][0], p99: all[Math.floor(all.length * .01)][0], worst: all.slice(0, 6), kinds: Object.entries(out).map(([k, v]) => [k, v.sort((a, b) => a - b)[v.length >> 1], v[v.length - 1], v.length]).sort((a, b) => b[1] - a[1]) };
  }, +(args.step || .5), args.look ? JSON.parse(args.look) : {}, +(args.from || 0), +(args.to || 1e9), +(args.tries || 4));
  console.log(`${args.song} ${rows.size.join('x')}: median ${rows.median.toFixed(2)} ms, 99th ${rows.p99.toFixed(2)} ms, script ${rows.cpu.toFixed(2)} ms`); console.log('  slowest', rows.worst.map(w => `${w[0].toFixed(1)} at ${w[1].toFixed(1)} (${w[2]})`).join(', ')); console.log('  ' + rows.kinds.map(k => `${k[0]} ${k[1].toFixed(1)}/${k[2].toFixed(1)}`).join('  '));
};
