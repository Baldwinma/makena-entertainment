# Site entièrement piloté par l'admin : modèles de pages, rendu immédiat, admin FR/EN

Date : 2026-12-10. Décisions du propriétaire (questions posées en conversation) :

| Sujet | Décision |
|---|---|
| Où ranger les contenus | Table existante `app_settings` (lignes ajoutées, aucune table créée ni modifiée). Si une meilleure solution exige du SQL, je le fournis à appliquer à la main, sans risque pour l'existant. |
| Images envoyées | Supabase Storage (un seul fournisseur). Le SQL de création de l'espace est fourni. |
| Publication | Immédiate : une fonction Netlify construit la page, avec cache CDN purgé à chaque publication. Aucun build payant. |
| Anciennes pages 2026 | Contenu repris dans les nouveaux modèles, anciennes adresses redirigées (301). |
| Billetterie (paiement, billet, check-in) | Apparence seulement ; logique inchangée. La priorité est le visuel. |
| Admin billets et prix | Oui : modifier les billets et prix depuis l'admin. |
| Validation | Branche + PR brouillon ; fusion dans `main` seulement sur demande. |
| Langues | Admin en français et anglais. Site en anglais ; le français viendra plus tard : les contenus sont rangés par langue dès maintenant. |

## Objectif

Tout ce qu'un visiteur voit (textes, titres, images, événements, dates, FAQ, liens, boutons, données de partage) se modifie dans l'admin, sans toucher au code. Une page nouvelle (festival, soirée, voyage, guide) se crée dans l'admin à partir d'un modèle.

## Garde-fous (non négociables)

- Aucune table Supabase créée, modifiée ou supprimée par le code. Les seules écritures nouvelles sont des lignes de `app_settings` (clés préfixées `site:`) et des fichiers dans l'espace de stockage d'images.
- Rien de ce qui tourne en production ne casse : paiements Stripe, e-mails de billets, check-in, réservations de voyages gardent leur logique. Les fonctions existantes ne changent pas de comportement.
- Si Supabase ne répond pas, chaque page s'affiche avec le contenu par défaut du dépôt.
- Tout texte venant de l'admin est échappé au rendu. Aucun champ n'accepte de HTML brut. Liens : `https://…`, `mailto:`, `tel:` ou chemin interne `/…`. Images : chemin `/images/…`, `/assets/…` ou URL publique de l'espace Supabase du site.
- Toutes les fonctions admin exigent le jeton admin existant (`lib/admin-auth.js`).
- Pas de déploiement de prévisualisation ; rien dans `main` sans validation du propriétaire.

## Exigences de chaque page (propriétaire)

- PC : tout l'espace utilisé entre 1280 et 1920 px (largeur commune `--mk-max`, colonnes et grilles alignées). Test : à 1440 et 1920 px, le contenu de chaque section occupe au moins 80 % de la largeur utile.
- SEO : titre et description uniques par page (modifiables dans l'admin), canonique, Open Graph et Twitter, JSON-LD adapté (Event, Organization, FAQPage, BreadcrumbList), un seul h1, liens internes, plan du site.
- Parcours : action principale au premier écran et dans la barre du bas, trois clics au plus jusqu'au billet.
- Effet waouh : un moment visuel fort par page, sans nuire à la vitesse (LCP) ni à l'accessibilité (reduced-motion).

## Urgence (propriétaire)

Créer l'urgence avec des faits : compte à rebours réel, disponibilité et paliers lus en direct (`ticket-availability`), prix qui monte au palier suivant, mention « presque complet » seulement si vraie. Aucune fausse rareté. Chaque page est revue pour la conversion.

## Modèle de contenu

### Pages

Chaque page publique a un identifiant (`accueil`, `portimao`, `dc`, `paris`, `afriskii`…), un **modèle** et un **chemin** (`/`, `/afronation`, `/afro-plus-dc`…).

- Contenu par défaut, versionné : `donnees/pages/<id>.json` (sert de première version et de secours).
- Index par défaut : `donnees/pages/index.json` : `[{ id, modele, chemin, titre, statut }]` où `statut` ∈ `publie | brouillon | archive`.
- Contenu publié : ligne `app_settings` clé `site:page:<langue>:<id>` (JSON).
- Brouillon : clé `site:brouillon:<langue>:<id>`.
- Index modifié dans l'admin : clé `site:index` (remplace l'index par défaut quand il existe).
- Réglages communs (en-tête, menu, pied, liens sociaux, e-mail de contact, liste d'invités) : page spéciale `commun`, modèle `commun`, injectée dans toutes les pages.
- Langue : `en` maintenant. `fr` plus tard, même structure ; à défaut d'une version `fr`, la version `en` s'affiche.

### Modèles

Chaque modèle est décrit par un **schéma** (`netlify/functions/lib/site/schemas/<modele>.mjs`) : liste des champs avec type, libellé FR/EN, aide, obligatoire ou non, valeurs permises. Le schéma sert trois fois : validation à l'enregistrement, formulaire de l'admin généré automatiquement, contrôle des contenus par défaut dans les tests. Types : `texte`, `texte_long`, `image` (+ texte alternatif), `lien`, `date`, `heure`, `nombre`, `choix`, `booleen`, `liste` (de sous-objets), `couleur` (parmi la palette).

| Modèle | Pages | Contenu |
|---|---|---|
| `accueil` | `/` | haut de page (photos, titre en lignes, bouton), villes, tableau des événements, voyages, records, éditions passées, phrase, chiffres, FAQ, liste |
| `festival` | `/afronation`, `/afro-plus-dc`, `/fete-de-la-musique`, nouveaux | celui de Portimão : haut, édition passée ou à venir, galerie, infos, FAQ, guides, autres |
| `evenement` | `/events/<slug>` | une soirée : photo, date, heures, lieu, adresse, tenue, description, billets (lien vers l'achat existant), festival parent |
| `voyage` | `/afriskii`, `/jamaica`, `/punta-cana`, `/stay-slay` | haut, dates, lieu, programme jour par jour, ce qui est inclus, prix affichés, FAQ, formulaire ou bouton de réservation existant |
| `voyages` | `/trips` | liste des voyages |
| `guide` | guides Portimão, FAQ Portimão | titre, introduction, sections (titre, texte, liens), FAQ |
| `simple` | `/privacy`, `/terms`, `/refunds`, `/404` | titre, date de mise à jour, sections de texte |
| `formulaire` | `/sign-up`, `/ambassador` | textes autour du formulaire existant (logique du formulaire inchangée) |

Les pages de billetterie (`/ticket`, `/checkout-success`, `/check-in`, packages) gardent leur HTML et leur logique : elles reçoivent le socle visuel, et leurs textes fixes passent dans un modèle `billetterie` quand c'est possible sans toucher au script.

## Rendu

- Une fonction Netlify (`netlify/functions/page.mjs`, format v2) répond sur `/*` avec `preferStatic: true` : un fichier statique existant gagne toujours ; sinon la fonction cherche le chemin dans l'index, charge le contenu (`app_settings`, sinon défaut), rend la page et pose le socle.
- Les pages migrées perdent leur fichier `.html` statique (sinon il gagnerait). Le rendu par défaut reste identique à la page générée aujourd'hui (tests de non-régression).
- Cache : `Netlify-CDN-Cache-Control: public, durable, s-maxage=31536000, stale-while-revalidate=86400`, `Netlify-Cache-Tag: site,page-<id>`, navigateur `Cache-Control: public, max-age=0, must-revalidate`. La publication purge `page-<id>` (ou `site` pour la page `commun`).
- Aperçu : `?apercu=1` avec le jeton admin rend le brouillon, jamais mis en cache.
- Les modules de rendu sont du JavaScript (ESM) partagé par la fonction, les tests et l'outil de démarrage. L'outil Python actuel (`outils/festival/genere.py`) est remplacé.

## Admin

- Adresse `/admin`. L'ancien admin (`admin.html`, check-in, commandes) reste disponible à `/admin/outils` le temps de la migration, puis ses écrans passent dans le nouvel admin avec le nouveau design, sans changer leurs appels.
- Connexion : `admin-login` existant ; jeton dans le même stockage.
- Langue de l'interface : bouton FR / EN, mémorisé.
- Sections :
  1. **Pages** : liste (titre, modèle, chemin, statut, dernière modification), recherche. Ouvrir une page = formulaire généré par le schéma, regroupé par section de la page, avec aperçu. Actions : Enregistrer le brouillon, Aperçu, Publier, Revenir à la version publiée, Archiver. Créer une page : choisir un modèle, un titre, un chemin (vérifié libre).
  2. **Commun** : en-tête, menu, pied de page, réseaux sociaux.
  3. **Images** : envoyer (JPEG, PNG, WebP ; 8 Mo max ; converties côté navigateur en WebP 1600 px), choisir, texte alternatif obligatoire.
  4. **Billets et prix** : billets du catalogue existant ; prix, capacité, ouverture et fermeture par palier via `ticket_config_overrides` (déjà utilisé par l'achat). Nouveaux billets : catalogue complémentaire dans `app_settings` (`site:billets`), lu par le catalogue existant après les billets du code, sans changer ceux-ci.
  5. **Opérations** (écrans existants, nouveau design) : commandes, remboursements, renvoi de billets, envois groupés, check-in, ambassadeurs, réservations de voyages, réglages.
- Toute action destructrice demande une confirmation qui nomme l'élément.

## Images

- Espace Supabase Storage `site` public en lecture ; écriture seulement par la fonction admin (clé de service, déjà configurée). SQL fourni dans `docs/supabase/a-appliquer.sql`, idempotent (`on conflict do nothing`), sans effet sur l'existant.
- Tant que l'espace n'existe pas, l'envoi d'image affiche un message clair et l'admin propose les images déjà sur le site.

## Redirections

- `netlify.toml` : 301 des anciennes adresses vers les nouvelles (ex. `/dc-welcome-party` → `/events/dc-welcome-party`, `/welcome-party-portimao` → `/events/portimao-welcome-party`, `/punta-cana-deck` et `/punta-cana-flyer` → `/punta-cana`, `/checkout-test` → `/`).
- `sitemap.xml` produit par une fonction à partir de l'index.

## Erreurs et cas limites

- Contenu invalide à l'enregistrement : refusé, message par champ (« Titre : obligatoire »), rien n'est écrit.
- Chemin déjà pris ou réservé (`/admin`, `/.netlify`, fichiers statiques) : refusé.
- Deux personnes modifient la même page : l'enregistrement porte la date de la version lue ; si elle a changé entre-temps, refus avec « Cette page a été modifiée par … à … : rechargez ».
- Supabase indisponible : le site sert le contenu par défaut ; l'admin affiche « Base indisponible, réessayez ».
- Purge du cache en échec : la publication réussit, l'admin signale que la page se mettra à jour sous 24 h au plus.

## Tests

- Chaque schéma valide son contenu par défaut ; chaque modèle rend son contenu par défaut sans erreur et échappe les textes.
- Non-régression : `/`, `/afronation` rendus par la fonction gardent les mêmes tests navigateur qu'aujourd'hui.
- Fonction : contenu publié prioritaire sur le défaut ; défaut si Supabase échoue ; 404 sur chemin inconnu ; aperçu refusé sans jeton.
- Fonctions admin : 401 sans jeton ; validation ; conflit de version ; publication écrit la bonne clé et demande la purge ; aucune écriture hors `app_settings` clés `site:` et stockage `site`.
- Admin (navigateur) : connexion, liste, édition, aperçu, publication, création, image, prix ; FR/EN ; clavier ; 375 et 1280 px.
- Toutes les pages publiques : pas de débordement, textes ≥ 12 px, cibles ≥ 44 px, contrastes AA, reduced-motion.
