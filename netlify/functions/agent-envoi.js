// POST /.netlify/functions/agent-envoi : e-mail proposé par un agent IA de Makena Business, validé par un humain.
// Envoyé uniquement aux adresses de AGENT_TEST_EMAILS (décision du propriétaire) ; en-tête x-agent-token = SITE_AGENT_WRITE_TOKEN.
// Voir lib/agent-envoi.js. Anti-doublon : ligne app_settings « site:envoi:<proposition> ».
const { traiterEnvoi } = require('./lib/agent-envoi');
const { envoyerResend } = require('./lib/echeances');
const { getSupabase } = require('./lib/supabase');
const { lire: lireVentes } = require('./agent-lecture');
const { ensembleDesinscrits } = require('./lib/desinscription');

const cle = id => `site:envoi:${id}`;

async function lire() {
    const [d, desinscrits] = await Promise.all([lireVentes(), ensembleDesinscrits()]); // lève si illisible : traiterEnvoi répond 500 « read »
    return { ...d, slugs: d.definitions.map(x => x.id), desinscrits };
}

const etat = {
    async lire(id) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('base non configurée');
        const { data, error } = await supabase.from('app_settings').select('value').eq('key', cle(id)).maybeSingle();
        if (error) throw error;
        try { return data ? JSON.parse(data.value) : null; } catch { return null; }
    },
    async ecrire(id, valeur) {
        const { error } = await getSupabase().from('app_settings').upsert({ key: cle(id), value: JSON.stringify(valeur) }, { onConflict: 'key' });
        if (error) throw error;
    },
};

exports.handler = event => traiterEnvoi(event, { lire, envoyer: envoyerResend, etat });
