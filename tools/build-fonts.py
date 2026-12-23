#!/usr/bin/env python3
"""Copy only the fontsource woff2 subsets that contain glyphs we need.
usage: python3 tools/build-fonts.py <node_modules/@fontsource dir>
Writes fonts/*.woff2, fonts/fonts.css and fonts/families.js"""
import re, os, sys, shutil, json, unicodedata

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1]
out = os.path.join(root, 'fonts')
os.makedirs(out, exist_ok=True)

js = open(os.path.join(root, 'phrases.js'), encoding='utf-8').read()
need = set()
for ch in js + "I coded you a daisy that says \u201cI love you\u201d in 143 languages. POV":
    need.add(ord(ch))
# combining marks used by Yoruba etc. are already inside js text
need = {c for c in need if c > 0x20}

def ranges(s):
    res = []
    for part in s.split(','):
        part = part.strip().replace('U+', '')
        if not part: continue
        if '?' in part:
            res.append((int(part.replace('?', '0'), 16), int(part.replace('?', 'F'), 16)))
        elif '-' in part:
            a, b = part.split('-'); res.append((int(a, 16), int(b, 16)))
        else:
            v = int(part, 16); res.append((v, v))
    return res

block_re = re.compile(r'@font-face\s*\{(.*?)\}', re.S)
css_out, families, copied = [], [], 0
for pkg in sorted(os.listdir(src)):
    d = os.path.join(src, pkg)
    if pkg == 'instrument-serif':
        css_files = ['400.css', '400-italic.css']
    else:
        css_files = ['400.css']
    for cf in css_files:
        p = os.path.join(d, cf)
        if not os.path.exists(p): continue
        for blk in block_re.findall(open(p, encoding='utf-8').read()):
            fam = re.search(r"font-family:\s*'([^']+)'", blk).group(1)
            ur = re.search(r'unicode-range:\s*([^;]+);', blk)
            rng = ranges(ur.group(1)) if ur else [(0, 0x10FFFF)]
            hit = {c for c in need if any(a <= c <= b for a, b in rng)}
            if not hit: continue
            m = re.search(r'url\(\.?/?(files/[^)]+?\.woff2)\)', blk)
            if not m: continue
            fn = os.path.basename(m.group(1))
            shutil.copy(os.path.join(d, m.group(1)), os.path.join(out, fn))
            copied += 1
            nb = re.sub(r'src:[^;]+;', "src: url('%s') format('woff2');" % fn, blk)
            nb = re.sub(r'font-display:[^;]+;', 'font-display: block;', nb)
            css_out.append('@font-face {%s}' % nb)
            if fam not in families: families.append(fam)

open(os.path.join(out, 'fonts.css'), 'w', encoding='utf-8').write('\n'.join(css_out) + '\n')
open(os.path.join(out, 'families.js'), 'w', encoding='utf-8').write(
    'window.FONT_FAMILIES = %s;\n' % json.dumps(families))
tot = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
print('copied', copied, 'woff2 files;', len(families), 'families;', round(tot / 1e6, 2), 'MB')
print(families)
