const { delai } = require('./delais');
// Envoi groupé par l'API batch de Resend : 100 e-mails par appel, une courte pause entre les appels
// pour rester sous la limite de débit. Un appel refusé compte ses adresses en échec ; les autres partent.
const crypto = require('crypto');
const TAILLE = 100;
const pause = ms => new Promise(r => setTimeout(r, ms));

/** messages : [{ from, to, subject, html, headers? }] (headers facultatif, transmis tel quel à Resend) → [{ email, ok, error }] dans le même ordre.
 *  idempotence : identifiant de l'envoi (un clic) ; le même clic rejoué après une coupure ne part pas deux fois,
 *  un nouveau clic repart. Faux pour un essai. Vrai sans identifiant : un identifiant neuf (aucun rejeu possible). */
async function envoyerParLots(messages, { idempotence = true } = {}) {
  const envoi = typeof idempotence === 'string' ? idempotence : (idempotence ? crypto.randomUUID() : null);
  const attente = Number(process.env.PAUSE_LOTS_MS ?? 600);
  const resultats = [];
  for (let i = 0; i < messages.length; i += TAILLE) {
    const lot = messages.slice(i, i + TAILLE);
    if (i > 0 && attente > 0) await pause(attente);
    let erreur = null; let parIndex = new Map();
    try {
      const res = await fetch('https://api.resend.com/emails/batch', {
        signal: delai(),
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json',
          /* une adresse invalide ne refuse que son e-mail, pas tout le lot */
          'x-batch-validation': 'permissive',
          /* même lot du même envoi rejoué après une coupure (24 h) : Resend ne l'envoie pas deux fois */
          ...(envoi ? { 'Idempotency-Key': 'lot-' + crypto.createHash('sha256').update(envoi + JSON.stringify(lot)).digest('hex').slice(0, 40) } : {}),
        },
        body: JSON.stringify(lot),
      });
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) erreur = corps.message || `HTTP ${res.status}`;
      else if (Array.isArray(corps.errors)) parIndex = new Map(corps.errors.map(x => [x.index, x.message || 'Refused']));
    } catch (e) { erreur = e.message; }
    if (erreur) console.error('envoi groupé : lot refusé :', erreur);
    if (parIndex.size) console.error('envoi groupé : adresses refusées :', [...parIndex].map(([i, m]) => `${lot[i]?.to}: ${m}`).join(' | '));
    resultats.push(...lot.map((m, i) => { const e = erreur || parIndex.get(i) || null; return { email: m.to, ok: !e, error: e }; }));
  }
  return resultats;
}

/** Adresse d'essai : une seule adresse simple, sans espace ni virgule (pas de liste de destinataires). */
const adresseValide = a => typeof a === 'string' && a.length <= 200 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(a);

/** Identifiant d'envoi venu de l'admin (un par clic), sinon null. */
const idEnvoi = v => (typeof v === 'string' && /^[\w-]{8,64}$/.test(v) ? v : null);

module.exports = { idEnvoi, envoyerParLots, adresseValide, TAILLE };
