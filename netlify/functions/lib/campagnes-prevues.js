// Annonces programmées : une ligne app_settings « site:campagne:prevue:<id> » par envoi à venir, effacée quand il est parti (l'historique le garde).
// Le contenu est celui qui a eu son essai ; prix, dates et destinataires sont lus à l'heure de l'envoi.
const { toutesLignes } = require('./lignes');
const { contenuPropre, envoyerAnnonce, Refus } = require('./campagne');

const PREFIXE = 'site:campagne:prevue:';
const RETARD_MAX = 12 * 36e5; /* au-delà, le site était en panne : on n'envoie pas une annonce périmée */
const MAX = 20;
const PASSAGERS = new Set(['achats_illisibles']);

const lire = l => { try { const v = JSON.parse(l.value); return v && v.quand && v.contenu ? { ...v, id: l.key.slice(PREFIXE.length) } : null; } catch { return null; } };
/** Toutes, la plus proche d'abord. */
async function prevues(supabase) {
    const l = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key'));
    return l.map(lire).filter(Boolean).sort((a, b) => a.quand.localeCompare(b.quand));
}
async function programmer(supabase, { id, ...v }) {
    const { error } = await supabase.from('app_settings').upsert({ key: PREFIXE + id, value: JSON.stringify({ statut: 'prevue', envoyes: 0, refuses: 0, ...v }) }, { onConflict: 'key' });
    if (error) throw new Error('app_settings: ' + error.message);
}
async function retirer(supabase, id) {
    const { error } = await supabase.from('app_settings').delete().eq('key', PREFIXE + id);
    if (error) throw new Error('app_settings: ' + error.message);
}
/** Change la ligne si elle existe encore : une annonce annulée pendant l'envoi ne revient pas. */
async function changer(supabase, { id, ...v }) {
    const { error } = await supabase.from('app_settings').update({ value: JSON.stringify(v) }).eq('key', PREFIXE + id);
    if (error) throw new Error('app_settings: ' + error.message);
}

/** Envoie celles dont l'heure est venue ; un long envoi reprend au passage suivant. → { envoyes, ratees: [sujet] } */
async function envoyerPrevues(supabase, d) {
    const r = { envoyes: 0, ratees: [] }, t = d.maintenant.getTime();
    const dues = (await prevues(supabase)).filter(p => p.statut !== 'ratee' && Date.parse(p.quand) <= t);
    if (!dues.length) return r;
    await d.charger();
    for (const p of dues) {
        const rater = async raison => { r.ratees.push(String(p.sujet || p.contenu.sujet)); await changer(supabase, { ...p, statut: 'ratee', raison }); };
        if (t - Date.parse(p.quand) > RETARD_MAX) { await rater(p.raison || 'trop_tard'); continue; }
        try {
            const x = await envoyerAnnonce(supabase, contenuPropre(p.contenu), { cible: p.cible, id: p.id, par: p.par, marque: p.marque }, d);
            r.envoyes += x.envoyes;
            if (!x.reste && !x.code) await retirer(supabase, p.id);
            else await changer(supabase, { ...p, statut: 'en_cours', envoyes: p.envoyes + x.envoyes, refuses: p.refuses + x.refuses, raison: x.code });
        } catch (e) {
            if (e instanceof Refus && !PASSAGERS.has(e.code)) { await rater(e.code); continue; }
            console.error('annonce programmée :', e.message); /* panne passagère : le prochain passage réessaie */
            await changer(supabase, { ...p, raison: e.code || 'panne' }).catch(x => { console.error('annonce programmée : non notée', x.message); });
        }
    }
    return r;
}

module.exports = { PREFIXE, MAX, prevues, programmer, retirer, envoyerPrevues };
