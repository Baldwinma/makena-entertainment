// Jour fixe des tests : la suite donne le même résultat en février, en juin ou l'an prochain (sinon les pages
// « en vente » deviennent « passées » avec le vrai calendrier et les tests tombent sans qu'aucun code ait changé).
// Seule la date change : l'heure avance normalement. Navigateur compris (ajusterContexte, appelé par aide.mjs).
// Pour voir le site un autre jour : FAUX_JOUR=2027-07-01 node --test tests/x.test.mjs
const JOUR = process.env.FAUX_JOUR || '2027-01-02';
const Vrai = Date;
const DECALAGE = Vrai.parse(JOUR + 'T12:00:00Z') - Vrai.now();

/* même corps dans Node et dans le navigateur (addInitScript l'y envoie en texte) */
function decaler(ecart) {
  if (globalThis.__horlogeFixe) return;
  globalThis.__horlogeFixe = true;
  const V = globalThis.Date;
  globalThis.Date = class Date extends V {
    constructor(...a) { if (a.length) super(...a); else super(V.now() + ecart); }
    static now() { return V.now() + ecart; }
  };
}

decaler(DECALAGE);
export const ajusterContexte = c => c.addInitScript(decaler, DECALAGE);
