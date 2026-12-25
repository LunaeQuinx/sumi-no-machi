"""Paints Genbei's poses and writes js/genbei.js.

    python tools/genbei/bake.py                    every pose, final quality
    python tools/genbei/bake.py --draft DIR 1 2    quick PNGs of poses 1 and 2 into DIR
"""
import base64, json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'js' / 'genbei.js'
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
NAMES = ['greet', 'point', 'smile']


def paint(pose, draft):
    make = 'PAINT(700).cv.toDataURL("image/png")' if draft else 'half(PAINT(1500).cv).toDataURL("image/webp",0.88)'
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        page = Path(d) / 'p.html'
        page.write_text(f'''<!DOCTYPE html><meta charset="utf-8"><body><script>window.POSE={pose}</script><script src="{(HERE/'model.js').as_uri()}"></script><script src="{(HERE/'paint.js').as_uri()}"></script><pre id="r"></pre><script>
let t;try{{t="PIC["+{make}+"]"}}catch(e){{t="ERR "+e.message+" "+e.stack}}document.getElementById("r").textContent=t</script></body>''', 'utf-8')
        cmd = [EDGE, '--use-angle=vulkan', '--headless=new', '--no-first-run', f'--user-data-dir={d}\\prof', '--dump-dom', page.as_uri()]
        html = subprocess.run(cmd, capture_output=True, timeout=100).stdout.decode('utf-8', 'replace')
    m = re.search(r'PIC\[(data:[^\]]+)\]', html)
    if not m:
        sys.exit(f'{NAMES[pose]}: ' + (re.search(r'ERR [^<]*', html) or ['no answer from the browser'])[0][:2000])
    return m[1]


def main():
    a = sys.argv[1:]
    draft = a[:1] == ['--draft']
    poses = [int(x) for x in a[2:]] if draft else [0, 1, 2]
    with ThreadPoolExecutor(3) as pool:
        pics = list(pool.map(lambda p: paint(p, draft), poses))
    if draft:
        for p, s in zip(poses, pics):
            (Path(a[1]) / f'{NAMES[p]}.png').write_bytes(base64.b64decode(s.split(',')[1]))
    else:
        rows = ',\n'.join(f'{json.dumps(NAMES[p])}:{json.dumps(s)}' for p, s in zip(poses, pics))
        OUT.write_text('/* Genbei Tomori, painted by tools/genbei. Do not edit by hand. */\nwindow.GENBEI_PICS={\n' + rows + '\n};\n', 'utf-8')
    print('done', [len(s) // 1366 for s in pics], 'KB')


if __name__ == '__main__':
    main()
