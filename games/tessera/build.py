"""Builds dist/index.html from src/: the template, with the stylesheet and every JS module (in name order) poured in."""
import pathlib

MODULE_SEPARATOR = '\n\n'

src = pathlib.Path('src')
modules = sorted((src / 'js').glob('*.js'))
script = MODULE_SEPARATOR.join(path.read_text() for path in modules)
page = (src / 'template.html').read_text().replace('{{STYLE}}', (src / 'style.css').read_text()).replace('{{SCRIPT}}', script)
pathlib.Path('dist').mkdir(exist_ok=True)
pathlib.Path('dist/index.html').write_text(page)
print(f'built dist/index.html from {len(modules)} modules ({len(page) // 1024} KB)')
