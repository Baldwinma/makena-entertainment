// Ventes du site pour Makena Business (fonction agent-ventes), en lecture seule.
// Montant compté = montant réellement payé à Stripe (amount_total, codes promo déduits), réparti entre les soirées
// de la commande au prorata des prix des releases. Billets remboursés (refunded, cancelled) suivis à part.
// Achats de test : e-mails listés dans la variable Netlify SALES_TEST_EMAILS ; la commande est marquée test: true.
// Aucune donnée personnelle ne sort : ni nom, ni e-mail, ni identifiant Stripe ; l'identifiant est un condensé opaque.
const crypto = require('crypto');

const JETON_MIN = 24;
const ENTETES = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const ANNULE = new Set(['refunded', 'cancelled']);

const json = (statusCode, body) => ({ statusCode, headers: ENTETES, body: JSON.stringify(body) });
const centimes = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);
const normEmail = v => String(v || '').trim().toLowerCase();

/** « a@b.c, d@e.f ; … » → Set d'adresses en minuscules. */
function emailsDeTest(texte) {
    return new Set(String(texte || '').split(/[\s,;]+/).map(normEmail).filter(e => e.includes('@')));
}

/** Identifiant opaque et stable d'une commande (aucun identifiant interne ni Stripe ne sort). */
const idOpaque = id => 'site:' + crypto.createHash('sha256').update('makena-order:' + String(id)).digest('hex').slice(0, 32);

/** Répartit `total` centimes selon les poids, au plus fort reste : la somme vaut exactement `total`. */
function repartir(total, poids) {
    const somme = poids.reduce((s, p) => s + p, 0);
    const p = somme > 0 ? poids : poids.map(() => 1);
    const s = somme > 0 ? somme : p.length;
    const bruts = p.map(x => (total * x) / s);
    const parts = bruts.map(Math.floor);
    let reste = total - parts.reduce((a, b) => a + b, 0);
    bruts.map((b, i) => [b - Math.floor(b), i]).sort((a, z) => z[0] - a[0] || a[1] - z[1])
        .forEach(([, i]) => { if (reste > 0) { parts[i] += 1; reste -= 1; } });
    return parts;
}

function ventesPourMakena({ commandes = [], billets = [], emailsTest = new Set() } = {}) {
    const parCommande = new Map();
    for (const b of billets) {
        if (!parCommande.has(b.order_id)) parCommande.set(b.order_id, []);
        parCommande.get(b.order_id).push(b);
    }
    const orders = commandes.filter(c => c && c.payment_status === 'paid').map(c => {
        const montant = centimes(c.amount_total);
        const sesBillets = parCommande.get(c.id) || [];
        let lines;
        if (!sesBillets.length) {
            lines = [{ ticket_id: null, name: String(c.event_name || ''), tickets: centimes(c.quantity), refunded: 0, amount: montant, refunded_amount: 0 }];
        } else {
            const parts = repartir(montant, sesBillets.map(b => centimes(b.ticket_tier_amount)));
            const parSoiree = new Map();
            sesBillets.forEach((b, i) => {
                const cle = b.ticket_id || null;
                const l = parSoiree.get(cle) || { ticket_id: cle, name: String(b.event_name || ''), tickets: 0, refunded: 0, amount: 0, refunded_amount: 0 };
                l.tickets += 1; l.amount += parts[i];
                if (ANNULE.has(b.status)) { l.refunded += 1; l.refunded_amount += parts[i]; }
                parSoiree.set(cle, l);
            });
            lines = [...parSoiree.values()];
        }
        const total = lines.reduce((s, l) => s + l.tickets, 0);
        const rembourses = lines.reduce((s, l) => s + l.refunded, 0);
        return {
            id: idOpaque(c.id),
            ordered_at: c.purchased_at || null,
            currency: String(c.currency || '').toLowerCase() || null,
            amount: montant,
            status: rembourses && rembourses >= total ? 'refunded' : rembourses ? 'partially_refunded' : 'paid',
            test: emailsTest.has(normEmail(c.customer_email)),
            lines,
        };
    });
    return { orders };
}

function jetonValide(recu, attendu) {
    if (typeof attendu !== 'string' || attendu.length < JETON_MIN || typeof recu !== 'string') return false;
    const a = crypto.createHash('sha256').update(recu).digest();
    const b = crypto.createHash('sha256').update(attendu).digest();
    return crypto.timingSafeEqual(a, b);
}

/** event : requête Netlify ; lire() → { commandes, billets } ; env : variables (process.env par défaut). */
async function traiter(event, { lire, env = process.env } = {}) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'method_not_allowed' });
    const h = event.headers || {};
    if (!jetonValide(h['x-agent-token'] || h['X-Agent-Token'], env.SITE_AGENT_TOKEN)) return json(401, { error: 'unauthorized' });
    try {
        const { commandes, billets } = await lire();
        const r = ventesPourMakena({ commandes, billets, emailsTest: emailsDeTest(env.SALES_TEST_EMAILS) });
        return json(200, { generated_at: new Date().toISOString(), ...r });
    } catch (err) {
        console.error('agent-ventes : lecture impossible :', err && err.message);
        return json(500, { error: 'read_failed' });
    }
}

module.exports = { ventesPourMakena, emailsDeTest, repartir, traiter, idOpaque };
