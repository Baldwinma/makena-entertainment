// Devise du paiement. Les billets en euros sont encaissés en euros, sauf pour un acheteur aux États-Unis : il paie en
// dollars, seule devise où Stripe lui propose Klarna et Cash App. Réglage par destination (app_settings
// « site:paiement-devises », écran Billetterie) : coupé, tout le monde paie en euros ; marge : ajoutée au taux du jour.
const { fetchRates, FALLBACK } = require('./currency');
const { destinationDe } = require('./fin-releases');

const CLE = 'site:paiement-devises';
const MARGE_MAX = 5;

/* Fuseaux des États-Unis : « America/ » seul prendrait aussi le Canada, le Mexique, le Brésil… */
const FUSEAUX_US = new Set(['New_York', 'Detroit', 'Chicago', 'Menominee', 'Denver', 'Boise', 'Phoenix', 'Los_Angeles', 'Anchorage', 'Juneau', 'Sitka', 'Metlakatla', 'Yakutat', 'Nome', 'Adak',
    'Louisville', 'Indianapolis', 'Fort_Wayne'].map(v => 'America/' + v).concat('Pacific/Honolulu'));
const FUSEAU_US_REGION = /^America\/(Indiana|Kentucky|North_Dakota)\/[A-Za-z_]+$/;

/** Pays de la connexion, donné par Netlify (code à deux lettres), ou ''. */
function paysDe(headers) {
    const h = headers || {};
    const direct = String(h['x-country'] || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(direct)) return direct;
    try {
        const code = JSON.parse(Buffer.from(String(h['x-nf-geo'] || ''), 'base64').toString('utf8')).country.code;
        return /^[A-Z]{2}$/.test(code) ? code : '';
    } catch { return ''; }
}

/** Acheteur aux États-Unis ? Le fuseau du navigateur ne sert que si le pays est inconnu. */
function estAmericain(headers, fuseau) {
    const pays = paysDe(headers);
    if (pays) return pays === 'US';
    return typeof fuseau === 'string' && (FUSEAUX_US.has(fuseau) || FUSEAU_US_REGION.test(fuseau));
}

async function lireRegles(supabase) {
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', CLE).maybeSingle();
    if (error) throw new Error('app_settings: ' + error.message);
    const v = data && data.value ? JSON.parse(data.value) : null;
    return v && Array.isArray(v.regles) ? v.regles.filter(r => r && typeof r === 'object') : [];
}

/**
 * Passage en dollars d'une commande : null (elle reste en euros) ou une fonction centimes d'euro → cents.
 * articles : [{ ticketId, devise }]. Réglage illisible : euros, le prix affiché sur le site.
 */
async function versDollars({ supabase, headers, fuseau, articles }) {
    if (!estAmericain(headers, fuseau)) return null;
    if (!articles.length || !articles.every(a => String(a.devise || '').toLowerCase() === 'eur')) return null;
    try {
        const regles = await lireRegles(supabase);
        const choisies = articles.map(({ ticketId }) => {
            const dest = destinationDe(ticketId);
            return regles.find(r => (dest ? r.destination === dest : Array.isArray(r.billets) && r.billets.includes(ticketId)));
        });
        if (choisies.some(r => r && r.actif === false)) return null;
        /* plusieurs destinations dans le panier : la plus haute marge, jamais un total à deux taux */
        const marge = Math.max(0, ...choisies.map(r => Math.min(MARGE_MAX, Number(r && r.marge) || 0)));
        const taux = (await fetchRates()).EUR || FALLBACK.EUR;
        return centimes => Math.round(centimes / taux * (1 + marge / 100));
    } catch (error) {
        console.error('paiement-devise: EUR kept:', error.message);
        return null;
    }
}

module.exports = { CLE, MARGE_MAX, paysDe, estAmericain, versDollars };
