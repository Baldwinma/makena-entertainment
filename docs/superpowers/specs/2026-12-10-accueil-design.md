# Page d'accueil — refonte visuelle (conception)

Date : 2026-12-10 · Branche : `claude/refonte-visuelle` · Source visuelle : `maquettes/accueil/index.html` (validée par le propriétaire)

## But

Remplacer `index.html` par la maquette d'accueil validée, branchée sur le socle visuel (`assets/socle/`), sans toucher Supabase, Stripe, billets ni admin.

## Ce que le propriétaire a décidé

- Option A : texte dans `index.html` ; style et comportements propres à la page dans `assets/accueil/accueil.css` et `assets/accueil/accueil.js` ; photos en fichiers `images/accueil/*.webp`.
- Les boutons « Reserve » et « Get your spot » mènent directement à `/afriskii` (pas de panneau de chambres, pas de prix en double).

## Hypothèses (présentées, non contestées)

- Calendrier 2027 repris de la maquette : Berlin (Makena × KDK, 14–17 mai), Paris (Fête de la Musique, 18–22 juin), Albanie (29 juin–2 juil.), Londres (Notting Hill Carnival, 26–30 août), Washington D.C. (AfroFest, 2–6 sept.).
- L'ancienne fenêtre « discount » et le carrousel Instagram quittent l'accueil ; le formulaire de réduction reste sur `/sign-up`.
- « Get on the list » contrôle l'e-mail puis envoie vers `/sign-up` avec l'e-mail prérempli (même clé `mk-gl-email` que le pied de page). Aucun nouvel envoi de données.

## Structure de la page

1. `<head>` : métadonnées actuelles gardées (titre, description, Open Graph, JSON-LD, Plausible, `theme-init.js`), marqueur `SOCLE:HEAD`, `accueil.css`.
2. `SOCLE:ENTETE` et `SOCLE:MENU` (remplacent l'en-tête de la maquette).
3. Sections de la maquette, dans l'ordre : accueil (titre qui défile, compte à rebours Afriskii au 2027-02-04), « On sale now » (`id="events"`), « Coming up » (filtre All / Featured), bandeau des genres, chiffres (« Good times, on record »), événements passés, « A community », FAQ en discussion (`id="faq"`), « Get on the list ».
4. `SOCLE:PIED` posé avec `--sans-liste` (la page a déjà son formulaire).
5. Barre collante du socle (`.mk-sb`) : prochain événement Afriskii → `/afriskii`.

## Règles

- `<html class="mk">` ; classes de la page sans collision avec `mk-` / `vy-`.
- Liens réels uniquement (aucun `href="#"`) ; adresses propres (`/afriskii`, `/sign-up`, `/trips`…).
- Mouvements limités à transform / opacity ; `prefers-reduced-motion` coupe les animations.
- Aucun texte visible sous 12 px, aucune cible sous 44 × 44 px, aucun débordement horizontal à 375 et 1280 px.
- Aucun e-mail ni texte libre dans les événements Plausible.
- Photos : chaque fichier ≤ 150 Ko.

## Erreurs

- Stockage de session refusé : la navigation vers `/sign-up` a lieu quand même.
- Sans JavaScript : contenu lisible, « Get on the list » mène à `/sign-up`, liens fonctionnels.

## Tests (Playwright, `tests/accueil.test.mjs`)

Aucune erreur JS · pas de débordement 375/1280 · tailles 12 px / 44 px · `/#events` et `/#faq` visibles après navigation · « Reserve » → `/afriskii` · formulaire : vide, incomplet, puis `/sign-up` avec e-mail repris · compte à rebours non nul avant la date · filtre Featured réduit la liste · reduced-motion respecté · sans JS : formulaire → `/sign-up` · photos ≤ 150 Ko · aucun `href="#"`.

## Hors champ

Autres pages, og:image et favicon, sécurité et admin.
