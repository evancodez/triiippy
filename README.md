# triiippy

Drop in a song. The page listens to the whole of it, then plays a film directed to it: op art you travel through, black and white, each picture turning into the next.

```
node tools/serve.mjs --media path/to/a/folder/of/songs
```

Then open http://localhost:5500. Needs Node 20 or newer and a browser with WebGL2 (Chrome is what it's tested in). There is nothing to install or build. The songs folder is optional; you can always drop a file on the page.

| key | |
| --- | --- |
| space | play, pause |
| ← → | 10 seconds back, on |
| n | another film for the same song |
| c | colour: when the film wants it, always, never |
| f | full screen |
| h | hide the words |
