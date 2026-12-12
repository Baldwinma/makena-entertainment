# Site piloté par l'admin — plan de réalisation

> **Pour l'exécutant :** superpowers:executing-plans, tâche par tâche, en TDD. Cases `- [ ]` pour le suivi.

**But :** toutes les pages visibles rendues depuis des contenus modifiables dans un admin FR/EN, sans toucher au code.

**Architecture :** des modèles (schéma + rendu JS) ; une fonction Netlify `page.mjs` sur `/*` (`preferStatic`) rend la page depuis `app_settings` (clés `site:`) ou, à défaut, depuis `donnees/pages/*.json` ; cache CDN purgé à la publication. L'admin `/admin` génère ses formulaires à partir des schémas.

**Pile :** HTML/CSS/JS sans framework, Netlify Functions (v1 CommonJS existantes + v2 ESM nouvelles), Supabase (`app_settings`, Storage), Playwright + `node --test`.

**Spec :** `docs/superpowers/specs/2026-12-10-site-pilote-par-admin-design.md`

## Contraintes globales

- Aucune table Supabase créée ou modifiée ; écritures nouvelles seulement dans `app_settings` (clés `site:`) et l'espace Storage `site`.
- Fonctions existantes (paiement, billets, check-in, voyages) : comportement inchangé.
- Textes échappés au rendu ; liens `https:`, `mailto:`, `tel:` ou `/…` ; images `/images/…`, `/assets/…` ou URL publique Storage `site`.
- Supabase indisponible → contenu par défaut du dépôt.
- Site en anglais ; contenus rangés par langue (`en`, `fr` plus tard).
- 18 ans minimum (Afriskii 21) ; remboursements selon `/refunds`.
- Design : socle (`assets/socle`), thème clair, pas de dégradé sur boutons, cibles ≥ 44 px, aucun débordement 320–1440 px, reduced-motion.
- Pas de deploy preview ; rien dans `main` ; suite complète verte avant chaque commit.

## Points d'attention (Review Focus)

- Contenu publié partiel ou d'un ancien schéma (champ manquant) → la page s'affiche avec les valeurs par défaut du champ, sans erreur 500. Test dans Task 2.
- Texte contenant `<script>` ou `"` dans un titre, une URL `javascript:` → échappé / refusé. Tests dans Tasks 2 et 10.
- Chemin créé dans l'admin qui masque une page existante (`/ticket`, `/admin`) → refusé. Test dans Task 12.
- Deux onglets admin qui publient la même page → le second reçoit un conflit. Test dans Task 10.
- Billet ajouté dans l'admin → les billets du code restent identiques au centime près. Test dans Task 13.

---

### Task 2: Moteur de rendu et page Portimão servie par la fonction

**Fichiers :** créer `netlify/functions/lib/site/{echappe,champs,contenu,rendu,socle}.mjs`, `netlify/functions/lib/site/modeles/festival.mjs`, `netlify/functions/page.mjs`, `donnees/pages/index.json`, `donnees/pages/portimao.json` (repris de `donnees/festivals/portimao.json`), `outils/site/genere.mjs` ; modifier `tests/aide.mjs` (le serveur de test délègue à `page.mjs` quand aucun fichier statique n'existe), `package.json` (`@netlify/functions`) ; supprimer `afronation.html`, `outils/festival/*`, `donnees/festivals/` après reprise.

**Interfaces produites :**
- `echappe(s): string`, `attr(s): string`, `lienSur(u): string|null`, `imageSure(u): string|null` (`echappe.mjs`).
- `valider(schema, contenu): {ok:boolean, erreurs:[{champ, message}]}` et `completer(schema, contenu): contenu` (`champs.mjs`).
- Un modèle exporte `{ id, schema, rendre(contenu, ctx): {titre, description, html, ld, image} }`.
- `chargerPage({chemin, langue, apercu, lireReglage}): {page, contenu}|null` (`contenu.mjs`) ; `lireReglage(cle): Promise<string|null>` injectable.
- `rendrePage(page, contenu, commun): string` (`rendu.mjs`) — document complet avec socle.
- `page.mjs` : `export default async (req, context) => Response`, `export const config = { path: '/*', preferStatic: true }`.

- [ ] Tests (`tests/site-moteur.test.mjs`) : échappement ; `lienSur('javascript:x') === null` ; `valider` refuse un titre vide ; `completer` remplit un champ manquant ; `rendrePage` de `portimao` défaut contient le h1 « Makena returns in Portimão » et 14 `article.fs-ev` ; contenu publié prioritaire ; lecture en échec → défaut ; chemin inconnu → 404 avec page 404 ; en-têtes `Netlify-CDN-Cache-Control` et `Netlify-Cache-Tag: site,page-portimao`.
- [ ] Les 10 tests existants de `tests/festival.test.mjs` passent sur `/afronation` servie par la fonction.
- [ ] Implémenter, suite verte, commit `feat(site): moteur de rendu et page Portimão servie par la fonction`.

### Task 3: Accueil piloté par les données

**Fichiers :** `lib/site/modeles/accueil.mjs`, `donnees/pages/accueil.json`, `donnees/pages/commun.json` (en-tête, menu, pied, réseaux), `lib/site/modeles/commun.mjs` ; supprimer `index.html` et `outils/accueil/*` après reprise.

- [ ] Test : le rendu par défaut de `/` garde tous les tests `accueil*.test.mjs` verts ; un titre modifié dans le contenu publié apparaît ; le menu vient de `commun`.
- [ ] Implémenter, suite verte, commit.

### Task 4: Festivals D.C. et Paris

**Fichiers :** `donnees/pages/dc.json` (`/afro-plus-dc`), `donnees/pages/paris.json` (`/fete-de-la-musique`), flyers WebP sous `images/festival/<id>/` ; supprimer `afro-plus-dc.html`, `fete-de-la-musique.html`.

- [ ] Test : chaque page rend ses événements depuis les anciennes pages (noms, dates), aucun lien mort, qualité 320/375/1280.
- [ ] Implémenter, suite verte, commit.

### Task 5: Modèle soirée `/events/<slug>`

**Fichiers :** `lib/site/modeles/evenement.mjs`, `donnees/pages/ev-*.json` (dc-* ×10, welcome-party-portimao, after parties, pool, boat) ; redirections 301 dans `netlify.toml` ; supprimer les anciens `.html`.

- [ ] Test : chaque ancienne adresse → 301 vers `/events/…` (lecture de `netlify.toml`) ; la page soirée affiche date, heures, lieu, bouton vers l'achat existant (`/ticket?…` inchangé) ; JSON-LD `Event`.
- [ ] Implémenter, suite verte, commit.

### Task 6: Voyages

**Fichiers :** `lib/site/modeles/{voyage,voyages}.mjs`, `donnees/pages/{afriskii,jamaica,punta-cana,stay-slay,trips}.json` ; les formulaires et appels existants (`trip-interest`, `trip-booking-checkout`) gardés tels quels dans le rendu.

- [ ] Test : formulaires présents avec les mêmes `name`/`action` qu'avant ; 21+ pour Afriskii ; voyages jamais avant les événements dans le menu.
- [ ] Implémenter, suite verte, commit.

### Task 7: Guides et FAQ Portimão

**Fichiers :** `lib/site/modeles/guide.mjs`, `donnees/pages/{faq-portimao,…}.json`, redirections.
- [ ] Test : sections, FAQ `details`, liens internes valides. Commit.

### Task 8: Pages simples et formulaires

**Fichiers :** `lib/site/modeles/{simple,formulaire}.mjs`, `donnees/pages/{privacy,terms,refunds,404,sign-up,ambassador}.json`.
- [ ] Test : textes légaux repris mot pour mot (comparaison du texte visible avant/après) ; formulaires inchangés. Commit.

### Task 9: Design billetterie

**Fichiers :** `ticket.html`, `checkout-success.html`, `check-in.html`, `makena-all-packages-portimao.html`, `dc-packages.html` : socle + nouveau style, scripts intacts.
- [ ] Test : mêmes identifiants et scripts qu'avant (liste des `id` et `src` comparée) ; qualité 375/1280. Commit.

### Task 10: Admin — coque FR/EN et éditeur de pages

**Fichiers :** `admin/index.html` (servi à `/admin`), `assets/admin/{admin.css,admin.js,i18n.js,formulaire.js}`, `netlify/functions/admin-site.mjs` ; l'ancien `admin.html` déplacé à `/admin/outils`.

**Interfaces :** `admin-site` — `GET ?action=liste`, `GET ?action=page&id=`, `POST {action:'brouillon'|'publier'|'retablir'|'archiver', id, contenu, version}` ; réponse `{ok, version}` ou `{erreurs}` / 409.
- [ ] Tests : 401 sans jeton ; contenu invalide → 400 avec erreurs par champ, rien d'écrit ; publication écrit `site:page:en:<id>` et appelle la purge ; conflit de version → 409 ; navigateur : connexion, édition d'un titre, aperçu, publication, FR/EN, clavier, 375/1280. Commit.

### Task 11: Images (Supabase Storage)

**Fichiers :** `netlify/functions/admin-images.mjs`, `assets/admin/images.js`, `docs/supabase/a-appliquer.sql`.
- [ ] Tests : 401 ; type et taille refusés ; envoi vers l'espace `site` ; espace absent → message clair ; champ image de l'éditeur choisit une image. Commit.

### Task 12: Créer et supprimer des pages depuis un modèle

- [ ] Tests : création avec chemin libre, refus d'un chemin réservé ou pris, la nouvelle page s'affiche après publication, archivage → 404 ; événements d'un festival ajoutés, modifiés, supprimés. Commit.

### Task 13: Billets, prix et outils existants

**Fichiers :** écran admin Billets (via `admin-ticket-config` existant), `lib/ticket-catalog.js` lit en plus `site:billets` ; écrans Opérations restylés appelant les fonctions existantes.
- [ ] Tests : catalogue du code identique avec ou sans `site:billets` ; un billet ajouté est trouvé par `getTicketDefinition` ; prix modifié via override. Commit.

### Task 14: Redirections, nettoyage, plan du site

- [ ] Tests : `sitemap.xml` liste les pages publiées ; aucune page orpheline ; toutes les anciennes adresses répondent 301 ou 200. Commit.

### Task 15: Relecture finale, audit UX, PR brouillon à jour

- [ ] Relecture de toute la branche, audit UX 375/1280 de chaque page, mise à jour de la PR brouillon.
