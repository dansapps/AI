#!/usr/bin/env python3
"""Produce a portable build with no run-time file requests."""
from pathlib import Path
from base64 import b64encode
import json
from os import chdir
chdir(Path(__file__).resolve().parent)
def read(path):
    return Path(path).read_text()
def b64(path):
    return b64encode(Path(path).read_bytes()).decode()
fonts = []
for file in sorted(Path('lib').glob('*.woff2')):
    family, suffix = file.name.split('-latin-')
    fonts.append("@font-face{font-family:%s;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}"%(family, suffix[:3], b64(file)))
# The fishing simulation and every number behind it come first, then the game that shows them.
rules = 'const FISHING=' + json.dumps(json.loads(read('data/fishing.json')), ensure_ascii=False, separators=(',', ':')) + ';'
game = [('data/fishing.json', rules)] + [(f, read(f)) for f in ('sim/angling.js',)] + [(f.name, f.read_text()) for f in sorted(Path('src').glob('*.js'))]
html = read('src/shell.html')
for tag,data in [('ICON',b64('icon.svg')), ('FONTS','\n'.join(fonts)),('STYLE',read('src/style.css')), ('HTML',read('src/ui.html')),('THREE',read('lib/three.min.js')),('GAME','\n'.join('// '+name+'\n'+text for name, text in game))]:
    html = html.replace('@'+tag+'@', data)
Path('index.html').write_text(html)
