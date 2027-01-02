// Prénom ou nom saisi par un visiteur et repris dans un e-mail signé MAKENA, parfois vers l'adresse d'un tiers :
// ni lien (même « site.de » ou en caractères pleine largeur), ni deux-points, ni caractère caché. « J.R. Smith » reste admis.
const { LIEN } = require('./avis');

const SYMBOLES = /[\p{Cc}\p{Cf}@/\\:]/u;
const SENS = /[\u200E\u200F\u202A-\u202C]/g; /* marques de sens posées par les claviers arabes et hébreux */
const ABREGE = /(^|\s)(st|ste|mt|dr|jr|sr|ma|mr|mrs)\./giu; /* St.John */
const DOMAINE = /[\p{L}\p{N}-]{2,}[.\u3002]\p{L}{2,}/u;
const nomSuspect = nom => { const s = String(nom || '').normalize('NFKC').replace(SENS, '').replace(ABREGE, '$1$2. '); return SYMBOLES.test(s) || LIEN.test(s) || DOMAINE.test(s); };

module.exports = { nomSuspect };
