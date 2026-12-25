# E-mails
En cours : rappel « Get notified » (`ouverture_rappel`) codé dans `DEV/vente-billets` et `migrate-new-site` (`8e707b7`), à fusionner dans main sur accord. Mise en page commune en ligne dans `main` depuis le 2026-12-25.

- 2026-12-26 : réglage sans effet « Libellé du code » (Find my tickets) retiré ; une valeur déjà enregistrée est ignorée.
- 2026-12-25 : une seule mise en page pour tous les e-mails, `netlify/functions/lib/gabarit-mail.js` (bandeau noir et logo `images/logo-mail.png`, fond crème, cartes noires, un bouton orange). Un nouvel e-mail passe par ce gabarit. Les textes restent dans Admin → Réglages → E-mails (`lib/emails-site.js` pour les valeurs par défaut) ; l'aperçu admin suit la même mise en page. Test : `emails-gabarit`.
