// Prints the film a WAV gets:  node tools/plan.mjs song.wav [seed]
import { listen } from '../src/audio/listen.js';
import { filmOf } from '../src/film/film.js';
import { tell } from '../src/film/director.js';
import { readWav } from './hear.mjs';
const film = filmOf(listen(...readWav(process.argv[2])), +(process.argv[3] || 1));
console.log(tell(film.plan, film.clock));
