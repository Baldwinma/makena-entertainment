# E-mails
En cours : branche `DEV/vente-billets`, nouvelle mise en page prête ; reste : la mettre dans la branche principale (e-mails seulement).

- 2026-12-25 : une seule mise en page pour tous les e-mails, `netlify/functions/lib/gabarit-mail.js` (bandeau noir et logo `images/logo-mail.png`, fond crème, cartes noires, un bouton orange). Un nouvel e-mail passe par ce gabarit. Les textes restent dans Admin → Réglages → E-mails (`lib/emails-site.js` pour les valeurs par défaut) ; l'aperçu admin suit la même mise en page. Test : `emails-gabarit`.
