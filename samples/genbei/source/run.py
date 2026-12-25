"""python run.py <scale px per metre> <out name> [half]  -> writes <out>.png (sheet) and <out>-figure.png"""
import base64, re, subprocess, sys, tempfile, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
S, name, half = sys.argv[1], sys.argv[2], len(sys.argv) > 3 and sys.argv[3] == 'half'
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
t = time.time()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
    f = 'half(%s)' if half else '%s'
    page = Path(d) / 'p.html'
    page.write_text(f'''<!DOCTYPE html><meta charset="utf-8"><body><script src="{(HERE/'model.js').as_uri()}"></script><script src="{(HERE/'paint.js').as_uri()}"></script><pre id="r"></pre><script>
let t;try{{const r=SHEET({S});t="A["+{f % 'r.sheet'}.toDataURL("image/png").split(",")[1]+"]B["+{f % 'r.figure'}.toDataURL("image/png").split(",")[1]+"]"}}catch(e){{t="ERR "+e.message+" "+e.stack}}document.getElementById("r").textContent=t</script></body>''', 'utf-8')
    html = subprocess.run([EDGE, '--use-angle=vulkan', '--headless=new', '--no-first-run', f'--user-data-dir={d}\\prof', '--dump-dom', page.as_uri()], capture_output=True, timeout=100).stdout.decode('utf-8', 'replace')
m = re.search(r'A\[([^\]]+)\]B\[([^\]]+)\]', html)
if not m:
    sys.exit((re.search(r'ERR [^<]*', html) or ['no answer'])[0][:3000])
for k, tail in ((1, ''), (2, '-figure')):
    (HERE / f'{name}{tail}.png').write_bytes(base64.b64decode(m[k]))
print(f'{name} done in {time.time()-t:.0f}s')
