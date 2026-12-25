# E-mails
En cours : en ligne dans `main` depuis le 2026-12-25 (e-mails seulement) ; reste : le champ « Libellé du code » de « Find my tickets » (Admin → Réglages → E-mails) ne sert plus, à retirer.

- 2026-12-25 : une seule mise en page pour tous les e-mails, `netlify/functions/lib/gabarit-mail.js` (bandeau noir et logo `images/logo-mail.png`, fond crème, cartes noires, un bouton orange). Un nouvel e-mail passe par ce gabarit. Les textes restent dans Admin → Réglages → E-mails (`lib/emails-site.js` pour les valeurs par défaut) ; l'aperçu admin suit la même mise en page. Test : `emails-gabarit`.
