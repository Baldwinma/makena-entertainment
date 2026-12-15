# Maquette page ambassadeur (v1)

Maquette HTML autonome, mobile first (390 px), qui remplace `ambassador.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale.
- `sources/body.html` : balisage, données d'exemple, calculateur, formulaire et FAQ. `sources/mk.py` assemble `index.html`.
- `qa/qa.js` : script Playwright (390 et 1440 px, débordement, erreurs, calculateur, formulaire en 2 étapes, déjà postulé, envoi, échappement du prénom, événements de suivi). Les captures vont dans `qa/shots/`.

Reconstruire : d'abord la page voyage (`../voyage/`, voir son README : elle produit `sources/src.html` et `sources/assets.css`), puis ici dans `sources/` : `python3 mk.py`.

## Contenu

1. Haut de page : « Bring your people. Get paid. », bouton « Apply in 2 minutes », carte d'exemple de l'espace ambassadeur (code, billets vendus, gains, progression vers Elite).
2. Calculateur : sélecteur Scout / Elite (bulle qui glisse) et curseur « amis qui achètent par soirée » → gain par soirée et sur 10 soirées.
3. Les deux niveaux, Scout et Elite (halo orange sur Elite).
4. Fonctionnement en 3 étapes.
5. Formulaire en 2 étapes avec barre de progression :
   - étape 1 : prénom, nom, e-mail, ville (D.C., Portimão ou « Somewhere else » qui ouvre un champ) ;
   - étape 2 : Instagram (optionnel), « Who would you bring to Makena? » (20 caractères minimum, compteur), « How did you hear » (optionnel).
   Les champs envoyés sont ceux de `netlify/functions/ambassador-apply.js` : `firstName`, `lastName`, `email`, `instagram`, `city`, `howHeard`, `why`. Une réponse 409 (déjà postulé) s'affiche sous le formulaire.
6. Après l'envoi : confirmation, 3 étapes suivantes, communauté WhatsApp. Puis FAQ, pied de page, barre du bas « Apply ».

## Suivi du parcours

Événements poussés dans `window.dataLayer` : `header_cta`, `hero_apply`, `sticky_bar`, `calc_use`, `calc_tier`, `apply_start`, `apply_error` (avec l'étape), `apply_step2`, `apply_duplicate`, `apply_submit`, `whatsapp_after_apply`.

## Données simulées

Taux (10 % / 15 %), seuil Elite (50 billets), paiement mensuel, nombre d'ambassadeurs et carte d'exemple sont inventés. À valider : le site actuel ne publie pas les taux ; s'ils restent privés, retirer le calculateur.
