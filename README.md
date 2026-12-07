# taylorglenn.games

An Express site: an About page, a Games page, and the games themselves.

- `public/`: the site's own pages (`index.html` is About, `games/index.html` is the games list) and `site.css`.
- `games/<name>/`: one folder per game, served at `/games/<name>/`.

## Adding a game

Give it a folder in `games/` with:

- `build.js`, which writes the playable game to `dist/index.html` (`dist/` isn't committed; it's built on deploy).
- `game.json`, its card on the games page: `title`, `blurb`, `thumbnail` and, optionally, `controls`.
- `art/`, holding the thumbnail named in `game.json` (16:9 looks best).

`npm run build` builds every game, and the server lists and serves every folder that has a `game.json`.
