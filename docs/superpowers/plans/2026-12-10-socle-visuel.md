# Socle visuel Makena — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** créer les briques visuelles partagées par toutes les pages refaites : couleurs, polices, en-tête, menu, pied de page vinyle, barre collante, boutons et toast. Elles sont posées dans chaque page par un script.

**Architecture :**
- Deux fichiers statiques communs, mis en cache par le navigateur : `assets/socle/socle.css` et `assets/socle/socle.js`.
- Trois blocs HTML (`entete.html`, `menu.html`, `pied.html`), copiés dans chaque page entre des marqueurs `<!--SOCLE:x-->…<!--/SOCLE:x-->` par `outils/socle/pose.py`.
- Le site est statique, sans inclusion côté serveur : ce script remplace les inclusions.
- Les anciennes pages (`styles.css`, `script.js`) ne changent pas tant qu'elles ne sont pas refaites.

**Tech Stack :** HTML, CSS et JS natifs. Python 3 pour la pose des blocs. Tests en `node --test` avec Playwright, déjà installé.

**Spec :**
- Les maquettes validées : `maquettes/*/index.html`.
- Le pied de page : `maquettes/_pied/`.
- Les règles de `CLAUDE.md`.

## Global Constraints

- Rien côté Supabase, Stripe, billets, admin ni formulaire Google Sheets : ni fichier, ni appel, ni logique.
- Thème clair seul. Tokens : `--sand:#F4EDE2 --sand2:#EADFCF --paper:#FBF7EF --ink:#1A1410 --pink:#FF2E93 --org:#FF8A1F --sun:#C93F0A --teal:#10B5B0 --tide:#07788A --mut:#6B5B4E --line:rgba(26,20,16,.16)`.
- Polices :
  - Bricolage Grotesque, variable 12..96, graisses 400 à 700 ;
  - Instrument Sans, 400 à 700 ;
  - DM Mono, 400 et 500 ;
  - Unbounded, 600 et 700.
  - Chargées via Google Fonts avec `display=swap`.
- Classes du socle préfixées `mk-`, celles du pied de page `vy-`. Aucune collision avec `styles.css` : il définit `.btn`, `--primary-color`, etc.
- Mobile d'abord (390 px), zones cliquables ≥ 44 px, aucun débordement horizontal en 390 et 1440 px.
- Une animation par bloc. `prefers-reduced-motion` respecté : disque fixe, menu sans balayage, pas de transition sur le bras.
- Textes en anglais. Suivi via `window.plausible` s'il existe (Plausible est déjà chargé sur le site). Jamais d'e-mail ni de texte saisi dans un événement.
- Liens réels :

  | Lien | Cible |
  |---|---|
  | Events | `/#events` |
  | Festival | `/afro-plus-dc.html` |
  | Trips | `/trips.html` |
  | My tickets | `/ticket.html` |
  | FAQ | `/#faq` |
  | Contact us | `mailto:admin@makenaevents.com` |
  | Ambassadors | `/ambassador.html` |
  | Privacy | `/privacy.html` |
  | Terms | `/terms.html` |
  | Refund policy | `/refunds.html` |
  | Instagram | `https://www.instagram.com/makena_entertainment` |
  | Eventbrite | `https://www.eventbrite.com/o/makena-entertainment-110594774951` |

- Liste d'invités du pied de page : on ne crée aucun nouvel envoi de données.
  - Une fois l'e-mail validé, il est gardé dans `sessionStorage['mk-gl-email']`.
  - Le visiteur est ensuite envoyé vers `/sign-up.html`, qui garde son formulaire actuel (prénom, nom, téléphone).
  - Le préremplissage sera fait quand la page inscription sera refaite.
- Fichiers publiés par Netlify (`publish = "."`) : `maquettes/`, `docs/`, `outils/`, `tests/`, `.claude/` et `CLAUDE.md` renvoient une 404 grâce à une règle dans `netlify.toml`.

## Review Focus

1. **JavaScript désactivé ou en erreur.** Les liens du menu et du pied de page restent accessibles. Le menu est un simple lien `#mk-menu` qui s'ouvre avec `:target`, et le disque reste fixe.
2. **`sessionStorage` interdit (navigation privée stricte).** Le bouton « Get my code » amène quand même sur `/sign-up.html`, sans erreur dans la console.
3. **Ancienne valeur `makena-theme=dark` dans le navigateur** (`theme-init.js` met `data-theme="dark"`). Les pages du socle restent claires.
4. **Page sans barre collante, ou barre qui apparaît après coup.** Le pied de page n'est jamais caché et ne garde pas de vide inutile.
5. **Plausible bloqué par un bloqueur de publicité** (`window.plausible` indéfini). Les clics marchent sans erreur.

---

### Task 1 : socle CSS et page de démonstration

**Files :**
- Create : `assets/socle/socle.css`
- Create : `maquettes/socle/index.html` (démo de tous les composants, chargée avec `../../assets/socle/socle.css` et `socle.js`)
- Create : `tests/socle.test.mjs`
- Modify : `package.json`. Ajouter `"test": "node --test tests/"`.

**Interfaces, produit :**
- Variables `:root` listées dans Global Constraints, plus `--dsp --body --mono --num --e --pad --sh`.
- Base : `.mk-wrap`, `.mk-mono`, `.mk-vh`.
- Boutons : `.mk-btn` et ses variantes `.mk-btn--org`, `--line`, `--paper`.
- Puces : `.mk-chip`.
- Séparateur courbe : `.mk-sep`, qui prend les propriétés `--f` et `--l`.
- Toast : `.mk-toast`, `.mk-toast.on`.
- Sur `html.mk`, `html[data-theme=dark].mk` reste clair.

- [ ] Step 1 : test `socle.css applique les tokens`. Ouvrir la démo en 390 px et vérifier :
  - le fond du `body` vaut `rgb(244, 237, 226)` ;
  - `.mk-btn` a `min-height` ≥ 44 ;
  - avec `data-theme="dark"`, le fond reste identique ;
  - `scrollWidth <= clientWidth`.
- [ ] Step 2 : `npm test`. Doit échouer : fichier absent.
- [ ] Step 3 : écrire `socle.css` en reprenant les règles des maquettes (`maquettes/festival/sources/src3.html`) renommées `mk-`, puis la démo.
- [ ] Step 4 : `npm test`. Doit passer.
- [ ] Step 5 : commit `feat(socle): tokens, base, boutons, toast`.

### Task 2 : en-tête et menu

**Files :**
- Create : `assets/socle/blocs/entete.html` et `assets/socle/blocs/menu.html`
- Modify : `assets/socle/socle.css` et `assets/socle/socle.js`. `socle.js` est un module IIFE autonome qui ne dépend pas de `script.js`.
- Test : `tests/socle.test.mjs`

**Interfaces, produit :**
- Balisage : `<header class="mk-top" id="mk-top">` (logo `/images/logo-transparent.png` et bouton `#mk-mb`) et `<div class="mk-menu" id="mk-menu">`.
- Comportement de l'en-tête au défilement : classe `.sc` après 30 px. Classe `.hid` en descendant après 300 px, retirée en remontant, et jamais quand le menu est ouvert.
- Menu :
  - au clic sur `#mk-mb` : `aria-expanded` à vrai, `.on` sur le menu, libellé « Close » ;
  - Échap le ferme et rend le focus au bouton ;
  - sans JS, le menu s'ouvre avec `:target`.

- [ ] Step 1 : tests.
  - `en-tête se cache en descendant et revient en remontant`.
  - `menu s'ouvre, se ferme avec Échap, focus rendu`.
  - `menu accessible sans JS` : contexte avec `javaScriptEnabled:false`, clic sur le lien, le menu est visible.
- [ ] Step 2 : `npm test`. Doit échouer.
- [ ] Step 3 : écrire les blocs, le CSS et le JS.
- [ ] Step 4 : `npm test`. Doit passer.
- [ ] Step 5 : commit `feat(socle): en-tête et menu`.

### Task 3 : pied de page vinyle et barre collante

**Files :**
- Create : `assets/socle/blocs/pied.html`. Repris de `maquettes/_pied/pied.html`, avec les liens réels, les `href="#"` et le message « (mockup) » retirés, et `{TOP}` remplacé par `#top`.
- Modify : `assets/socle/socle.css`. Ajouter `pied.css` et les règles `.mk-sb` / `.mk-sb.on` de la barre collante.
- Modify : `assets/socle/socle.js`. Ajouter la logique de `pied.js` avec :
  - la recherche de la barre `.mk-sb` ;
  - le suivi via `plausible` ;
  - la liste d'invités : `sessionStorage` dans un `try/catch`, puis `location.assign('/sign-up.html')`.
- Test : `tests/socle.test.mjs`

**Interfaces, consomme :** `.mk-toast` (Task 1).

- [ ] Step 1 : tests.
  - `bras du vinyle suit le lien survolé` : `transform` de `#vyarm` = `rotate(11.6deg)` au focus de Trips.
  - `liste d'invités` :
    - vide → « Enter your email to get the code. » ;
    - `a@b` → « Check the email: it looks incomplete. » ;
    - valide → arrivée sur `/sign-up.html`, et `sessionStorage` contient l'e-mail.
  - `sessionStorage interdit` : avec `sessionStorage` remplacé par un objet qui lève une erreur, la navigation a quand même lieu et aucune `pageerror`.
  - `aucun e-mail dans plausible` : appels espionnés, aucun argument ne contient `@`.
  - `barre collante` : le bas du pied de page reste visible au-dessus de `.mk-sb.on`.
  - `reduced-motion` : `animation-name` du disque = `none`.
- [ ] Step 2 : `npm test`. Doit échouer.
- [ ] Step 3 : écrire le code.
- [ ] Step 4 : `npm test`. Doit passer.
- [ ] Step 5 : commit `feat(socle): pied de page vinyle et barre collante`.

### Task 4 : pose des blocs et protection des dossiers internes

**Files :**
- Create : `outils/socle/pose.py`, utilisé ainsi : `python3 outils/socle/pose.py page.html [...]`. Il :
  - remplace le contenu entre `<!--SOCLE:ENTETE-->`, `<!--SOCLE:MENU-->` et `<!--SOCLE:PIED-->` ;
  - ajoute dans `<head>`, entre `<!--SOCLE:HEAD-->`, les liens vers les polices et `socle.css`, et `<script src="/assets/socle/socle.js" defer>` ;
  - est idempotent : deux passages donnent le même fichier ;
  - refuse une page sans les marqueurs, avec un code de sortie 1 et un message clair.
- Create : `tests/pose.test.mjs`
- Modify : `netlify.toml`. Ajouter des redirections 404 forcées pour `/maquettes/*`, `/docs/*`, `/outils/*`, `/tests/*`, `/.claude/*` et `/CLAUDE.md`.

- [ ] Step 1 : tests.
  - `pose est idempotent` : copie temporaire d'une page à marqueurs, deux poses, contenus égaux.
  - `pose refuse une page sans marqueurs` : code 1.
- [ ] Step 2 : `npm test`. Doit échouer.
- [ ] Step 3 : écrire `pose.py` et les règles Netlify. Vérifier que `python3 -c "import tomllib…"` lit le fichier.
- [ ] Step 4 : `npm test`. Doit passer.
- [ ] Step 5 : `ux-audit` sur la démo (captures en 390 et 1440), corriger, puis commit `feat(socle): pose des blocs, dossiers internes en 404`, puis push.

## Hors périmètre (étapes suivantes)

- Refaire les pages : l'accueil d'abord, avec `pose.py`.
- Préremplir `sign-up.html` avec l'e-mail venu du pied de page.
- Sécurité et admin.
