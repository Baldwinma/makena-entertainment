# Aucun déploiement de prévisualisation

**Règle valable pour tous les dépôts (LYNTHRA, LYRIUS, Makena).**

- Les *deploy previews* et les *branch deploys* Netlify sont désactivés : `netlify.toml` les saute avec `ignore = "exit 0"` dans `[context.deploy-preview]` et `[context.branch-deploy]`. Seule la production est construite.
- Chaque build consomme des crédits Netlify (production : 15 crédits). Ne jamais compter sur une URL de prévisualisation.
- Vérifier en local (tests, build, rendu navigateur), puis fusionner : c'est la fusion dans `main` qui déploie.
- Ne jamais supprimer ces deux sections ni réactiver les prévisualisations sans demande explicite de l'utilisateur.
- Dans l'interface Netlify, garder aussi Project configuration → Build & deploy → Continuous deployment → Deploy Previews / Branch deploys sur « aucun ».
