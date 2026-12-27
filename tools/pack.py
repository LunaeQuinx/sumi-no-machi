"""Makes the ZIP to upload on itch.io: only the files the game needs, with index.html at the top.
   python tools/pack.py OUT_FOLDER"""
import sys, zipfile
from pathlib import Path
root, out = Path(__file__).resolve().parent.parent, Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
files = [root / 'index.html', *sorted((root / 'css').glob('*.css')), *sorted((root / 'js').glob('*.js')), *sorted((root / 'icons').glob('*.png'))]
with zipfile.ZipFile(out / 'sumi-no-machi.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files: z.write(f, f.relative_to(root).as_posix())
print(len(files), 'files,', round((out / 'sumi-no-machi.zip').stat().st_size / 1e6, 1), 'MB')