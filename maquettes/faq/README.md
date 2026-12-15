# Maquette page FAQ (v2, « concierge »)

Maquette HTML autonome, mobile first (390 px), d'une FAQ unique pour tout le site (remplace `afronation-portimao-faq.html` et les FAQ éparses). Pas d'image.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale.
- `sources/body.html` : balisage, données (`G` : 5 chapitres, chaque réponse = question, réponse courte, détail) et script. `sources/mk.py` assemble `index.html`.
- `qa/qa.js` : script Playwright (390 et 1440 px, débordement, erreurs, raccourcis, recherche, recherche sans résultat, échappement, barre des chapitres, lien direct vers une réponse, événements de suivi). Les captures vont dans `qa/shots/`.

Reconstruire : d'abord la page voyage (`../voyage/`, voir son README : elle produit `sources/src.html` et `sources/assets.css`), puis ici dans `sources/` : `python3 mk.py`.

## Contenu

1. « Ask us anything. » : recherche et 6 questions fréquentes en pastilles (Dress code?, Refunds?, Trip deposit?, Age limit?, Lost my tickets, Discount?). Un tap ou une recherche affiche la réponse dans une carte, avec un lien vers son chapitre.
2. Les questions suivent le parcours d'un invité : 01 Before you buy, 02 Your ticket, 03 The night, 04 Trips, 05 If plans change. La réponse courte est toujours visible sous la question ; un tap ouvre le détail. Barre des chapitres collante avec bulle qui glisse.
3. Chaque réponse a son lien (`#refunds-trip`, `#trips-deposit`…), utilisable dans les e-mails et sur WhatsApp.
4. « Still stuck? » : exemple d'échange avec l'équipe, e-mail, communauté WhatsApp. Barre du bas « Contact us ».

## Suivi du parcours

Événements poussés dans `window.dataLayer` : `faq_answer` (raccourci ou résultat ouvert), `faq_search` et `faq_no_result` (nombre de résultats seulement, jamais le texte tapé), `faq_open`, `chapter_click`, `contact_email`, `contact_email_noresult`, `contact_whatsapp`, `header_contact`, `sticky_bar`.

## Données

Les réponses sur les remboursements suivent `refunds.html` (annulation, report sous 14 jours, barème des voyages, acompte de $250), comme toutes les autres maquettes. Âge minimum : 18 ans partout (confirmé).
