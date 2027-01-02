// Avis sur le site (AU6). GET ?ids=a,b → avis publiés de ces soirées + moyenne (jamais d'e-mail).
// POST { c: jeton du lien de l'e-mail, note 1-5, texte, prenom } → enregistré (publié seul à partir du seuil).
const avis = require('./lib/avis');
const mails = require('./lib/emails-site');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const push = require('./lib/push');
const dire = require('./lib/push-messages');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');

const json = (statusCode, body, cache = 'no-store') => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache }, body: JSON.stringify(body) });
const ID = /^[a-z0-9_-]{1,80}$/i;

exports.handler = async function(event) {
    try {
        if (event.httpMethod === 'GET') {
            const ids = String((event.queryStringParameters || {}).ids || '').split(',').map(s => s.trim()).filter(s => ID.test(s)).slice(0, 60);
            if (!ids.length) return json(400, { error: 'ids required' });
            return json(200, await avis.publics(ids), 'public, max-age=300');
        }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
        if (tropDEnvois(event, 'avis', 10)) return REPONSE_429;
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
        const qui = avis.lireJeton(b.c);
        if (!qui) return json(400, { error: 'This review link is not valid.' });
        await mails.chargerEmails().catch(() => false);
        const seuil = Math.min(5, Math.max(1, Math.round(Number(mails.emails().soiree_lendemain?.seuil_avis)) || avis.SEUIL));
        const motsInterdits = avis.motsDe(mails.emails().soiree_lendemain?.mots_interdits);
        const statut = await avis.enregistrer({ ...qui, note: b.note, texte: b.texte, prenom: b.prenom }, { seuil, motsInterdits });
        const note = Math.round(Number(b.note));
        const noms = await nomsSoirees().catch(() => null); /* charge aussi les soirées créées dans l'Admin */
        /* avis corrigé avec la même note : déjà dit ; avis masqué par l'équipe : rien à dire */
        if (statut !== 'masque') await push.prevenir('avis', dire.avis(nomAffiche(noms, qui.billet, getTicketDefinition(qui.billet)?.name || 'Makena'), note, statut === 'attente'), { id: push.empreinte(`${qui.billet}${qui.email}${note}${statut}`), max: push.MAX_COURT_MS });
        return json(200, { ok: true, publie: statut === 'publie' });
    } catch (e) {
        if (e && e.code === 400) return json(400, { error: 'Pick 1 to 5 stars.' });
        if (e && e.code === 409) return json(409, { error: 'You already reviewed this night. Reviews can be changed for 7 days.' });
        console.error('avis:', e && e.message);
        return json(503, { error: 'Try again in a moment.' });
    }
};
