"""Télécharge les polices du socle (Google Fonts, licence SIL OFL) pour les servir depuis le site.

Usage : python3 outils/socle/polices.py   (rejouable)
Écrit assets/socle/polices/*.woff2 et assets/socle/polices.css (sous-ensembles latin et latin-ext seulement).
Les fichiers variables de Google contiennent toutes les graisses (100 à 1000) : ils sont coupés aux graisses
déclarées (fontTools + brotli), soit environ 40 % de moins, rendu identique.
"""
import io, os, re, urllib.request
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SORTIE = os.path.join(RACINE, 'assets', 'socle', 'polices')
CSS = os.path.join(RACINE, 'assets', 'socle', 'polices.css')
URL = ('https://fonts.googleapis.com/css2?family=Unbounded:wght@500..700'
       '&family=DM+Sans:opsz,wght@9..40,400..700&family=DM+Mono:wght@400;500&display=swap')
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
GARDER = ('latin', 'latin-ext')
# Titres : Unbounded est environ 40 % plus large que l'ancienne police des titres. La même police est déclarée une
# seconde fois, réduite, pour que chaque titre garde sa largeur sans retoucher les tailles une à une.
TITRES, REDUCTION = 'Unbounded Titres', '68%'


def lire(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30).read()


def couper(donnees, poids):
    """Limite l'axe wght d'une police variable à `poids` (« 400-700 ») ; une police fixe est rendue telle quelle."""
    if '-' not in poids:
        return donnees
    police = TTFont(io.BytesIO(donnees))
    if 'fvar' not in police:
        return donnees
    bas, haut = (int(x) for x in poids.split('-'))
    police = instancer.instantiateVariableFont(police, {'wght': (bas, haut)})
    police.flavor = 'woff2'
    sortie = io.BytesIO()
    police.save(sortie)
    return sortie.getvalue()


def main():
    os.makedirs(SORTIE, exist_ok=True)
    css = lire(URL).decode()
    blocs = re.findall(r'/\* ([a-z-]+) \*/\s*(@font-face\s*\{[^}]*\})', css)
    sortie, vus = [], {}
    for sous, bloc in blocs:
        if sous not in GARDER:
            continue
        fam = re.search(r"font-family: '([^']+)'", bloc).group(1)
        poids = re.search(r'font-weight: ([^;]+);', bloc).group(1).replace(' ', '-')
        src = re.search(r'url\((https://[^)]+\.woff2)\)', bloc).group(1)
        nom = '%s-%s-%s.woff2' % (fam.lower().replace(' ', '-'), poids, sous)
        if src not in vus:
            with open(os.path.join(SORTIE, nom), 'wb') as f:
                f.write(couper(lire(src), poids))
            vus[src] = nom
        local = bloc.replace(src, '/assets/socle/polices/' + vus[src])
        sortie.append('/* %s */\n' % sous + local)
        if fam == 'Unbounded':
            sortie.append('/* %s, titres */\n' % sous + local.replace("font-family: 'Unbounded';", "font-family: '%s';\n  size-adjust: %s;" % (TITRES, REDUCTION)))
    with open(CSS, 'w', encoding='utf-8') as f:
        f.write('/* Polices du socle servies par le site (Google Fonts, SIL Open Font License 1.1). Généré par outils/socle/polices.py. */\n' + '\n'.join(sortie) + '\n')
    print(len(sortie), 'faces,', len(vus), 'fichiers')


if __name__ == '__main__':
    main()
