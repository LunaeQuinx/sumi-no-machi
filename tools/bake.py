"""Repaints pictures and updates js/ink-sprites.js.

    python tools/bake.py                 repaint everything (a few minutes)
    python tools/bake.py hut.1 pagoda.3  repaint only these
    python tools/bake.py backs           repaint only the views from behind
    python tools/bake.py late            repaint only the places of level 15 and up

Models are in models.js, the ink painter in bake.js, the earth textures in ground.js.
Needs Microsoft Edge and a graphics card with Vulkan. Without Vulkan, set ANGLE to d3d11 (slower to start).
"""
import json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'js' / 'ink-sprites.js'
BACKS = HERE.parent / 'js' / 'ink-backs.js'      # seen from behind (.s and .t); the game fetches these after it has started
MORE = HERE.parent / 'js' / 'ink-more.js'        # the places of level 15 and up (LATE); fetched when one is first shown
MOREBACKS = HERE.parent / 'js' / 'ink-more-backs.js'
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
ANGLE, SCALE, WORKERS, LIMIT = 'vulkan', 6, 3, 90
HEAD = '/* Painted pictures of every place, made by tools/bake.js. Do not edit by hand. */\nwindow.INK_SPRITES={\n'

# later additions, and how many levels each has
NEWER = {'dock': 2, 'fishpond': 3, 'sushi': 3, 'bamboo': 1, 'maple': 2, 'wisteria': 1, 'bridge': 1, 'fox': 1, 'koinobori': 1, 'harbour': 2, 'square': 1, 'bigcastle': 3}
LATE = {'kiln': 3, 'plum': 2, 'lampmaker': 3, 'samurai': 3, 'zen': 2, 'watermill': 3, 'drum': 2, 'onsen': 3, 'moon': 2, 'villa': 3, 'liondog': 1, 'smith': 3, 'cedar': 1, 'bell': 2, 'temple': 3}


def everything():
    names = ['ground.land', 'ground.road'] + [f'site.{i}' for i in range(1, 5)]
    for t in 'hut machiya rowhouse manor paddy woodyard teafield weaver noodle teahouse kimono market lantern well pond garden torii shrine pagoda bathhouse brewery theatre castle pine sakura'.split():
        for l in (1, 2, 3):
            names += [f'{t}.{l}'] + ([f'{t}.{l}.b'] if t in ('machiya', 'pine', 'sakura') else [])
            names += [f'{t}.{l}.r'] if t not in ('torii', 'pine', 'sakura') else []   # turned to face the other way
    for t, n in {**NEWER, **LATE}.items():
        for l in range(1, n + 1):
            names += [f'{t}.{l}'] + ([] if t in ('bamboo', 'wisteria', 'fox', 'koinobori', 'maple', 'dock', 'harbour', 'watermill', 'plum', 'cedar') else [f'{t}.{l}.r'])
            names += [f'{t}.{l}.w{k}' for k in range(1, 6)] if t == 'watermill' else []      # the wheel, a little further round each time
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
    if names == ['late']:
        names = [n for n in known if n.split('.')[0] in LATE]
    unknown = [n for n in names if n not in known]
    if unknown:
        sys.exit(f'unknown names: {unknown}')
    files = [(f, HEAD.replace('INK_SPRITES', v), f'window.{v}=') for f, v in ((OUT, 'INK_SPRITES'), (BACKS, 'INK_BACKS'), (MORE, 'INK_MORE'), (MOREBACKS, 'INK_MORE_BACKS'))]
    home = lambda n: {(0, 0): OUT, (0, 1): BACKS, (1, 0): MORE, (1, 1): MOREBACKS}[n.split('.')[0] in LATE, n[-2:] in ('.s', '.t')]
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
        mine = [n for n in known if home(n) is f]
        rows = [json.dumps(n) + ':' + json.dumps(pics[n], separators=(',', ':')) for n in mine if n in pics]
        f.write_text(head + ',\n'.join(rows) + '\n};\n', 'utf-8')
        print(f'{f.name}: {len(rows)} of {len(mine)} pictures, {f.stat().st_size / 1048576:.1f} MB')
    if failed:
        print('failed:', failed)


if __name__ == '__main__':
    main()
