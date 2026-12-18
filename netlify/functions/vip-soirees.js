// Fonction planifiée (netlify.toml, chaque heure) : une soirée ajoutée au pass VIP est ouverte à tous les VIP déjà vendus.
const { getSupabase } = require('./lib/supabase');
const { completerTousLesVip } = require('./lib/vip-soirees');

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('vip-soirees: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await completerTousLesVip(supabase);
        console.log('vip-soirees:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (e) {
        console.error('vip-soirees: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};
