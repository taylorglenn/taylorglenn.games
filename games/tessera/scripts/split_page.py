"""Rebuilds src/ from a published single-file page: template, stylesheet, and one file per JS module."""
import pathlib
import sys

MODULE_FILES = [
    ('// ============================================================================\n// Tessera', '00-config.js'),
    ('// ===== Randomness and math =====', '01-noise.js'),
    ('// ===== Terrain =====', '02-terrain.js'),
    ('// ===== Props: low-poly flora', '03-props.js'),
    ('// ===== Scattering flora and stones =====', '04-scatter.js'),
    ('// ===== Structures: places you can walk', '04b-structures.js'),
    ('// ===== Landmarks =====', '05-landmarks.js'),
    ('// ===== Thornwall Castle =====', '05b-castle.js'),
    ('// ===== Furnishings =====', '05c-castle-props.js'),
    ('// ===== Sunscald Coves =====', '05d-coves.js'),
    ('// ===== The Hollow Deep =====', '05e-deep.js'),
    ('// ===== Tidewater Station =====', '05f-station.js'),
    ('// ===== Ashcrest Lodge =====', '05g-lodge.js'),
    ('// ===== The Blossom Falls =====', '05h-falls.js'),
    ('// ===== Sky, light and time of day =====', '06-sky.js'),
    ('// ===== Ambient particles', '07-particles.js'),
    ('// ===== The explorer =====', '07b-explorer.js'),
    ('// ===== Scout =====', '07c-scout.js'),
    ('// ===== The player: movement', '08-player.js'),
    ('// ===== Heads-up display and the atlas =====', '09-hud.js'),
    ('// ===== Boot and main loop =====', '10-main.js'),
]
SCRIPT_OPEN = "<script>\n(() => {\n'use strict';\n\n"
SCRIPT_CLOSE = "\n})();\n</script>"

page = pathlib.Path(sys.argv[1]).read_text()
src = pathlib.Path('src')

style_start = page.index('<style>\n') + len('<style>\n')
style_end = page.index('</style>')
script_start = page.index(SCRIPT_OPEN) + len(SCRIPT_OPEN)
script_end = page.index(SCRIPT_CLOSE)

(src / 'style.css').write_text(page[style_start:style_end])
(src / 'template.html').write_text(page[:style_start] + '{{STYLE}}' + page[style_end:script_start] + '{{SCRIPT}}' + page[script_end:])

script = page[script_start:script_end]
starts = [script.index(marker) for marker, _ in MODULE_FILES]
assert starts == sorted(starts) and starts[0] == 0, 'modules out of order'
for (_, name), begin, end in zip(MODULE_FILES, starts, starts[1:] + [len(script)]):
    (src / 'js' / name).write_text(script[begin:end].rstrip('\n') + '\n')
print(f'split into {len(MODULE_FILES)} modules')
