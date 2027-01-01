// Mémoire courte de l'admin : un écran déjà vu (ou préparé) s'affiche tout de suite avec ses dernières données, relues aussitôt
// derrière ; si le serveur a du nouveau, `surNouveau` est appelé. Jamais écrite sur l'appareil : tout s'efface à la fermeture.
const FRAIS = 10_000, GARDE = 5 * 60_000;
/* seules ces lectures passent par la mémoire ; la vérification d'un billet, les aperçus d'envoi et l'historique restent toujours en direct */
const PERMIS = /^(admin-site\?action=(liste|page|billets|reglage|comptes|passages|liens-stats|liens-auto)(&(?!n=)[^&]*)*|admin-(ambassadors|avis|groupes|listes|event-content|events|settings|sales-summary|ticket-config|trip-bookings|afriskii-orders))$/;
/* contenu d'une page : sa version part avec l'enregistrement, seule une lecture préparée à l'instant peut servir (sinon faux conflits) */
const JUSTE = /[?]action=page&/;
export const enMemoire = cle => PERMIS.test(cle);

/** Ce que chaque écran lit en s'ouvrant : demandé dès que le doigt se pose sur son onglet. */
export const LECTURES = {
  pages: ['admin-site?action=liste'],
  billets: ['admin-site?action=billets', 'admin-site?action=reglage&nom=paiement_fois', 'admin-ticket-config', 'admin-settings', 'admin-event-content'],
  ventes: ['admin-event-content', 'admin-sales-summary', 'admin-site?action=passages&du=&au='],
  scan: ['admin-events'],
  ambassadeurs: ['admin-ambassadors', 'admin-site?action=reglage&nom=ambassadeurs'],
  codes: ['admin-site?action=reglage&nom=codes_promo', 'admin-ticket-config', 'admin-site?action=billets'],
  avis: ['admin-avis', 'admin-site?action=reglage&nom=emails'],
  comptes: ['admin-site?action=comptes'],
};

const DOCS = { regles: ['ambassadeurs', 'invitations', 'emails'], emails: ['emails'], sejours: ['sejours'], textes: ['textes'], meta: ['meta'] };
/** Lectures de l'écran d'une adresse (#/ventes, #/page/portimao, #/reglages/textes), demandées sans attendre son module. */
export function lecturesDe(ecran, hash = '') {
  const page = hash.match(/^#\/page\/([^/]+)/);
  if (page) return ['admin-site?action=page&id=' + page[1]];
  if (ecran === 'reglages') return (DOCS[hash.split('/')[2] || 'regles'] || []).map(d => 'admin-site?action=reglage&nom=' + d);
  return LECTURES[ecran] || [];
}

/** lire(cle) va au serveur et rend un objet. surNouveau(cle) : la réponse gardée a été montrée, et elle a changé depuis ; surEchec(cle) : montrée, mais impossible à relire. */
export function creerMemoire({ lire, surNouveau = () => {}, surEchec = () => {}, maintenant = Date.now }) {
  let gardees = new Map(), enCours = new Map(), epoque = 0;
  const demander = cle => {
    const deja = enCours.get(cle); if (deja) return deja;
    const e = epoque;
    const p = lire(cle).then(d => { const texte = JSON.stringify(d); if (e === epoque) gardees.set(cle, { texte, le: maintenant() }); return texte; }).finally(() => { if (enCours.get(cle) === p) enCours.delete(cle); });
    enCours.set(cle, p);
    return p;
  };
  /** Un écran ouvert : sa première lecture peut venir de la mémoire, les suivantes (Actualiser, relecture après envoi) vont au serveur. */
  function ouvrir() {
    const lues = new Set();
    return async cle => {
      const g = gardees.get(cle), premiere = !lues.has(cle); lues.add(cle);
      if (!premiere) { enCours.delete(cle); return JSON.parse(await demander(cle)); }
      const age = g ? maintenant() - g.le : Infinity;
      if (age > (JUSTE.test(cle) ? FRAIS : GARDE)) return JSON.parse(await demander(cle));
      if (age > FRAIS) { const e = epoque; demander(cle).then(texte => { if (e === epoque && texte !== g.texte) surNouveau(cle); }, () => { if (e === epoque) surEchec(cle); }); }
      return JSON.parse(g.texte);
    };
  }
  return {
    ouvrir,
    /** Lecture d'avance, sans rien afficher. */
    preparer(cle) { const g = gardees.get(cle); if (!g || maintenant() - g.le > FRAIS) demander(cle).catch(() => { /* relu à l'ouverture */ }); },
    /** Bouton Actualiser : tout est oublié, ces lectures repartent au serveur ; échoue si l'une échoue. */
    relire(cles) { this.vider(); return Promise.all(cles.map(demander)); },
    /** Après chaque envoi : plus rien de l'ancien état ne peut être montré, même une lecture déjà partie. */
    vider() { epoque++; gardees = new Map(); enCours = new Map(); },
  };
}
