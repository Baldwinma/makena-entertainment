// Essais de connexion comptés dans la base : le blocage tient même quand Netlify change d'instance.
// Une ligne app_settings par essai (« site:connexion:<empreinte>:<unique> »), écrite avant de vérifier le mot de passe :
// des essais envoyés en même temps sont tous comptés. Adresse et nom gardés seulement en empreinte ; lignes effacées après la fenêtre.
const crypto = require('crypto');
const { getSupabase } = require('./supabase');

const PREFIXE = 'site:connexion:';
const empreinte = cle => crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET || '').update('connexion:' + cle).digest('hex').slice(0, 32);
const verifie = ({ data, error }) => { if (error) throw new Error(error.message); return data || []; };

function creerLimiteConnexion({ max, fenetreMs }) {
    return {
        /** Note l'essai ; sa clé (ou true) s'il est permis, sinon false. Base en panne : permis (la limite en mémoire reste active). */
        async essayer(cle) {
            const supabase = getSupabase();
            if (!supabase) return true;
            const table = () => supabase.from('app_settings');
            const prefixe = PREFIXE + empreinte(cle) + ':';
            const debut = new Date(Date.now() - fenetreMs).toISOString();
            try {
                verifie(await table().delete().like('key', PREFIXE + '%').lt('updated_at', debut));
                const avant = verifie(await table().select('key').like('key', prefixe + '%'));
                if (avant.length >= max) return false;
                const note = prefixe + crypto.randomUUID();
                verifie(await table().insert({ key: note, value: '1', updated_at: new Date().toISOString() }));
                return verifie(await table().select('key').like('key', prefixe + '%')).length <= max && note;
            } catch (e) {
                console.error('limite de connexion : base indisponible, limite en mémoire seule', e.message);
                return true;
            }
        },
        /** Essai non jugé (panne) : il ne compte pas. */
        async annuler(note) {
            const supabase = typeof note === 'string' && getSupabase();
            if (!supabase) return;
            try { verifie(await supabase.from('app_settings').delete().eq('key', note)); } catch (e) { console.error('limite de connexion : essai non annulé', e.message); }
        },
        /** Connexion réussie : ses essais ne comptent plus. */
        async effacer(cle) {
            const supabase = getSupabase();
            if (!supabase) return;
            try { verifie(await supabase.from('app_settings').delete().like('key', PREFIXE + empreinte(cle) + ':%')); } catch (e) { console.error('limite de connexion : essais non effacés', e.message); }
        }
    };
}

module.exports = { PREFIXE, creerLimiteConnexion };
