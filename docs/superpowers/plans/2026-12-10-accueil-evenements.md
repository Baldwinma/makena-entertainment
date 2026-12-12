# Accueil « événements d'abord » Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** mettre les événements devant les voyages sur l'accueil, avec un haut de page en fondu de photos et des choix par ville qui mènent à l'événement.

**Architecture:** HTML statique de `index.html` réordonné et enrichi ; comportements dans `assets/accueil/accueil.js` (IIFE existante) ; styles ajoutés à la fin de `assets/accueil/accueil.css`. Tests Playwright dans un nouveau fichier `tests/accueil-evenements.test.mjs`.

**Tech Stack:** HTML/CSS/JS sans framework, `node --test`, Playwright (`tests/aide.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-10-accueil-evenements-design.md`

## Global Constraints

- Rien côté Supabase, Stripe, billets, admin. Pas de compte à rebours ajouté.
- Textes du site en anglais. Aucune information répétée (Portimão une seule fois).
- Événements avant voyages partout (`CLAUDE.md`, « Priorité métier »).
- Mobile d'abord : aucun débordement à 320/375/1280, texte ≥ 12 px, cibles ≥ 44 px, `prefers-reduced-motion` respecté, animation en pause hors écran.
- Plausible : identifiants courts seulement (`home_city` `{ s: 'paris' }`), jamais de donnée personnelle.

## Review Focus

- Clic sur une ville quand le filtre « Featured » cache sa ligne : la ligne doit réapparaître.
- Clic sur une ville déjà ouverte : elle reste ouverte (pas de bascule qui la referme).
- Sans JavaScript : les puces restent des ancres qui mènent à la bonne ligne.
- Liens `/#events` de l'en-tête, du menu et du pied : ils mènent au tableau des événements.
- Photos 2 et 3 du fondu absentes ou lentes : la première reste visible, aucune erreur.

---

### Task 1: Ordre des sections et Portimão dans le tableau

**Files:** Modify `index.html`, `assets/accueil/accueil.js` (points des cartes : 2 au lieu de 3), `tests/accueil.test.mjs` (attentes qui citaient 3 cartes ou `#events` = cartes) ; Test `tests/accueil-evenements.test.mjs`.

- [ ] Tests : `#events` est la section `.cmg` et précède `#trips` (`.cal`) ; 6 lignes `.rowb` dans l'ordre Berlin, Portimão, Paris, Albania, London, Washington D.C., avec `id` `ev-berlin`, `ev-portimao`, `ev-paris`, `ev-albania`, `ev-london`, `ev-dc` ; lignes mises en avant (`data-ft`) : portimao, paris, dc ; la ligne Portimão a `Jun 5–13`, « Afronation week » et un lien `/afronation` « See the events → » ; « Portimão » n'apparaît qu'une fois dans `#trips` + `#events` réunis (dans le tableau) ; `#trips` contient 2 cartes `.pass` (Afriskii, Jamaica) et son titre parle de voyages (« Group trips »).
- [ ] Les voir échouer.
- [ ] Modifier `index.html` : déplacer la section `.cmg` avant `.cal` ; `id="events"` sur `.cmg`, `id="trips"` sur `.cal` ; titre des cartes : « Group <span class="gt it">trips.</span> » ; retirer la carte Afronation ; ajouter la ligne Portimão (photo `--p-boat`, teinte orange) ; ajouter les `id` de lignes ; points `.dts` : 2.
- [ ] Tests verts + suite complète verte (adapter les anciens tests qui supposaient l'ordre inverse, avec une ligne de justification dans le commit).
- [ ] Commit.

### Task 2: Haut de page orienté événements

**Files:** Modify `index.html`, `assets/accueil/accueil.js` (cible des comptes à rebours), `tests/accueil.test.mjs` (compte à rebours) ; Test `tests/accueil-evenements.test.mjs`.

- [ ] Tests : boutons du haut = `a.btn.r[href="#events"]` « See upcoming events → » puis `a.btn.o[href="#trips"]` « Group trips » ; aucun lien `/afriskii` dans `.hero` ; la carte « Next » (`.nx`) annonce Portimão, `Jun 5–13`, lien `#ev-portimao` ; compte à rebours vers `2027-06-05T00:00:00` (avec `__acNow` = 2026-12-10 : 177 jours) ; bloc 20K+ : lien `/afronation` « Get your spot · Portimão », légende « Jun 5–13 · starts in ».
- [ ] Les voir échouer, implémenter, tests et suite verts, commit.

### Task 3: Choix par ville

**Files:** Modify `index.html`, `assets/accueil/accueil.js`, `assets/accueil/accueil.css` ; Test `tests/accueil-evenements.test.mjs`.

- [ ] Tests : `nav.cities[aria-label="Choose a city"]` dans `.hero`, liens dans l'ordre Portimão (`#ev-portimao`), Paris, D.C., Berlin, London, Albania, puis « Group trips » (`#trips`, classe `alt`) ; chaque lien ≥ 44 px de haut ; aucun débordement de page à 320 px ; clic sur Paris → `#ev-paris` dans la vue, son bouton `aria-expanded="true"`, détails non `inert`, focus sur ce bouton ; second clic sur Paris → toujours ouvert ; filtre « Featured » puis clic sur Berlin → ligne Berlin visible et filtre sur « All » ; Plausible reçoit `home_city` `{ s: 'paris' }` ; sans JS, `/#ev-paris` amène la ligne Paris dans la vue.
- [ ] Les voir échouer.
- [ ] HTML : `<nav class="cities" aria-label="Choose a city">` après `.bt`, liens `<a href="#ev-…" data-city="…">`. JS : fonction `openRow(id)` (remet le filtre sur All si besoin, ouvre la ligne sans la refermer, `scrollIntoView` doux sauf reduced-motion, focus `preventScroll`), utilisée par les puces et au chargement si l'ancre est `#ev-…`. CSS : rangée qui défile horizontalement dans son cadre, puces arrondies, `alt` en contour.
- [ ] Tests et suite verts, commit.

### Task 4: Fondu de 3 photos dans le haut

**Files:** Modify `index.html`, `assets/accueil/accueil.js`, `assets/accueil/accueil.css` ; Test `tests/accueil-evenements.test.mjs`.

- [ ] Tests : 3 groupes `.hb .hs` (photos `hero`, `fete`, `boat`) ; avant `load`, aucune requête vers `fete.webp`/`boat.webp` provenant du haut ; après `load` + 6,5 s (horloge accélérée par `__acFade` = 300 ms), le groupe actif change ; reduced-motion : un seul groupe actif, inchangé après 1 s avec `__acFade` = 300 ms ; hors écran : pas de changement.
- [ ] Les voir échouer.
- [ ] HTML : remplacer `l0`/`l1` par 3 `<span class="hs">` contenant chacun `l0` et `l1` ; le 1er avec la photo de fond, les 2 autres avec `data-p="fete"` / `data-p="boat"`. JS : à `load`, poser `--img` sur les groupes 2 et 3, puis alterner la classe `on` toutes les 6 s (`window.__acFade` remplace le délai si défini), seulement si le haut est visible et sans reduced-motion. CSS : `.hs` en `position:absolute;inset:0;opacity:0;transition:opacity 1.2s`, `.hs.on{opacity:1}`, `l0`/`l1` prennent `var(--img, var(--p-hero))`.
- [ ] Tests et suite verts, commit.

### Task 5: Barre du bas qui suit l'événement ouvert

**Files:** Modify `index.html`, `assets/accueil/accueil.js` ; Test `tests/accueil-evenements.test.mjs`.

- [ ] Tests : par défaut la barre affiche « Upcoming events » et un bouton « See events » vers `#events` ; après ouverture de la ligne Paris, elle affiche « Paris » et « Fête de la Musique » et son bouton reprend le lien de la ligne (`/sign-up`, « Get notified ») ; après ouverture de Portimão : `/afronation`, « See the events ».
- [ ] Les voir échouer, implémenter (`.mk-sb` : `<span class="mk-mono">` = date, `<b>` = ville · événement), tests et suite verts, commit.

### Task 6: Vérification finale

- [ ] Suite complète verte deux fois, captures 390 et 1280, audit UX (ux-audit), revue de la branche, mise à jour du compte rendu au propriétaire.
