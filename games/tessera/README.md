# Scout's Rainbow Bridge

A small low-poly island to explore in the browser, built with vanilla Three.js r128 (loaded from a CDN). Find Scout,
and a rainbow bridge rises to the Cloud Meadow.

## Layout

- `src/template.html`, `src/style.css`: the page shell and its styles.
- `src/js/*.js`: one module per part of the world, concatenated in name order (`00-config` first, `10-main` last).
- `dist/index.html`: the built single-file page (not committed). Open it in a browser, or publish it as is.

## Building

```sh
node build.js           # writes dist/index.html
```

On taylorglenn.games it's built on every deploy (`npm run build` at the repo root builds every game) and served at
`/games/tessera/`. `game.json` and `art/` are its entry on the games page.

`scripts/split_page.py` goes the other way: it splits a published single-file page back into `src/`.

## Testing

`test.py` drives the built page in headless Chromium with Playwright, serving three.js from `node_modules`:

```sh
npm install
pip install playwright && playwright install chromium
python3 test.py '[["eval", "tessera.start()"], ["wait", 2000], ["shot", "shot.png"]]'
```

`BIG=1` and `SMALL=1` change the viewport. The page exposes a `tessera` debug object in the console
(`tessera.travel(x, z)`, `tessera.time(0-3)`, `tessera.landmarks()`, `tessera.rainbow`, and more).
