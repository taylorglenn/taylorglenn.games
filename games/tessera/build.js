// Builds dist/index.html from src/: the template, with the stylesheet and every JS module (in name order) poured in.
const fs = require('fs');
const path = require('path');

const MODULE_SEPARATOR = '\n\n';
const src = path.join(__dirname, 'src');
const read = (...parts) => fs.readFileSync(path.join(src, ...parts), 'utf8');

const modules = fs.readdirSync(path.join(src, 'js')).filter((name) => name.endsWith('.js')).sort();
const script = modules.map((name) => read('js', name)).join(MODULE_SEPARATOR);
// Replacer functions, because the stylesheet and scripts contain $ sequences that string replacement would expand.
const page = read('template.html')
  .replace('{{STYLE}}', () => read('style.css'))
  .replace('{{SCRIPT}}', () => script);

fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), page);
console.log(`built dist/index.html from ${modules.length} modules (${Math.round(page.length / 1024)} KB)`);
