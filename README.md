# triiippy

Drop in a song. The page listens to the whole of it, then plays a film directed to it: op art you travel through, black and white, each picture turning into the next. Every song gets its own film.

```
node tools/serve.mjs --media path/to/a/folder/of/songs
```

Then open http://localhost:5500. It needs Node 20 or newer and a browser with WebGL2 (it's tested in Chrome). There is nothing to install or build. The songs folder is optional; you can always drop a file on the page.

| | |
| --- | --- |
| space | pause, play. Pausing pulls back to the record: point at a ring to see that moment, click to go there |
| ← → | 10 seconds back, on |
| drag | look around |
| n | another film for the same song |
| c | colour: when the film wants it, always, never |
| 3 | magic eye: the film hidden in a wallpaper. Look through the screen, not at it |
| f | full screen |
| h | hide the words |

## How it works

1. **It listens first** (`src/audio`). Before anything plays, the whole song is heard in the background: beats and bars, which beats are strong, sections and which ones come back, builds and what they land on, the sung line and what answers it, chords, bass, rests.
2. **The song becomes a road** (`src/film/clock.js`). Distance is counted in strong beats: something put at beat 40 reaches you on beat 40. You stride forward on the strong beats and stand still in the rests.
3. **Then a film is directed** (`src/film/director.js`). It picks a place for each section, gives the biggest landing a showpiece, holds its breath before a drop, brings places back when a chorus comes back, and ends by backing out through every pattern it has been through.
4. **Everything is one kind of ink** (`src/gl/ink.js`). A pattern is a distance, white above zero and black below. Mixing two distances turns one pattern into the other without ever going grey.
5. **Places are built from flat patterns** (`src/film/worlds.js`, `src/gl/shapes.js`). Each is entered through a flat pattern painted from exactly where the camera stands. When the camera moves off that spot, the picture cracks open into a place. It's left the same way, locking shut on the bar line.

A film is worked out from the time alone, so any moment can be drawn without the ones before it. Two things carry over between frames and are made again after a jump: the pattern that grows, and the picture you fly out of at the end.

Some things to look for: a shape in the static that's only there while it moves, a board whose squares hold the whole board, a ring that turns inside out around you, thousands of pins acting out another place, and colour, which is only ever time. It prints now, a moment ago and the moment before that on top of each other, so only what moves has any.

## Tools

`node tools/lab.mjs <script>` runs a script against the page in its own muted Chrome. `tools/eyes.mjs` watches a film for flicker, flashes and jumps, `tools/cost.mjs` times what frames cost, `tools/live.mjs` times real playback, and `tools/films.mjs` checks many films at once without drawing them.
