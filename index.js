const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const port = process.env.PORT || 5000;   // Heroku assigns PORT; 5000 is for running it locally
const GAMES_DIR = path.join(__dirname, 'games');

// Every folder in games/ with a game.json is a game: its build lands in dist/, its card art in art/.
function readGameCatalog() {
  return fs.readdirSync(GAMES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(GAMES_DIR, entry.name, 'game.json')))
    .map((entry) => {
      const details = JSON.parse(fs.readFileSync(path.join(GAMES_DIR, entry.name, 'game.json'), 'utf8'));
      return { ...details, slug: entry.name, url: `/games/${entry.name}/`, thumbnail: `/games/${entry.name}/art/${details.thumbnail}` };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

const catalog = readGameCatalog();
app.get('/games/catalog.json', (req, res) => res.json(catalog));
for (const game of catalog) {
  app.use(`/games/${game.slug}/art`, express.static(path.join(GAMES_DIR, game.slug, 'art')));
  app.use(`/games/${game.slug}`, express.static(path.join(GAMES_DIR, game.slug, 'dist')));
}
app.use(express.static(path.join(__dirname, 'public')));

app.listen(port, () => {
  console.log(`Now listening on port ${port}`);
});
