"""Pose le pied de page v3 (pied.html + pied.css + pied.js) dans la source de chaque maquette.

Usage : python3 pose.py   (depuis n'importe où), puis relancer les builds des pages.
Le bloc est encadré par <!--PIED--> ... <!--/PIED--> : relancer pose.py remplace le bloc,
donc on modifie toujours _pied/ et jamais le bloc copié dans une page.
"""
import os, re
D = os.path.dirname(os.path.abspath(__file__))
M = os.path.dirname(D)
# page source -> (ancre « haut de page », afficher la liste d'invités)
PAGES = {
    '404/sources/body.html': ('#top', True),
    'accueil/sources/src.html': ('#main', False),       # la section #join fait déjà l'inscription
    'ambassadeur/sources/body.html': ('#top', True),
    'confirmation/sources/body.html': ('#top', False),  # déjà client
    'evenement/sources/body.html': ('#top', True),
    'faq/sources/body.html': ('#top', True),
    'festival/sources/body4.html': ('#top', True),
    'inscription/sources/body.html': ('#top', False),   # c'est la page d'inscription
    'legal/sources/body.html': ('#top', True),
    'voyage/sources/body.html': ('#top', True),
    'voyages/sources/body.html': ('#top', True),
}
css = open(os.path.join(D, 'pied.css')).read().strip()
html = open(os.path.join(D, 'pied.html')).read().strip()
js = open(os.path.join(D, 'pied.js')).read().strip()
BLOCK = re.compile(r'<!--PIED-->.*?<!--/PIED-->', re.S)
OLD = re.compile(r'<footer[\s>].*?</footer>', re.S)
for rel, (top, gl) in PAGES.items():
    p = os.path.join(M, rel)
    s = open(p).read()
    mk = html.replace('{TOP}', top).replace('{NOGL}', '' if gl else ' vy-nogl')
    if not gl:
        mk = re.sub(r'\s*<section class="vy-gl3".*?</section>', '', mk, flags=re.S)
    block = f'<!--PIED-->\n<style>\n{css}\n</style>\n{mk}\n<script>\n{js}\n</script>\n<!--/PIED-->'
    n = len(BLOCK.findall(s))
    if n == 1:
        s = BLOCK.sub(lambda _: block, s)
    else:
        assert n == 0 and len(OLD.findall(s)) == 1, f'{rel}: pied introuvable ou en double'
        s = OLD.sub(lambda _: block, s)
    open(p, 'w').write(s)
    print('ok', rel)
