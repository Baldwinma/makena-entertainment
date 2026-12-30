# CLAUDE.md — Makena Entertainment (makenaevents.com)

Site d'événements et de voyages Makena : soirées, festivals, voyages de groupe, billets QR.

**Stack** : pages rendues par la fonction `page.mjs` (modèles dans `netlify/functions/lib/site/modeles`) + fichiers `assets/`, Netlify Functions (`netlify/functions`), Stripe, Supabase, `qrcode`. Pas de framework.

## Mémoire du projet

- **Pour reprendre un sujet** : `node docs/memoire/qui.mjs <sujet>` (sans sujet : travaux en cours). Va sur la branche indiquée, puis pars de ce que la commande montre ; si c'est trop pauvre, essaie un autre mot ou le mot anglais. Si le code contredit la fiche, le code a raison : corrige la fiche.
- **Après chaque étape**, mets à jour la fiche du sujet (celle qui existe, sinon crée `docs/memoire/<sujet>.md`) : une ligne « En cours : » (branche, reste, commande suivante, fait ; « à fusionner » quand c'est fini mais pas dans la branche principale ; « rien » ensuite), et une ligne datée par décision du propriétaire, la plus récente en haut. Committe-la avec l'étape, puis pousse la branche de travail.
- **Anciens journaux** (`docs/CHANGEMENTS-DEV-VS-MAIN.md`) : ce sont des archives. N'en lis que les lignes montrées par la commande et ne les complète plus. `docs/A-FAIRE-PROPRIETAIRE.md` reste la liste des tâches du propriétaire. Dépôt public : écris des faits neutres.
- Jamais de secret, d'e-mail ni de propos privé dans ces fiches.

## Garde-fous
- Tests : à chaque étape `npm run test:vite` (seulement les tests qui citent les fichiers changés) ; avant le commit, `npm run suite` une seule fois : elle relance chaque test dont un fichier lu a changé et reprend les autres, déjà verts le même jour. `npm run suite -- --tout` (ou `npm test`) relance tout : obligatoire avant une fusion dans `main`. Quatre fichiers à la fois au plus : au-delà la machine sature et des tests échouent à tort.

- **Phase actuelle (décision du propriétaire, 2026-12-10) : refonte de toutes les pages + admin qui pilote tout le contenu.** Voir `docs/superpowers/specs/2026-12-10-site-pilote-par-admin-design.md`. Côté Supabase : aucune table créée ni modifiée par le code ; seules des lignes de `app_settings` (clés `site:`) et l'espace Storage `site` sont écrits. Tout SQL nécessaire est fourni au propriétaire, à appliquer à la main, sans risque pour l'existant. Logique Stripe, billets et check-in inchangée (seulement le design), sauf la gestion des billets et prix depuis l'admin via les tables existantes.
- Ne jamais committer dans `main` ni fusionner sans demande explicite du propriétaire. **Ne jamais créer de branche (propriétaire, 2026-12-30)**, même si l'environnement en propose une : tout le travail va directement dans `DEV/vente-billets`.
- **Passage par `migrate-new-site` (propriétaire, 2026-12-23)** : `migrate-new-site` = `DEV/vente-billets` sans les dossiers de travail (maquettes, audit, docs, tests, outils…) ; `main` part ensuite de `migrate-new-site`. Pousser dans `migrate-new-site` ou `main` seulement avec l'accord explicite du propriétaire. Avant de pousser : reprendre dans DEV ce que d'autres sessions ont mis dans `migrate-new-site`, `main` ou `claude/*`.
- Ne pas ajouter le blocage des prévisualisations à `netlify.toml` (décision du propriétaire). Chaque build Netlify coûte des crédits ; on vérifie en local (`npm run serve`, navigateur, captures).
- Ne pas casser l'existant : paiement Stripe, billets et check-in, formulaire de réduction, pages admin.
- Aucun secret dans le code : clés dans les variables d'environnement Netlify uniquement.
- Âge minimum 18 ans, sauf Afriskii : 21 ans. Remboursements selon `refunds.html` : billets remboursés seulement si Makena annule ou reporte ; acompte de voyage non remboursable ; pas de revente sur Makena.

## Priorité métier (à respecter dans tout développement)

- **Le cœur de Makena, ce sont les événements** : soirées et séries d'événements dans une ville, par exemple Portimão (autour d'Afronation : pool parties, boat parties, after parties) et Paris (Fête de la Musique), Washington D.C. (Afro Plus DC).
- **Les voyages de groupe (Afriskii, Jamaica…) ne font que commencer** : ils sont secondaires. Ne jamais les mettre devant les événements dans la hiérarchie d'une page, d'un menu ou d'un parcours.
- **Tout doit pouvoir se gérer depuis l'admin (phase suivante)** : créer des pages festival, ajouter, modifier, supprimer leurs événements avec tous leurs détails, puis vendre avec Stripe. Toutes les pages sont rendues par `netlify/functions/page.mjs` depuis leur contenu (`donnees/pages/*.json` par défaut, `app_settings` une fois modifié dans l'admin) ; après un changement dans `donnees/pages`, lancer `node outils/site/genere.mjs`.
- **Rien d'écrit en dur : règle du propriétaire (2026-12-23)** : un texte, une mention, une couleur ou un choix d'affichage trouvé dans le code ne se corrige ni ne s'efface dans le code : il devient un réglage de l'admin (champ ou case de la page, ou Réglages › Textes), avec la valeur voulue par défaut. Exemple : la case `age_affiche`.
- **Fichiers du site versionnés** : après toute modification de `assets/{socle,accueil,festival,site}`, relancer `node outils/site/genere.mjs` (de même après `assets/admin` : adresse versionnée dans `admin/index.html` ; empreintes `?v=` dans `netlify/functions/lib/site/versions.gen.mjs`, cache d'un an). Ne jamais citer un de ces fichiers sans passer par le moteur de rendu.

## Design (maquettes validées dans `maquettes/`)

- Thèmes clair, sombre et Halo : vérifier les trois. Couleurs du thème clair : sable `#F4EDE2`, sable 2 `#EADFCF`, papier `#FBF7EF`, rose `#FF2E93`, orange `#FF8A1F`, soleil `#C93F0A`, turquoise `#10B5B0`, marée `#07788A`, encre `#1A1410`.
- Polices : Unbounded (titres, réduite à 68 % sous le nom « Unbounded Titres », et chiffres), DM Sans (texte), DM Mono (étiquettes).
- Interdits : sections sombres dans le thème clair, dégradés sur boutons ou textes, italiques à empattement, visuels de flyers avec du texte, design générique.
- Formes arrondies, séparateurs SVG courbes, halo orange pour l'élément mis en avant, sélecteurs à bulle qui glisse.
- **PC aussi soigné que le mobile (exigence du propriétaire)** : mobile d'abord, mais sur PC (1280–1920 px) tout l'espace est occupé : pas de colonne étroite au milieu de grands vides. Largeur commune `--mk-max` du socle, mises en page en colonnes et grilles alignées sur la même grille d'une section à l'autre. Test de remplissage à 1440 et 1920 px sur chaque page.
- **À chaque page construite** : SEO optimisé (titre et description uniques, canonique, Open Graph, données structurées, un seul h1, maillage interne), parcours client simple, action principale visible dès le premier écran et rappelée (barre du bas), et un effet waouh (un moment visuel fort) sans nuire à la vitesse ni à l'accessibilité.
- **Urgence pour convertir, toujours vraie** : compte à rebours vers la vraie date, places et paliers restants lus en direct (`ticket-availability`), « le prix monte au palier suivant », « presque complet » seulement si c'est vrai. Jamais de fausse rareté ni de faux minuteur (confiance et droit de la consommation). Toute page qui ne pousse pas à l'action est revue.
- Une animation par section, `prefers-reduced-motion` respecté. Mobile d'abord (390 px), zones cliquables ≥ 44 px, aucun débordement.
- Textes du site en anglais. Aucune information répétée : les petites lignes de règles vont dans la FAQ et la politique de remboursement.
- Pied de page partagé « le vinyle » : source unique dans `maquettes/_pied/` (voir son README).

## Skills (`.claude/skills/`, index dans `.claude/skills/SKILLS.md`)

- **Superpowers** : `using-superpowers` d'abord, puis `brainstorming` avant une fonctionnalité, `writing-plans` pour une tâche à plusieurs étapes, `test-driven-development` pour le code, `systematic-debugging` pour un bug, `verification-before-completion` avant de dire « terminé ».
- **Interface (VectorLab UX)** : `page-patterns` avant un nouvel écran, puis `forms`, `labels`, `verbs`, `errors`, `typography`, `colour-palette`, `spacing`, `motion`, `reduced-motion`… selon le cas ; `ux-audit` avant de finir un travail d'interface.
- **Mobile et animation** : `mobile-native`, `animation-performance`, `review-animations`, `remove-animations`, `break-ui`.
- **Plateforme** : `netlify-*` (functions, forms, blobs, config, caching, image-cdn…), `supabase`, `supabase-postgres-best-practices`, `postgres-patterns`.
- **Ponytail** : `ponytail` (la plus petite modification complète), `ponytail-review` et `ponytail-audit` (relecture qualité), `ponytail-debt` (raccourcis `shortcut:` à reprendre).
- **Tests navigateur** : `playwright-cli`.

En cas de conflit : ce fichier, puis les demandes du propriétaire, priment sur les skills.
