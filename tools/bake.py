"""Repaints pictures and updates js/ink-sprites.js.

    python tools/bake.py                 repaint everything (a few minutes)
    python tools/bake.py hut.1 pagoda.3  repaint only these
    python tools/bake.py backs           repaint only the views from behind

Models are in models.js, the ink painter in bake.js, the earth textures in ground.js.
Needs Microsoft Edge and a graphics card with Vulkan. Without Vulkan, set ANGLE to d3d11 (slower to start).
"""
import json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'js' / 'ink-sprites.js'
BACKS = HERE.parent / 'js' / 'ink-backs.js'      # seen from behind (.s and .t); the game fetches these after it has started
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
ANGLE, SCALE, WORKERS, LIMIT = 'vulkan', 6, 3, 90
HEAD = '/* Painted pictures of every place, made by tools/bake.js. Do not edit by hand. */\nwindow.INK_SPRITES={\n'

# later additions, and how many levels each has
NEWER = {'dock': 2, 'fishpond': 3, 'sushi': 3, 'bamboo': 1, 'maple': 2, 'wisteria': 1, 'bridge': 1, 'fox': 1, 'koinobori': 1, 'harbour': 2, 'square': 1, 'bigcastle': 3, 'kiln': 3, 'watermill': 3, 'onsen': 3}


def everything():
    names = ['ground.land', 'ground.road'] + [f'site.{i}' for i in range(1, 5)]
    for t in 'hut machiya rowhouse manor paddy woodyard teafield weaver noodle teahouse kimono market lantern well pond garden torii shrine pagoda bathhouse brewery theatre castle pine sakura'.split():
        for l in (1, 2, 3):
            names += [f'{t}.{l}'] + ([f'{t}.{l}.b'] if t in ('machiya', 'pine', 'sakura') else [])
            names += [f'{t}.{l}.r'] if t not in ('torii', 'pine', 'sakura') else []   # turned to face the other way
    for t, n in NEWER.items():
        for l in range(1, n + 1):
            names += [f'{t}.{l}'] + ([] if t in ('bamboo', 'wisteria', 'fox', 'koinobori', 'maple', 'dock', 'harbour', 'watermill') else [f'{t}.{l}.r'])
    return names + [n[:-1] + v for n in names if n.endswith('.r') for v in 'st']


def paint(name):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        page = Path(d) / 'page.html'
        scripts = ''.join(f'<script src="{(HERE / f).as_uri()}"></script>' for f in ('models.js', 'bake.js', 'ground.js'))
        page.write_text(f'<!DOCTYPE html><body>{scripts}<pre id="r"></pre><script>let t;try{{t="JSON"+JSON.stringify(BAKE(["{name}"],{SCALE}))+"END"}}catch(e){{t="ERR "+e.message}}document.getElementById("r").textContent=t</script></body>', 'utf-8')
        cmd = [EDGE, f'--use-angle={ANGLE}', '--headless=new', '--no-first-run', f'--user-data-dir={d}\\profile', '--dump-dom', page.as_uri()]
        try:
            html = subprocess.run(cmd, capture_output=True, timeout=LIMIT).stdout.decode('utf-8', 'replace')
        except subprocess.TimeoutExpired:
            return name, None, 'took too long'
    m = re.search(r'JSON(\{.*\})END', html)
    if not m:
        return name, None, (re.search(r'ERR [^<]*', html) or ['no answer from the browser'])[0]
    v = json.loads(m[1])[name]
    return name, {k: v[k] if k == 'src' else round(v[k], 3) for k in ('src', 'ax', 'ay', 'w', 'h')}, ''


def main():
    known, names = everything(), sys.argv[1:] or everything()
    if names == ['backs']:
        names = [n for n in known if n[-2:] in ('.s', '.t')]
    unknown = [n for n in names if n not in known]
    if unknown:
        sys.exit(f'unknown names: {unknown}')
    files = ((OUT, HEAD, 'window.INK_SPRITES='), (BACKS, HEAD.replace('INK_SPRITES', 'INK_BACKS'), 'window.INK_BACKS='))
    pics = {}
    for f, _, mark in files:
        if f.exists():
            pics.update(json.loads(f.read_text('utf-8').split(mark)[1].rsplit(';', 1)[0]))
    failed = []
    with ThreadPoolExecutor(WORKERS) as pool:
        for name, pic, why in pool.map(paint, names):
            if pic:
                pics[name] = pic
            else:
                failed.append(name)
            print(name, 'ok' if pic else 'FAILED: ' + why, flush=True)
    for f, head, _ in files:
        mine = [n for n in known if (n[-2:] in ('.s', '.t')) == (f is BACKS)]
        rows = [json.dumps(n) + ':' + json.dumps(pics[n], separators=(',', ':')) for n in mine if n in pics]
        f.write_text(head + ',\n'.join(rows) + '\n};\n', 'utf-8')
        print(f'{f.name}: {len(rows)} of {len(mine)} pictures, {f.stat().st_size / 1048576:.1f} MB')
    if failed:
        print('failed:', failed)


if __name__ == '__main__':
    main()
