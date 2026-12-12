"""Crée l'image de partage (1200×630) et les icônes du site à partir du nouveau logo.

Usage : python3 outils/accueil/partage.py   (rejouable)
Écrit images/partage-accueil.jpg, favicon.png (32 px) et apple-touch-icon.png (180 px).
"""
import os
from PIL import Image, ImageOps

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SABLE = (244, 237, 226)
LOGO = os.path.join(RACINE, 'images', 'logo-makena-2026.png')
PHOTO = os.path.join(RACINE, 'images', 'accueil', 'hero.webp')
MONOGRAMME = (170, 90, 1070, 800)  # le « ME » seul, sans le nom : lisible en petit


def net(logo):
    """Garde les pixels bien opaques : efface les éclaboussures semi-transparentes autour du logo."""
    r, g, b, a = logo.split()
    return Image.merge('RGBA', (r, g, b, a.point(lambda v: 255 if v > 200 else 0)))


def carre(logo, cote, marge):
    m = net(logo.crop(MONOGRAMME))
    m.thumbnail((cote - 2 * marge, cote - 2 * marge), Image.LANCZOS)
    fond = Image.new('RGB', (cote, cote), SABLE)
    fond.paste(m, ((cote - m.width) // 2, (cote - m.height) // 2), m)
    return fond


def partage(logo):
    img = Image.new('RGB', (1200, 630), SABLE)
    photo = ImageOps.fit(Image.open(PHOTO).convert('RGB'), (660, 630), Image.LANCZOS, centering=(0.5, 0.35))
    img.paste(photo, (0, 0))
    l = net(logo)
    l.thumbnail((440, 440), Image.LANCZOS)
    img.paste(l, (660 + (540 - l.width) // 2, (630 - l.height) // 2), l)
    return img


def main():
    logo = Image.open(LOGO).convert('RGBA')
    partage(logo).save(os.path.join(RACINE, 'images', 'partage-accueil.jpg'), 'JPEG', quality=82, optimize=True, progressive=True)
    carre(logo, 32, 1).save(os.path.join(RACINE, 'favicon.png'), optimize=True)
    carre(logo, 180, 18).save(os.path.join(RACINE, 'apple-touch-icon.png'), optimize=True)


if __name__ == '__main__':
    main()
