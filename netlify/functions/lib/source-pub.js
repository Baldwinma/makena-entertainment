// Source des pubs (UTM) : le site garde utm_source / utm_medium / utm_campaign du dernier clic,
// le paiement les pose en métadonnées Stripe, le webhook les range dans app_settings
// (« site:source:<session> », pas de table) et l'admin Ventes les lit pour classer les ventes par source.
const PREFIXE = 'site:source:';
const MAX = 60;

const propre = v => String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '').slice(0, MAX);

function nettoyer(o) {
    if (!o || typeof o !== 'object') return null;
    const s = { source: propre(o.source), medium: propre(o.medium), campagne: propre(o.campagne) };
    return s.source ? s : null;
}

function versMeta(o) {
    const s = nettoyer(o);
    return s ? { src: s.source, src_medium: s.medium, src_campagne: s.campagne } : {};
}

function deMeta(m) {
    return m ? nettoyer({ source: m.src, medium: m.src_medium, campagne: m.src_campagne }) : null;
}

async function noter(supabase, session) {
    const s = deMeta(session && session.metadata);
    if (!s || !session.id) return;
    const { error } = await supabase.from('app_settings').upsert({ key: PREFIXE + session.id, value: JSON.stringify(s) }, { onConflict: 'key' });
    if (error) console.error('source-pub : enregistrement impossible', error.message);
}

function parSession(lignes) {
    const m = new Map();
    for (const l of lignes || []) {
        let v; try { v = JSON.parse(l.value); } catch { continue; }
        const s = nettoyer(v);
        if (s && l.key.startsWith(PREFIXE)) m.set(l.key.slice(PREFIXE.length), s);
    }
    return m;
}

module.exports = { PREFIXE, nettoyer, versMeta, deMeta, noter, parSession };
