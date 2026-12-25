"""Maquettes de la fenêtre de paiement : python3 maquettes.py → index.html autonome (images et polices incluses)."""
import base64, io, pathlib
from PIL import Image
R = pathlib.Path(__file__).resolve().parents[3]
def img(f, l):
    i = Image.open(R / f); i = i.resize((l, round(i.height * l / i.width))); b = io.BytesIO(); i.save(b, 'WEBP', quality=84)
    return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
def police(f): return 'data:font/woff2;base64,' + base64.b64encode((R / 'assets/socle/polices' / f).read_bytes()).decode()
I = 'maquettes/paiement/v1/img/'  # affiches, photos et logo pris sur makenaevents.com le 25 déc. 2026
t = (pathlib.Path(__file__).parent / 'modele.html').read_text()
P = {**{f'@@S{k}@': img(I + f's{k}.webp', 1100 if k == 1 else 700) for k in range(1, 14)}, '@@JA': img(I + 'jamaica.webp', 800),
     '@@V5': img(I + 'v5.webp', 900), '@@V6': img(I + 'v6.webp', 800), '@@LOGO': img(I + 'logo.webp', 240),
     '@@DM': police('dm-sans-400-700-latin.woff2'), '@@UN': police('unbounded-500-700-latin.woff2')}
for k, v in P.items(): t = t.replace(k, v)
(pathlib.Path(__file__).parent / 'index.html').write_text(t)
