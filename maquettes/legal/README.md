# Maquette pages légales (v1)

Maquette HTML autonome, mobile first (390 px), d'un seul gabarit pour les trois pages légales : `terms.html`, `privacy.html` et `refunds.html`. Le texte reprend ces pages (décembre 2026), réécrit en anglais simple, sans changer les règles.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale.
- `sources/body.html` : balisage, textes (`D` : les trois documents, chaque partie = titre, phrase clé, détail) et script. `sources/legal.css` : styles propres à la page. `sources/mk.py` assemble `index.html`.
- `qa/qa.js` : script Playwright (390 et 1440 px, débordement, erreurs, sélecteur, barre des parties, liens directs et croisés, simulateur, formulaire, droits, copie de lien, suivi). Les captures vont dans `qa/shots/`.

Reconstruire : d'abord la page voyage (`../voyage/`, voir son README : elle produit `sources/src.html` et `sources/assets.css`), puis ici dans `sources/` : `python3 mk.py`.

## Contenu

1. En-tête : titre du document, une ligne d'explication, sélecteur Terms / Privacy / Refunds (bulle qui glisse), date de mise à jour et temps de lecture.
2. Barre des parties collante. Chaque partie : numéro, titre, phrase clé en couleur, détail, bouton « Copy link to this part ».
3. Aucune règle écrite deux fois : les conditions renvoient vers la politique de remboursement (`#refunds-tickets`, `#refunds-trips`).
4. Confidentialité : tableau des données (quoi, pourquoi, durée), six droits qui ouvrent chacun un e-mail de demande, « 0 cookies to accept ».
5. Remboursements : simulateur de voyage (jours avant le départ → somme récupérée, exemple $1,450 payé) et formulaire « Write my email » (nom, numéro de commande, raison) qui ouvre un e-mail prérempli. Validation à la sortie du champ et à l'envoi, effacée à la saisie.
6. « Questions? » avec e-mail et lien vers la FAQ. Barre du bas « Ask us ».

Liens : `#terms`, `#privacy`, `#refunds`, et `#<document>-<partie>` pour chaque partie (ex. `#refunds-trips`, `#privacy-rights`). Sur le site, chaque document garde sa propre URL.

## Suivi du parcours

Événements poussés dans `window.dataLayer` : `legal_doc`, `legal_section_click`, `legal_crosslink`, `legal_copy_link`, `refund_sim` (jours seulement), `refund_request_email` (numéro de la raison, jamais le nom ni la commande), `privacy_right`, `contact_email`, `header_contact`, `sticky_bar`.

## À vérifier

- Les politiques citent Plausible, sans cookies : les événements doivent aller dans Plausible, pas dans un outil qui pose des cookies.
- La date « December 2026 » et les textes doivent rester alignés sur les vraies pages.
