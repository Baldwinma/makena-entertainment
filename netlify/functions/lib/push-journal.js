// Journal des notifications de l'Admin (la cloche) : tout événement y entre, même si aucun téléphone n'est abonné.
// Une ligne app_settings par notification (« site:push:journal:<id> »), gardée 30 jours. Aucune donnée de client.
// Lu, corbeille et effacé pour de bon : propres à chaque compte (« site:push:lu:<compte> »), un propriétaire n'efface rien chez un autre.
const crypto = require('crypto');

const JOURNAL = 'site:push:journal:', LU = 'site:push:lu:', MAX = 500;
const ID = /^[0-9a-f]{24}$/;
const ACTIONS = ['lire', 'nonlu', 'effacer', 'remettre', 'supprimer'];
const empreinte = s => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 24);
const objet = v => { try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : null; } catch { return null; } };
const table = supabase => supabase.from('app_settings');
const verif = ({ data, error }) => { if (error) throw new Error('app_settings: ' + error.message); return data; };
const cleCompte = nom => LU + empreinte(String(nom).trim().toLowerCase());
/* `le` en premier : la base trie et efface par date sur la valeur elle-même */
const debut = iso => `{"le":"${iso}`;

/** Ajoute la notification. `unique` : le même événement n'entre qu'une fois. Rend son id, ou null si elle y est déjà. */
async function noter(supabase, type, m, unique, maintenant = new Date()) {
    const id = empreinte(unique ? `${type}:${unique}` : crypto.randomUUID());
    const value = JSON.stringify({ le: maintenant.toISOString(), type, url: m.url, fr: m.fr, en: m.en });
    const creee = verif(await table(supabase).upsert({ key: JOURNAL + id, value }, { onConflict: 'key', ignoreDuplicates: true }).select('key')) || [];
    return creee.length ? id : null;
}

const etatLu = l => { const e = objet(l && l.value) || {}; return Object.fromEntries(['lus', 'corbeille', 'partis'].map(k => [k, new Set(Array.isArray(e[k]) ? e[k] : [])])); };
async function charger(supabase, nom) {
    const [lignes, etat] = await Promise.all([
        table(supabase).select('key, value').like('key', JOURNAL + '%').order('value', { ascending: false }).limit(MAX).then(verif),
        table(supabase).select('value').eq('key', cleCompte(nom)).maybeSingle().then(verif)
    ]);
    const toutes = (lignes || []).map(l => ({ id: String(l.key).slice(JOURNAL.length), ...objet(l.value) })).filter(x => x.le && x.fr).sort((a, b) => b.le.localeCompare(a.le));
    return { toutes, e: etatLu(etat) };
}
function vue({ toutes, e }, langue) {
    const liste = toutes.filter(x => !e.partis.has(x.id)).map(x => {
        const m = (langue === 'en' && x.en) || x.fr;
        return { id: x.id, type: x.type, le: x.le, titre: m.titre, texte: m.texte || '', url: x.url || '/admin/', lu: e.lus.has(x.id), corbeille: e.corbeille.has(x.id) };
    });
    return { liste, nonLus: liste.filter(x => !x.lu && !x.corbeille).length };
}
/** Le nombre seul, relevé chaque minute : les textes ne sont pas lus. */
async function compter(supabase, nom) {
    const [lignes, etat] = await Promise.all([
        table(supabase).select('key').like('key', JOURNAL + '%').order('value', { ascending: false }).limit(MAX).then(verif),
        table(supabase).select('value').eq('key', cleCompte(nom)).maybeSingle().then(verif)
    ]);
    const e = etatLu(etat);
    return (lignes || []).map(l => String(l.key).slice(JOURNAL.length)).filter(id => !e.lus.has(id) && !e.corbeille.has(id) && !e.partis.has(id)).length;
}
const lister = async (supabase, nom, langue) => vue(await charger(supabase, nom), langue);

/** lire, nonlu, effacer (corbeille), remettre, supprimer (pour de bon, seulement depuis la corbeille). Rend la liste à jour. */
async function agir(supabase, nom, action, ids, langue) {
    const c = await charger(supabase, nom), { e } = c, connus = new Set(c.toutes.map(x => x.id));
    for (const id of ids.filter(x => connus.has(x))) {
        if (action === 'lire') e.lus.add(id);
        if (action === 'nonlu') e.lus.delete(id);
        if (action === 'effacer') e.corbeille.add(id);
        if (action === 'remettre') e.corbeille.delete(id);
        if (action === 'supprimer' && e.corbeille.has(id)) { e.partis.add(id); e.corbeille.delete(id); e.lus.delete(id); }
    }
    /* les notifications sorties du journal n'encombrent pas la ligne du compte */
    const value = JSON.stringify(Object.fromEntries(Object.entries(e).map(([k, s]) => [k, [...s].filter(x => connus.has(x))])));
    verif(await table(supabase).upsert({ key: cleCompte(nom), value }, { onConflict: 'key' }));
    return vue(c, langue);
}
const menage = async (supabase, limite) => { verif(await table(supabase).delete().like('key', JOURNAL + '%').lt('value', debut(limite))); };

module.exports = { ACTIONS, ID, MAX, JOURNAL, noter, compter, lister, agir, menage };
