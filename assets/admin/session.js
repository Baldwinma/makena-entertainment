// Session de l'admin sur cet appareil : prolongée quand on s'en sert, et vérifiée auprès du serveur avant toute déconnexion.
const MOI = '/.netlify/functions/admin-site?action=moi';
const HEURE = 3600;

/** Contenu lisible du jeton (le serveur seul le vérifie) ; null s'il est illisible. */
function contenu(jeton) {
  try { return JSON.parse(atob(jeton.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; }
}

/** Deux jetons de la même connexion (l'un prolonge l'autre) ? */
export function memeConnexion(a, b) {
  const x = contenu(a || ''), y = contenu(b || '');
  return !!x?.conn && x.conn === y?.conn && x.username === y.username;
}

/** jeton() : session de cet appareil ; garder(j) : la remplace. */
export function creerSession({ jeton, garder }) {
  let enCours = null;
  async function demander() {
    const envoye = jeton();
    if (!envoye) return 'refusee';
    let r, d;
    try { r = await fetch(MOI, { headers: { Authorization: `Bearer ${envoye}` } }); d = await r.json(); } catch { return r?.status === 401 ? 'refusee' : 'inconnue'; }
    if (envoye !== jeton()) return jeton() ? 'valable' : 'refusee'; /* reconnecté ou déconnecté entre-temps */
    if (r.status === 401) return 'refusee';
    if (!r.ok) return 'inconnue';
    if (d.jeton) garder(d.jeton);
    return 'valable';
  }
  /** État réel de la session : 'valable', 'refusee', ou 'inconnue' (réseau ou base en panne). Une seule demande à la fois. */
  const etat = () => (enCours ||= demander().finally(() => { enCours = null; }));
  /** Prolonge une session qui a servi (au plus une demande par heure, ou par jour pour « Rester connecté »). */
  function prolonger() {
    const p = contenu(jeton() || '');
    if (p?.iat && Date.now() / 1000 - p.iat > (p.rester ? 24 : 1) * HEURE) return etat();
    return null;
  }
  return { etat, prolonger };
}
