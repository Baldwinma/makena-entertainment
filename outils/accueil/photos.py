"""Extrait les photos intégrées à la maquette d'accueil vers images/accueil/<nom>.webp.

Usage : python3 outils/accueil/photos.py   (rejouable : écrase les fichiers)
Chaque variable CSS --p-<nom>:url("data:...") devient un fichier WebP de 150 Ko au plus.
Le logo (--p-logo) est ignoré : il vient du socle.
"""
import base64, io, os, re, sys
from PIL import Image

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAQUETTE = os.path.join(RACINE, 'maquettes', 'accueil', 'index.html')
SORTIE = os.path.join(RACINE, 'images', 'accueil')
LARGEUR_MAX, QUALITE, PAS, PLAFOND = 1600, 72, 8, 150 * 1024


def encoder(img):
    q = QUALITE
    while True:
        buf = io.BytesIO()
        img.save(buf, 'WEBP', quality=q, method=6)
        if buf.tell() <= PLAFOND or q <= 24:
            return buf.getvalue()
        q -= PAS


def main():
    with open(MAQUETTE, encoding='utf-8') as f:
        texte = f.read()
    os.makedirs(SORTIE, exist_ok=True)
    vus = set()
    for nom, donnees in re.findall(r'--p-([a-z]+):url\("data:image/[a-z]+;base64,([A-Za-z0-9+/=]+)"\)', texte):
        if nom == 'logo' or nom in vus:
            continue
        vus.add(nom)
        img = Image.open(io.BytesIO(base64.b64decode(donnees))).convert('RGB')
        if img.width > LARGEUR_MAX:
            img = img.resize((LARGEUR_MAX, round(img.height * LARGEUR_MAX / img.width)), Image.LANCZOS)
        octets = encoder(img)
        with open(os.path.join(SORTIE, nom + '.webp'), 'wb') as f:
            f.write(octets)
        print('%s.webp %dx%d %d Ko' % (nom, img.width, img.height, len(octets) // 1024))
    return 0 if vus else 1


if __name__ == '__main__':
    sys.exit(main())
