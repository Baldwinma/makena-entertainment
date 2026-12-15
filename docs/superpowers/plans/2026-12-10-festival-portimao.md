# Page festival Portimão — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** remplacer `afronation.html` par une page festival générée depuis `donnees/festivals/portimao.json` (annonce 2027 + rappel 2026, sans vente).

**Architecture :** un outil Python (`outils/festival/genere.py`) valide le JSON, remplit un modèle HTML (`outils/festival/modele.html`, `string.Template`), pose le socle via `outils/socle/pose.py` (import) et écrit la page. CSS et JS propres à la page dans `assets/festival/`. Le HTML est statique ; le JS n'ajoute que compte à rebours, onglets et apparitions.

**Tech Stack :** Python 3 + Pillow (outils), HTML/CSS/JS vanilla, tests `node --test` + Playwright (`tests/aide.mjs`).

**Spec :** `docs/superpowers/specs/2026-12-10-festival-portimao-design.md`

## Global Constraints

- Rien côté Supabase, Stripe, billets, admin. Aucun prix, aucun lien Eventbrite, aucun `?buy=1`.
- Données réelles uniquement (page actuelle) ; rien de la maquette simulée.
- Titre : « Makena returns in Portimão ». Édition : 2027-06-05 → 2027-06-13. Rappel : 2026-06-30 → 2026-07-06, 14 événements.
- Compte à rebours vers `2027-06-05T00:00:00` (heure locale, comme l'accueil) ; crochet de test `window.__fsNow`.
- « Get notified » → `/sign-up`, `data-mk-ev="fest_notify" data-s="portimao"` (le socle envoie Plausible).
- Textes ≥ 12 px, cibles ≥ 44 px, contrastes AA, aucun débordement à 320/375/1280, reduced-motion respecté.
- Commit seulement si toute la suite est verte (`grep "^not ok"` vide). Branche `claude/afronation-portimao`, jamais `main`.

## Review Focus

1. Un événement de nuit qui finit après minuit (`fin` < `debut`) : l'horaire s'affiche « 10 PM – 2 AM », pas d'erreur de validation → test dans la tâche 1.
2. Nom d'événement avec `&`, `<` ou guillemets (« RnB & Old School ») : échappé dans le HTML et le JSON-LD → test tâche 2.
3. Page lancée après le 2027-06-05 : compte à rebours masqué, dates visibles → test tâche 3.
4. Onglet choisi puis retour à « All » au clavier : les 14 cartes reviennent, la bulle suit → test tâche 3.
5. Régénération sans changement de données : fichier identique octet pour octet (`--verifier` à 0) → test tâche 2.

---

### Tâche 1 : données et validation

**Fichiers :**
- Créer : `donnees/festivals/portimao.json`, `outils/festival/genere.py`
- Test : `tests/festival-outil.test.mjs`

**Interfaces :**
- Produit : `python3 outils/festival/genere.py <json> [--verifier]` ; code 0 = ok, 1 = erreur (message sur stderr : `<fichier> : <chemin du champ> : <problème>`, ex. `evenements[3].type : « fete » inconnu (jour, nuit, bateau)`). Fonction `valider(donnees) -> list[str]`.

- [ ] **Étape 1 : tests qui échouent** (copient `portimao.json` dans un dossier temporaire, le modifient, lancent l'outil avec `--verifier` sur une copie de page) :
  - `données valides : code 0` sur le vrai fichier.
  - `champ obligatoire manquant` (`titre` supprimé) → code 1, stderr contient `titre`.
  - `date mal écrite` (`debut: "2027-13-05"`) → code 1, stderr contient `debut`.
  - `id en double` (2ᵉ événement prend l'id du 1er) → code 1, stderr contient `welcome-party`.
  - `type inconnu` (`"fete"`) → code 1, stderr contient `fete`.
  - `photo absente` → code 1, stderr contient le chemin.
  - `fin avant début (nuit)` (`debut 22:00`, `fin 02:00`) → code 0.
  - Aucun fichier écrit quand la validation échoue (date de modification inchangée).
- [ ] **Étape 2 :** `node --test tests/festival-outil.test.mjs` → échec (outil absent).
- [ ] **Étape 3 : écrire le JSON** au schéma de la spec : festival `portimao`, 14 événements dans l'ordre jour puis heure, ids : `welcome-party, wet-dreams, french-connection, festival-kick-off, makena-boat-party, all-white-party, where-tall-people-meet, afro-beats-vs-amapiano, rnb-old-school, soca-reggaeton-kompa, sexiest-pre-game, red-flag-party, all-orange-day-party, closing-party`. Types : boat party = `bateau`, 12–6 PM = `jour`, 10 PM = `nuit`. `page: null`, `billets: null`. Photos `images/festival/portimao/<id>.webp` (créées à l'étape 4 depuis les images de la page actuelle). Textes « Good to know », FAQ, guides, autres : ceux de la spec.
- [ ] **Étape 4 : photos** : convertir chaque flyer de la page actuelle en WebP 480 px de large, qualité 78 (`images/festival/portimao/<id>.webp`).
- [ ] **Étape 5 : `valider()`** : champs obligatoires, dates ISO valides, heures `HH:MM`, `type` ∈ {jour, nuit, bateau}, `statut` ∈ {annonce, en_vente, passe}, ids uniques, chaque `photo` existe, chaque lien interne (`page`, `lien`) existe s'il n'est pas `null`.
- [ ] **Étape 6 :** tests verts ; suite complète verte ; commit `feat(festival): données Portimão et validation`.

### Tâche 2 : génération de la page

**Fichiers :**
- Créer : `outils/festival/modele.html`, `assets/festival/festival.css` (vide pour l'instant), `images/partage-portimao.jpg`
- Modifier : `outils/festival/genere.py`, remplacer `afronation.html`
- Test : `tests/festival.test.mjs`, ajout à `tests/festival-outil.test.mjs`

**Interfaces :**
- Consomme : `valider()`, `pose.contenus(False)`, `pose.poser(texte, blocs)`.
- Produit : `generer(donnees) -> str` (page complète). Balisage stable :
  - `main#main.fs` ; sections `#top`, `#recap`, `#gal`, `#know`, `#faq`, `#guides`, `#more`.
  - `h1` = titre ; `.fs-cd` compte à rebours avec `[data-u=d|h|m]` et `data-cible="2027-06-05T00:00:00"` ; `.fs-quand` dates en clair.
  - `#recap .fs-seg button[data-j]` (All = `data-j=""`) ; `.fs-jour[data-j="2026-06-30"]` contient `.fs-ev[data-id][data-type]`.
  - `.mk-sb` barre du bas (socle, sans `data-mk-manual`).
  - JSON-LD `Event` 2027 entre `<!--FESTIVAL:LD-->` et `<!--/FESTIVAL:LD-->`.

- [ ] **Étape 1 : tests qui échouent** :
  - outil : `--verifier` à 0 sur la page commitée ; régénérer deux fois donne le même fichier ; un `&` dans un nom sort `&amp;` dans le HTML et reste un JSON valide dans le JSON-LD.
  - page (`/afronation`) : `h1` = « Makena returns in Portimão » ; `title` contient « Makena returns in Portimão » ; 14 `.fs-ev` dans l'ordre des ids ; heures affichées (« 10 PM », « 12 PM – 6 PM ») ; aucun `€`, `$`, `eventbrite`, `buy=1`, `All Access` dans le HTML ; « Get notified » (haut et barre) → `/sign-up` avec `data-mk-ev="fest_notify"` ; tous les `href` internes répondent 200 sur le serveur de test ; aucun `.fs-ev` n'est un lien ; `#more` ne contient ni Afriskii ni Jamaica ; JSON-LD `startDate` 2027-06-05, `endDate` 2027-06-13 ; og:image `partage-portimao.jpg`.
- [ ] **Étape 2 :** tests rouges pour la bonne raison.
- [ ] **Étape 3 :** `modele.html` : head (meta, canonical `https://makenaevents.com/afronation`, og/twitter, `theme-init.js`, Plausible, marqueurs socle, préchargement de la photo du haut, `festival.css`, `festival.js` defer), en-tête, `main`, barre, pied. Variables `string.Template`.
- [ ] **Étape 4 :** `generer()` : construit chaque section depuis les données, échappe tout texte (`html.escape`), formate les heures en anglais (`10 PM`, `12 PM – 6 PM`), groupe par jour ; `main()` écrit seulement si le contenu change ; `--verifier` compare sans écrire. Image de partage 1200×630 depuis `images/accueil/boat.webp` + logo (même méthode que `outils/accueil/partage.py`).
- [ ] **Étape 5 :** générer `afronation.html` ; tests verts ; suite complète verte (adapter seulement les tests qui ciblaient l'ancienne page, s'il y en a, avec une ligne de règle dans le commit) ; commit `feat(festival): page Portimão générée depuis les données`.

### Tâche 3 : style et interactions

**Fichiers :**
- Modifier : `assets/festival/festival.css`
- Créer : `assets/festival/festival.js`
- Test : `tests/festival.test.mjs`

**Interfaces :**
- Consomme : le balisage de la tâche 2.
- Produit : `html.fs-js` quand le JS tourne ; onglets avec `aria-pressed` ; jours masqués par `hidden`.

- [ ] **Étape 1 : tests qui échouent** :
  - compte à rebours : avec `__fsNow = 2026-12-10T00:00:00`, jours = `177` ; avec `__fsNow = 2027-06-06`, `.fs-cd` masqué et `.fs-quand` visible.
  - onglets : clic « Jul 2 » → 3 `.fs-ev` visibles (`festival-kick-off`, `makena-boat-party`, `all-white-party`), bouton `aria-pressed=true` ; puis « All » au clavier (Tab + Entrée) → 14 visibles.
  - sans JavaScript : 14 `.fs-ev` visibles, onglets masqués, compte à rebours masqué, dates visibles.
  - Plausible : clic sur « Get notified » → `['fest_notify', { s: 'portimao' }]`.
  - qualité à 320, 375, 1280 : pas de débordement ; aucun texte visible < 12 px ; liens et boutons ≥ 44 px de haut ; contraste ≥ 4,5:1 sur titres, textes et boutons ; avec reduced-motion, aucune animation ni transition > 0,01 s ; aucune erreur de page.
- [ ] **Étape 2 :** tests rouges.
- [ ] **Étape 3 :** CSS d'après la maquette (`maquettes/festival/sources/src3.html` : `.hero`, `.ph`, `.cdn`, `.seg`, `.dg`, `.row`, `.strip`, `.gi`, `.acc`→`details`, `.nxc`), préfixé `.fs`, variables du socle. Repères Day / Night / Boat : orange / rose / turquoise + mot. FAQ en `<details>` (marche sans JS). Grille 2 colonnes ≥ 900 px.
- [ ] **Étape 4 :** JS (IIFE) : compte à rebours minute par minute ; onglets avec bulle qui glisse (`transform`), `hidden` sur les jours ; apparitions `.rv` coupées en reduced-motion.
- [ ] **Étape 5 :** tests verts ; suite verte ; commit `feat(festival): style et interactions de la page Portimão`.

### Tâche 4 : vérification visuelle et fin

- [ ] Captures 390 et 1440 px (scratchpad), relecture à l'œil, audit UX (portée : `afronation.html`, `assets/festival/*`) ; corriger les échecs avec un test d'abord.
- [ ] Revue finale de la branche (auto-revue, pas de sous-agent sans demande) ; suite verte ; push ; résumé au propriétaire.
