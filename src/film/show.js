// Puts a film on the screen: hands each frame to the renderer and looks after the two things that carry over from one frame to the next,
// the pattern that grows and the pictures left behind on the way out. After a jump it makes them again.
import { HISTORY } from '../gl/renderer.js';
import { record } from './record.js';
export class Show {
  constructor(renderer) { this.R = renderer; this.film = null; this.look = {}; this.last = -1; }
  load(film) { if (this.film?.clock !== film.clock) this.R.setSong(film.clock); this.film = film; this.grown = this.kept = null; this.last = -1; }
  view() { return { w: this.R.w, h: this.R.h }; }
  // The film at t seconds. disc: where the record is (film/record.js), when it's the label of one. clock: a time that never stops, for colour
  draw(t, target = null, disc = null, clock = t) {
    const R = this.R; let f = null;
    if (!disc || t !== this.last || !this.frame) {
      f = this.film.frame(t, this.view(), this.look); const dt = t - this.last, jumped = dt < 0 || dt > .5; this.last = t;
      if (jumped) { if (!disc) R.past = []; this.grown = null; if (dt < 0 || dt > 2) this.kept = null; }
      if (f.living) {
        const fresh = this.grown !== f.living.key, S = f.living.S;
        if (fresh) { this.grown = f.living.key; const p = S[31 * 4], s = S.slice(); s[31 * 4 + 2] = 1; if (jumped && Math.abs(p) < .9) s[31 * 4] = .5; R.grow(s, 1); if (jumped) R.grow(S, 90); }
        f.grow = Math.max(1, Math.min(6, Math.round((jumped ? 1 / 60 : dt) * 180)));
      }
      if (f.keep !== undefined && this.kept !== f.keep) {                    // the picture that fills the screen as each new one opens round it
        for (let i = jumped || this.kept === null ? 0 : f.keep; i <= f.keep; i++) { const g = this.film.frame(this.film.clock.timeAt(this.film.edge(i)) - .002, this.view(), this.look); R.world(g.main, R.fb); R.keepWindow(); }
        this.kept = f.keep;
      }
      this.frame = f;
    }
    if (!disc) { R.draw(f, t, target); return f; }
    const look = this.frame.look, pic = record(this.film, disc, this.view()), lag = look.lag * (1 - disc.go);
    if (f?.keep !== undefined) this.kept = null;                             // the label is about to take the place of what was kept
    R.drawRecord(pic, f, { ...look, colour: lag > .002, lag }, clock, target); return pic;
  }
  // Colour looks back in time, so a still of it needs the moments before
  still(t, target = null) { for (let i = HISTORY - 1; i > 0; i--) if (this.film.frame(t, this.view(), this.look).look.colour) this.draw(t - i / 60); return this.draw(t, target); }
}
