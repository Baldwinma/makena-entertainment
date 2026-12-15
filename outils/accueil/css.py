"""Tire assets/accueil/accueil.css du CSS de la maquette d'accueil (usage unique, gardé pour la traçabilité).

Chaque sélecteur est limité à <main class="ac"> : l'en-tête, le menu et le pied du socle restent intacts.
:root, html, body -> .ac ; .js -> html.ac-js .ac ; photos -> /images/accueil/<nom>.webp ; logo retiré.
Usage : python3 outils/accueil/css.py > assets/accueil/accueil.css
"""
import os, re, sys

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAQ = os.path.join(RACINE, 'maquettes', 'accueil', 'index.html')
VERBATIM = ('@keyframes', '@-webkit-keyframes', '@font-face', '@property')


def virgules(sel):
    parts, depth, cur = [], 0, ''
    for ch in sel:
        if ch in '([': depth += 1
        if ch in ')]': depth -= 1
        if ch == ',' and depth == 0:
            parts.append(cur); cur = ''
        else:
            cur += ch
    return parts + [cur]


def prefixe(s):
    s = s.strip()
    for g in (':root', 'html', 'body'):
        if s == g or (s.startswith(g) and not s[len(g)].isalnum() and s[len(g)] not in '-_'):
            return '.ac' + s[len(g):]
    if s.startswith('.js ') or s.startswith('.js.'):
        return 'html.ac-js .ac ' + s[4:] if s.startswith('.js ') else 'html.ac-js' + s[3:].split(' ', 1)[0] + ' .ac ' + s.split(' ', 1)[1]
    return '.ac ' + s


def bloc_fin(t, i):
    depth = 0
    while i < len(t):
        if t.startswith('/*', i):
            i = t.index('*/', i) + 2; continue
        if t[i] in '"\'':
            q = t[i]; i += 1
            while t[i] != q: i += 2 if t[i] == '\\' else 1
        elif t[i] == '{': depth += 1
        elif t[i] == '}':
            depth -= 1
            if depth == 0: return i
        i += 1
    raise ValueError('accolade manquante')


def traiter(t):
    out, i = [], 0
    while i < len(t):
        if t[i].isspace(): i += 1; continue
        if t.startswith('/*', i):
            j = t.index('*/', i) + 2; out.append(t[i:j]); i = j; continue
        o = t.index('{', i)
        tete = t[i:o].strip()
        if tete.startswith('@import') or ';' in tete and tete.startswith('@'):
            j = t.index(';', i) + 1; out.append(t[i:j]); i = j; continue
        f = bloc_fin(t, o)
        corps = t[o + 1:f]
        if tete.startswith(VERBATIM):
            out.append(t[i:f + 1])
        elif tete.startswith('@'):
            out.append(tete + '{' + traiter(corps) + '}')
        else:
            out.append(','.join(prefixe(s) for s in virgules(tete)) + '{' + corps + '}')
        i = f + 1
    return '\n'.join(out)


def main():
    m = open(MAQ, encoding='utf-8').read()
    css = re.search(r'<style>(.*?)</style>', m, re.S).group(1)
    css = re.sub(r'--p-logo:url\("data:[^"]*"\);?', '', css)
    css = re.sub(r'--p-([a-z]+):url\("data:[^"]*"\)', r'--p-\1:url(/images/accueil/\1.webp)', css)
    if 'data:image' in css:
        css = re.sub(r'url\("data:image/(?!svg)[^"]*"\)', 'none', css)
    sys.stdout.write('/* Accueil Makena — tiré de maquettes/accueil (outils/accueil/css.py), limité à <main class="ac">. */\n' + traiter(css) + '\n')


if __name__ == '__main__':
    main()
