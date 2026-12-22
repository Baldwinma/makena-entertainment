# Page Liens (/links) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une page /links (maquette C) remplie seule depuis les pages publiées, entièrement modifiable depuis l'Admin, avec SEO neutre Afro Nation et mesure PostHog.

**Architecture:** Nouveau modèle de page `liens` dans le moteur existant (`netlify/functions/lib/site/modeles/`), rendu côté serveur par `page.mjs`. Une fonction pure `liensAuto` fusionne les pages liées (festival, voyage, soirées) avec les réglages saisis dans l'Admin ; elle sert au rendu et à l'Admin. L'Admin réutilise l'éditeur de pages (brouillon, publier, historique, aperçu) avec un rendu « une ligne » pour les listes du modèle `liens`.

**Tech Stack:** Node ≥ 20, ESM `.mjs`, Netlify Functions, Supabase `app_settings`, `node:test`, Playwright (`tests/aide.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-22-page-liens-design.md`

## Global Constraints

- Aucune table Supabase créée ou modifiée ; seulement les lignes `site:page:en:liens`, `site:brouillon:en:liens`, `site:index`.
- Texte visible du site en anglais ; Admin en FR/EN (`L(fr, en)`).
- Jamais « official », « partner », « sponsor », « presents » à côté d'« Afro Nation », jamais son logo.
- Liens passés par `lienSur`, textes par `echappe` (`e`).
- Animations : transform/opacity seulement, `prefers-reduced-motion` respecté, survol sous `(hover:hover) and (pointer:fine)`, cibles ≥ 44 px.
- Mesure : `window.mkMesure(nom, props)` (déjà en place, PostHog sans cookies).
- Commit sur `travail`, push `travail:DEV/vente-billets` après suite verte ; jamais main ni migrate.
- Fichiers ajoutés explicitement ; jamais `tests/_capture.mjs` ni `tests/_x.mjs`.

## Review Focus

1. Destination dont la page est dépubliée après avoir été surchargée dans l'Admin → la ligne disparaît du site, la surcharge reste en Admin marquée « Page absente ».
2. Soirée ★ supprimée ou passée → absente du dos, sans erreur ; une carte sans soirée montre le texte de repli.
3. Lien externe saisi `javascript:` ou adresse vide → refusé à l'enregistrement, jamais rendu.
4. Base en panne → défaut du dépôt rendu, aucune 500.
5. Deux cartes touchées vite → une seule ouverte ; toucher dans le vide ferme, toucher une soirée non.

Chaque ligne a son test dans la tâche qui possède le code (tâches 2, 3, 5).

---

## Fichiers

| Fichier | Rôle |
|---|---|
| Create `netlify/functions/lib/site/liens-auto.mjs` | fusion pages liées + réglages Admin → lignes à afficher / à éditer |
| Create `netlify/functions/lib/site/modeles/liens.mjs` | schéma (tout modifiable) + `rendre` (HTML, SEO, JSON-LD) |
| Modify `netlify/functions/lib/site/modeles/index.mjs` | enregistrer `liens: avecSeo(liens)` |
| Modify `netlify/functions/lib/site/contenu.mjs` | branche `page.modele === 'liens'` dans `chargerPage` |
| Create `donnees/pages/liens.json` + entrée dans `donnees/pages/index.json` | défaut du dépôt (puis `npm run build` régénère `defauts.gen.mjs`) |
| Create `assets/site/liens.css`, `assets/site/liens.js` | style maquette C, diaporama, flip, fermeture dans le vide, mesure |
| Modify `netlify/functions/sitemap.mjs` | priorité `liens: '0.5'` |
| Modify `netlify/functions/lib/site/admin.mjs` | action GET `liens-auto` (lignes fusionnées pour l'Admin) |
| Create `assets/admin/liens-lignes.js`; Modify `assets/admin/pages-fiche.js` | rendu « une ligne » des listes du modèle `liens` |
| Tests `tests/liens-auto.test.mjs`, `tests/site-liens.test.mjs`, `tests/admin-liens.test.mjs` | |

---

### Task 1: Fusion automatique `liensAuto`

**Files:** Create `netlify/functions/lib/site/liens-auto.mjs`; Test `tests/liens-auto.test.mjs`

**Interfaces:**
- Produces: `liensAuto(contenu, pages, soirees, aujourdHui) -> { destinations: Ligne[], annonces, externes, reseaux }`
  - `pages` : sortie de `pagesLiees(lire, ['festival','voyage'])` ; `soirees` : sortie de `pagesLiees(lire, ['evenement'])` ; `aujourdHui` : `'YYYY-MM-DD'`.
  - `Ligne = { ref, nom, dates, sous_titre, photos[], lien, bouton, avant: Soiree[], visible, valide, passe, absente, auto: true, ordre }`, `Soiree = { id, jour, mois, nom, horaire, lien }`.
  - `externes`/`reseaux` : seulement `valide && visible`, `url` passée par `lienSur` (sinon ligne ignorée).

- [ ] **Step 1: Write the failing tests**

```js
test('destination publiée sans réglage : visible, à valider, valeurs de la page', ...)
  // pages = { portimao: { _id:'portimao', _chemin:'/portimao', titre:'Portimão', debut:'2027-06-05', fin:'2027-06-13', image:'x.webp' } }
  // assert.deepEqual(pick(r.destinations[0], ['ref','nom','lien','visible','valide']), { ref:'portimao', nom:'Portimão', lien:'/portimao', visible:true, valide:false })
test('surcharge vide = valeur de la page ; surcharge remplie la remplace', ...)
test('dernier jour passé : passe=true et visible=false', ...)     // aujourdHui '2027-06-14'
test('réglage dont la page n’est plus publiée : absente=true, non visible', ...)
test('soirées ★ seulement, passées retirées, ordre par date', ...)
test('ordre manuel l’emporte sur la date', ...)
test('externe javascript: ou vide ignoré ; à valider ou masqué ignoré', ...)
test('dates affichées : « Jun 5–13, 2027 »', ...)
```

- [ ] **Step 2:** `node --test tests/liens-auto.test.mjs` → FAIL (module absent).
- [ ] **Step 3:** Implémenter. Dates via `periodeCourte` de `format.mjs` ; soirées : `soirees` dont `parent` (ref destination) === ref, filtrées sur `avant` ⊂ ids réglés et `date >= aujourdHui`.
- [ ] **Step 4:** `node --test tests/liens-auto.test.mjs` → PASS.
- [ ] **Step 5:** commit `feat(liens): fusion auto des destinations et réglages Admin`.

### Task 2: Modèle `liens` (schéma + rendu + SEO)

**Files:** Create `netlify/functions/lib/site/modeles/liens.mjs`; Modify `modeles/index.mjs`, `contenu.mjs`, `sitemap.mjs`; Create `donnees/pages/liens.json`, entrée `index.json`; Test `tests/site-liens.test.mjs`

**Interfaces:**
- Consumes: `liensAuto` (Task 1).
- Produces: `schema` avec groupes `haut {logo, nom, bio, photos[liste image], duree(nombre, défaut 5), diaporama(booleen)}`, `textes {titre_dest, titre_ext, repli, plus, tickets, notifier}`, listes `destinations[] {ref(ref festival|voyage), visible, valide, ordre, nom, dates, sous_titre, photos[], lien, bouton, avant(cases soirées)}`, `annonces[] {nom, dates, photos[], lien, bouton, visible, valide}`, `externes[] {nom, url(lien), icone(choix), sous_titre, visible, valide}`, `reseaux[]` (même forme), `indexer` (défaut true). `rendre(d, ctx) -> { titre, description, noindex, tete, corps, ld }`.
- Contenu passé à `rendre` : `{ ...complet, _lignes: liensAuto(...) }`.

- [ ] **Step 1: Failing tests** (`rendu('/links')` de `tests/aide.mjs`) :
  - un seul `<h1>` contenant « Makena Entertainment » ;
  - une `<li>` par destination visible avec `<a href="/portimao">` réel ; Punta Cana (passée) absente ;
  - dos : soirées ★ et bouton « More Portimão » ;
  - liens externes et réseaux rendus, `rel="noopener"` + `target="_blank"` sur les externes ;
  - JSON-LD : `Organization.sameAs` contient l'Instagram, `ItemList.itemListElement[0].url` = `https://makenaevents.com/portimao` ;
  - titre par défaut contient « Afro Nation Week Portimão after parties » ;
  - aucun `/(official|partner|sponsor|presents)[^.]{0,40}afro nation|afro nation[^.]{0,40}(official|partner|sponsor|presents)/i` dans le HTML ;
  - `/links` présent dans la sortie de `sitemap.mjs` ;
  - `valider(MODELES.liens.schema, {})` sans erreur sur les champs facultatifs ; `externes[0].url = 'javascript:x'` → erreur ;
  - `chargerPage` avec `lireReglage` qui lève → page rendue depuis le défaut.
- [ ] **Step 2:** `node --test tests/site-liens.test.mjs` → FAIL.
- [ ] **Step 3:** Implémenter le modèle (HTML de la maquette C, `liste-carte.html` variante C, sans compte à rebours), la branche `chargerPage`, le défaut `liens.json` (bio, 6 photos médiathèque, Eventbrite + WhatsApp community validés, réseaux de `commun.json`, Portimão `sous_titre: "Afro Nation week after parties"`), sitemap. `npm run build`.
- [ ] **Step 4:** `node --test tests/site-liens.test.mjs` → PASS.
- [ ] **Step 5:** commit `feat(liens): modèle /links, SEO et JSON-LD`.

### Task 3: Interactions du site (`liens.js` / `liens.css`)

**Files:** Create `assets/site/liens.css`, `assets/site/liens.js`; Test `tests/site-liens.test.mjs` (navigateur)

**Interfaces:** Consumes le HTML de Task 2 : `.lk-ligne[data-ref]`, `.lk-avant`, `.lk-dos`, `[data-lk-ev]`.

- [ ] **Step 1: Failing browser tests** (Playwright, 375 px et 1280 px) :
  - clic `.lk-avant` de Portimão → `.lk-ligne.retourne` = 1 ; clic sur Paris → toujours 1 (Paris) ;
  - clic sur une soirée du dos → reste ouverte ; clic sur le `<h1>` → 0 ouverte ;
  - `emulateMedia({ reducedMotion: 'reduce' })` → pas d'animation `rotateY` (getAnimations vide ou opacité seule) ;
  - `scrollWidth <= clientWidth` à 375 et 1280 ;
  - diaporama : après `duree` s, une autre photo a `opacity:1` ;
  - `window.mkMesure` espionné : `liens_ouvrir`, `liens_soiree`, `liens_plus`, `liens_externe`, `liens_reseau` envoyés avec la bonne propriété.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implémenter (flip Web Animations 220 ms / 380 ms, une carte à la fois, fermeture au `pointerdown` hors `.lk-ligne`, diaporama en fondu, `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation`).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(liens): flip, fermeture dans le vide, diaporama, mesure`.

### Task 4: Admin — lignes fusionnées

**Files:** Modify `netlify/functions/lib/site/admin.mjs`; Test `tests/admin-liens.test.mjs`

**Interfaces:** Produces GET `/api/admin-site?action=liens-auto` (droit `pages`) → `{ destinations: Ligne[] (toutes, même masquées/passées/absentes, avec la liste des soirées possibles par ligne pour les ★) }`.

- [ ] **Step 1: Failing tests:** sans session → 401 ; rôle sans droit pages → 403 ; avec droit → Portimão présent avec `soirees_possibles` incluant « Welcome Party », Punta Cana `passe: true`.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter (lit le brouillon s'il existe, sinon publié, appelle `liensAuto` avec `{ tout: true }`). **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(admin): lignes automatiques de la page Links`.

### Task 5: Admin — édition « une ligne »

**Files:** Create `assets/admin/liens-lignes.js`; Modify `assets/admin/pages-fiche.js`, `assets/admin/admin.css`; Test `tests/admin-liens.test.mjs` (navigateur)

**Interfaces:** Consumes Task 4. Pour une page `modele === 'liens'`, les listes `destinations`, `annonces`, `externes`, `reseaux` sont rendues par `monterLignes(conteneur, liste, { auto })` ; les autres champs (haut, textes, SEO) restent dans l'éditeur standard. Chaque action modifie l'objet du brouillon puis appelle le même enregistrement de brouillon que l'éditeur (aperçu en direct mis à jour).

- [ ] **Step 1: Failing browser tests** (admin connecté de test, comme les autres `admin-*.test.mjs`) :
  - chaque ligne a sur une seule ligne (même `offsetTop` à ±4 px à 1280 px) : pastilles, interrupteur `role="switch"`, ✎, ✓, et 🗑 sauf les lignes auto ;
  - interrupteur → `aria-checked="false"`, brouillon contient `visible:false`, aperçu sans la ligne ;
  - ★ sur « All White Night » → brouillon `avant` la contient ;
  - ✎ → champs sur place (nom, dates, sous-titre, lien, bouton, photos) ; Échap annule, Entrée enregistre ;
  - 🗑 Shotgun → « Supprimer Shotgun ? » + bouton rouge Supprimer + Annuler ; Supprimer retire la ligne ;
  - ✓ → pastille « Validé » ;
  - « + Ajouter un lien » ajoute une ligne en édition, « À valider » ;
  - glisser une ligne change `ordre` ;
  - lien `javascript:` → message d'erreur sur la ligne, rien enregistré ;
  - page absente → pastille « Page absente ».
- [ ] **Step 2:** FAIL. **Step 3:** implémenter (bulle/transitions existantes de l'Admin, cibles 44 px, rouge `--danger` pour Supprimer). **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(admin): page Links, tout sur une ligne`.

### Task 6: Passe finale

- [ ] `npm test` complet → tout vert (noter le nombre).
- [ ] Captures 375 / 1280 de /links et de l'Admin Links ; audit `ux-audit` ; corriger les échecs de règles dures.
- [ ] Revue de branche par un relecteur neuf (code-reviewer) ; corrections importantes en TDD.
- [ ] Mettre à jour `docs/REPRISE.md`, `docs/HANDOFF.md`, `docs/INDICATEURS.md` (/links = lien vers les pages, pas une nouvelle maison).
- [ ] Commit + `git push -q origin travail:DEV/vente-billets`.
