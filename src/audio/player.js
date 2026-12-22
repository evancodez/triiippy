// Plays a heard song and says, to a fraction of a millisecond, what's coming out of the speakers now.
export class Player {
  constructor() { this.buffer = null; this.playing = false; this.at = 0; this.nudge = 0; }
  get context() { if (!this.ctx) { this.ctx = new AudioContext({ latencyHint: 'playback' }); this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination); } return this.ctx; }
  load(buffer) { this.pause(); this.buffer = buffer; this.at = 0; }
  get duration() { return this.buffer?.duration ?? 0; }
  async play(from = this.at) {
    if (!this.buffer) return; const ctx = this.context; if (ctx.state !== 'running') await ctx.resume(); this.stop();
    const src = this.src = ctx.createBufferSource(); src.buffer = this.buffer; src.connect(this.gain);
    const start = ctx.currentTime + .06; this.gain.gain.cancelScheduledValues(0); this.gain.gain.setValueAtTime(0, start); this.gain.gain.linearRampToValueAtTime(1, start + .012);
    src.start(start, Math.max(0, from)); this.zero = start - Math.max(0, from); this.playing = true; this.smoothed = null; this.at = from;
    src.onended = () => { if (this.src === src && this.playing) { this.playing = false; this.at = this.duration; this.ended?.(); } };
  }
  stop() { if (this.src) { const s = this.src; this.src = null; s.onended = null; try { s.stop(); } catch { /* it hadn't started */ } } }
  pause() { if (!this.playing) return; this.at = this.time(performance.now()); this.playing = false; this.stop(); }
  seek(t) { t = Math.min(Math.max(0, t), Math.max(0, this.duration - .05)); if (this.playing) this.play(t); else this.at = t; }
  // What you're hearing at the moment `stamp` (a performance.now() time). The sound card's own clock, minus how long sound takes to get out,
  // followed smoothly so that the picture never inherits its small hiccups
  time(stamp) {
    if (!this.playing) return this.at;
    const c = this.ctx, o = c.getOutputTimestamp?.(), heard = o && o.performanceTime > 0 ? o.contextTime + (stamp - o.performanceTime) / 1000 : c.currentTime - (c.outputLatency || 0), raw = heard - this.zero;
    if (this.smoothed === null || Math.abs(raw - this.smoothed) > .08) this.smoothed = raw; else this.smoothed += (stamp - this.stamp) / 1000 + (raw - this.smoothed - (stamp - this.stamp) / 1000) * .04;
    this.stamp = stamp; return Math.min(this.duration, Math.max(0, this.smoothed));
  }
}
