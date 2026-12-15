# Maquette accueil (v24)

Maquette HTML autonome, mobile first (390 px), de la page d'accueil. Les images sont intégrées dans `index.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale (v24), à ouvrir dans un navigateur.
- `sources/src.html` : gabarit avec le marqueur `/*ASSETS*/` ; `sources/assets.py` génère `assets.css` (images en variables CSS) à partir de `images/`.
- `qa/` : scripts Playwright de contrôle (captures 390 et 1440 px, débordement, erreurs de page).

v24 : la règle de remboursement (billets remboursés seulement si Makena annule ou reporte, acompte de voyage non remboursable, pas de revente sur Makena) est dite dans le chat FAQ et la politique de remboursement (plus dans le pied de page v3), selon `refunds.html`. Âge minimum : 18 ans.
Les anciennes versions et leurs scripts de modification ont été retirés ; ils restent dans l'historique git.

Reconstruire : `python3 assets.py` puis remplacer `/*ASSETS*/` dans `src.html` par le contenu de `assets.css`.

À confirmer : photos de recap = placeholders ; « 20K+ guests » = chiffre fourni, non vérifié ; Paris 5 événements / 3 jours = estimation.
D.C. : 9 événements sur 5 jours (vérifié sur `afro-plus-dc.html`).
