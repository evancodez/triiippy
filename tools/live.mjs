// Plays a song for real (muted) and times every frame the screen gets.
//   node tools/lab.mjs tools/live.mjs --song mgmt --size 1920,1080 --at 70,110,150 --for 12
export default async ({ page, args, sleep, out }) => {
  const at = String(args.at || '0').split(',').map(Number), secs = +(args.for || 12);
  await page.until(() => window.T && T.ready, 30000);
  await page.until(() => [...document.querySelectorAll('#songs button')].length > 0, 10000);
  await page.eval(s => { [...document.querySelectorAll('#songs button')].find(b => b.textContent === s).click(); }, args.song);
  await page.until(() => T.player.playing, 60000); if (args.shot) await page.shot(args.shot);
  for (const t of at) {
    const r = await page.eval(async (t, secs, look) => {
      Object.assign(T.show.look, look); T.player.seek(t); await new Promise(r => setTimeout(r, 700)); const gaps = [], when = []; let last = 0, drift = [];
      await new Promise(done => { const end = performance.now() + secs * 1000; const f = s => { if (last) { gaps.push(s - last); when.push(T.player.smoothed); } last = s; const c = T.player.ctx; drift.push(T.player.smoothed - (c.currentTime - T.player.zero)); if (performance.now() < end) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
      const late = gaps.map((g, i) => [g, when[i]]).filter(g => g[0] > 25); const s = [...gaps].sort((a, b) => a - b);
      return { n: gaps.length, late: late.map(l => l.map(x => +x.toFixed(1))).slice(0, 8), lateN: late.length, p50: s[s.length >> 1], p99: s[Math.floor(s.length * .99)], drift: [Math.min(...drift), Math.max(...drift)].map(x => +(x * 1000).toFixed(1)), size: [T.R.w, T.R.h] };
    }, t, secs, args.look ? JSON.parse(args.look) : {});
    console.log(`${args.song} ${r.size.join('x')} from ${t}s: ${r.n} frames, middle ${r.p50.toFixed(1)} ms, 99% under ${r.p99.toFixed(1)} ms, late ${r.lateN} ${JSON.stringify(r.late)}, clock vs card ${r.drift.join('..')} ms`);
  }
};
