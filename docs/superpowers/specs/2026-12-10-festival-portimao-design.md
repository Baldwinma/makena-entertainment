# Page festival Portimão (`/afronation`) : modèle de page festival piloté par les données

Date : 2026-12-10. Design approuvé en conversation (option 1 : annonce 2027 + rappel 2026, sans vente).

## Pourquoi

Portimão (semaine Afronation) est le premier événement de Makena. La page actuelle est une archive 2026 avec des liens de vente Eventbrite, une fenêtre « All Access Pass » et des liens vers des pages qui n'existent pas.
La nouvelle page annonce l'édition 2027, montre ce qui s'est passé en 2026 et fait s'inscrire les visiteurs pour être prévenus.

Le propriétaire veut, plus tard, **tout gérer depuis l'admin** : créer des pages festival, et ajouter, modifier ou supprimer leurs événements avec tous leurs détails, puis vendre les billets avec Stripe.
La page est donc construite comme un **modèle de page festival** rempli par un fichier de données. Portimão en est le premier exemple.

## Hors périmètre (phase actuelle : refonte visuelle uniquement)

- Rien côté Supabase, Stripe, billets, admin.
- Aucune vente sur la page : pas de prix, pas de passes, pas de lien Eventbrite, pas de `?buy=1`.
- Les pages d'événement 2026 (`welcome-party-portimao.html`…) ne sont pas refaites.

## Phase suivante (notée ici, pas faite maintenant)

- Écrans admin : créer, modifier, supprimer un festival et ses événements (tous les champs du schéma ci-dessous, photos comprises).
- Les données passent du fichier JSON à Supabase, avec le même schéma. La page lit alors ces données.
- Le paiement Stripe est activé à ce moment-là : les champs `billets` des événements sont remplis et les boutons d'achat apparaissent.

## Données : un fichier par festival

Fichier : `donnees/festivals/portimao.json`. C'est la seule source des contenus de la page.

```
festival
  slug            "portimao"
  page            "afronation.html"         fichier généré
  ville, pays     "Portimão", "Portugal"
  titre           "Makena returns in Portimão"
  accroche        courte phrase sous le titre
  debut, fin      "2027-06-05", "2027-06-13"  (édition annoncée)
  statut          "annonce" | "en_vente" | "passe"
  age_min         18
  photo_haut      chemin d'image
  inscription     "/sign-up"                lien « Get notified »
  edition_passee  { annee, debut, fin, evenements: [Événement…] }
  galerie         [ { photo, alt } ]
  infos           [ { icone, titre, texte } ]   « Good to know »
  faq             [ { q, r } ]
  guides          [ { titre, texte, lien } ]    pages Portimão existantes
  autres          [ { ville, dates, lien } ]    autres événements Makena

Événement
  id              "welcome-party"           stable, unique dans le festival
  nom             "Welcome Party"
  date            "2026-06-30"
  debut, fin      "22:00", null             fin facultative
  type            "jour" | "nuit" | "bateau"
  lieu, adresse   facultatifs
  description     courte
  tenue           facultatif (ex. « All white »)
  photo           chemin d'image
  page            lien de la page de l'événement, ou null
  billets         null maintenant ; plus tard { url | stripe_price_id, prix, devise }
```

- Les 14 événements 2026 réels, repris de la page actuelle (dates, heures, adresse du Welcome Party, descriptions). Aucune donnée simulée de la maquette.
- `page` vaut `null` pour les 14 : seule `welcome-party-portimao.html` existe, et c'est une page de vente 2026. Une carte sans `page` n'est pas un lien.

## Génération

- Outil : `python3 outils/festival/genere.py donnees/festivals/portimao.json`. Il écrit le contenu de `<main>` dans `afronation.html`, entre les marqueurs `<!--FESTIVAL:DEBUT-->` et `<!--FESTIVAL:FIN-->`, ainsi que le JSON-LD de l'événement.
- Option `--verifier` : sort en erreur si la page n'est pas à jour avec les données (utilisé par les tests).
- Le HTML est statique : la page se lit sans JavaScript et reste indexable.
- Le socle (en-tête, menu, pied) est posé comme ailleurs avec `outils/socle/pose.py`.
- Pour un nouveau festival : un nouveau fichier JSON, puis on lance l'outil. Aucun code à écrire.

## La page, de haut en bas

Style : maquette festival validée (`maquettes/festival/`), thème clair du site, polices locales.

1. **Haut de page**
   - Grand titre **« Makena returns in Portimão »**, sur une ligne si possible, sinon deux.
   - Dates « Jun 5–13, 2027 », lieu « Portimão, Portugal », badge « 18+ ».
   - Compte à rebours jours / heures / minutes jusqu'au 2027-06-05 00:00 (même cible que l'accueil).
   - Bouton principal **« Get notified »** vers `/sign-up` ; bouton secondaire **« See 2026 »** vers `#recap`.
   - Photo de fond : `images/accueil/boat.webp`.
2. **« Last time in Portimão. »** (`#recap`)
   - Sous-titre : « Jun 30 – Jul 6, 2026 · 14 events ».
   - Onglets : All, puis un onglet par jour (Jun 30 … Jul 6), avec la bulle qui glisse. Sans JavaScript, tous les jours sont visibles.
   - Événements groupés par jour, triés par jour puis par heure de début. Chaque carte : photo, nom, horaire, repère Day / Night / Boat (couleur + mot).
3. **Galerie 2026** : 4 à 6 photos existantes, défilement horizontal dans son cadre. Pas d'avis inventés.
4. **« Good to know. »** (`#know`)
   - Fly into Faro : l'aéroport le plus proche de Portimão.
   - 18+ with photo ID : vérifié à l'entrée de chaque événement.
   - Dress codes : certaines soirées ont un thème (All White, All Orange, Red Flag).
   - Day and night : soirées de jour l'après-midi, soirées de nuit à partir de 22 h.
5. **« Quick answers. »** (`#faq`) : 4 à 5 questions, réponses tirées des pages existantes (pas de promesse de vente), lien « All Portimão answers » vers `/afronation-portimao-faq`. Remboursements : lien vers `/refunds`.
6. **« Plan your week. »** : liens vers les guides existants (after parties, best after party, pool parties, boat parties).
7. **« More with Makena. »** : autres événements (Paris, D.C., Berlin), liens vers leurs lignes de l'accueil (`/#ev-paris`…). Pas de voyages de groupe ici.

**Barre du bas** : « Portimão · Jun 5–13, 2027 » + bouton « Get notified » vers `/sign-up`. Cachée en haut de page, comme sur l'accueil.

**Plausible** : `fest_notify` avec `{ s: 'portimao' }` au clic sur « Get notified » (haut et barre). Aucune donnée personnelle.

**Référencement** : titre « Makena returns in Portimão · Jun 5–13, 2027 | Makena Events », description, og/twitter avec une image de partage Portimão, JSON-LD `Event` 2027 (mêmes dates et lieu que l'accueil).

## Ce qui disparaît

Fenêtre « All Access Pass », liens Eventbrite, liens `?buy=1`, liens vers les pages manquantes, ancien en-tête et ancien pied, `styles.css` et `script.js` de l'ancienne page.

## Erreurs et cas limites

- Sans JavaScript : tout le contenu est lisible, onglets inutiles masqués, compte à rebours remplacé par la date.
- Date dépassée : le compte à rebours disparaît, les dates restent.
- Données invalides (champ obligatoire manquant, date mal écrite, `id` en double, type inconnu) : l'outil s'arrête avec un message qui nomme le champ et l'événement, et n'écrit rien.
- Photo absente : l'outil s'arrête et nomme le fichier.

## Tests (TDD)

- Outil : données invalides refusées avec message clair ; `--verifier` passe sur la page commitée.
- Page : titre « Makena returns in Portimão » ; 14 événements 2026 dans le bon ordre ; aucun prix (`€`, `$`), aucun lien Eventbrite ni `?buy=1` ; tous les liens internes mènent à un fichier existant.
- « Get notified » vers `/sign-up` et événement Plausible `fest_notify`.
- Onglets : clic sur Jul 2 → seuls les 3 événements du 2 juillet visibles ; All → 14.
- Compte à rebours : valeur juste à une date fixée ; masqué après la date.
- Sans JavaScript : 14 événements visibles.
- Pas de débordement à 320, 375 et 1280 px ; textes ≥ 12 px ; cibles ≥ 44 px ; contrastes AA ; animations coupées avec reduced-motion.
- Les tests existants restent verts.
