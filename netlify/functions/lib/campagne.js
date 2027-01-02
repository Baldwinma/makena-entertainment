// Annonce aux inscrits : contenu vérifié, e-mails rédigés, destinataires triés, envoi par lots. Sert à l'envoi immédiat
// (admin-campagne) et à l'envoi programmé (campagnes-prevues). Jamais à un désinscrit, jamais deux fois la même annonce à la même personne.
const mails = require('./emails-site');
const { adresseValide, TAILLE } = require('./envoi-lots');
const { cle, lien, entetes } = require('./desinscription');
const { achatsDe, lireListes } = require('./inscrits');
const { lireSuivis, noterEnvoi, normaliser } = require('./suivi');
const { THEMES, ordrePropre, photoMail, themePerso, CHOIX_COULEURS } = require('./affiche-mail');
const { rediger, visuelPage, lienSuivi, empreinte } = require('./annonce-mail');
const { getBaseUrl } = require('./url-site');

const MODELES = ['ouverture', 'release', 'derniere', 'voyage', 'libre'];
const CLE_ESSAIS = 'site:campagne:essais', CLE_HISTORIQUE = 'site:campagnes';
const ESSAIS_MAX = 40, HISTORIQUE_MAX = 50, RECENT_MS = 7 * 86400e3, PHOTOS_MAX = 4, SOIREES_MAX = 20;
const TAILLES = { etiquette: 40, sujet: 200, titre: 160, intro: 1500, bouton: 60, bouton2: 60 };
const LIENS = ['lien', 'lien2'];
const MOTS = new Set(['name', 'city', 'dates', 'contact', 'year']);

class Refus extends Error { constructor(statut, code, plus = {}) { super(code); Object.assign(this, { statut, code, plus }); } }

async function lireLigne(supabase, key, defaut) {
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
    if (error) throw new Error('app_settings: ' + error.message);
    try { return (data && JSON.parse(data.value)) || defaut; } catch { return defaut; }
}
async function ecrireLigne(supabase, key, valeur) {
    const { error } = await supabase.from('app_settings').upsert({ key, value: JSON.stringify(valeur) }, { onConflict: 'key' });
    if (error) throw new Error('app_settings: ' + error.message);
}

/** Une image du site ou de Médias ; un e-mail ne lit pas les vidéos. */
const photoPropre = v => { const p = String(v || '').trim().slice(0, 500); if (p && (/\.(mp4|webm)$/i.test(p) || !photoMail(p))) throw new Refus(400, 'photo'); return p; };
const liste = v => (Array.isArray(v) ? v : []);

/** Contenu reçu → contenu propre (seules ces clés comptent dans l'empreinte), ou Refus. */
function contenuPropre(c) {
    if (!c || typeof c !== 'object' || !MODELES.includes(c.modele)) throw new Refus(400, 'contenu');
    const perso = c.theme === 'perso', r = {
        modele: c.modele, page: String(c.page || '').slice(0, 120), theme: perso || Object.hasOwn(THEMES, String(c.theme)) ? c.theme : 'auto', couleurs: null,
        photo: c.photo === 'aucune' ? 'aucune' : photoPropre(c.photo), photos: [...new Set(liste(c.photos).slice(0, PHOTOS_MAX).map(photoPropre).filter(Boolean))],
        prix: c.prix !== false, soirees: c.soirees !== false, seulement: Array.isArray(c.seulement) ? [...new Set(c.seulement.map(x => String(x).slice(0, 80)))].slice(0, SOIREES_MAX).sort() : null, ordre: ordrePropre(c.ordre),
    };
    if (perso) {
        if (!themePerso(c.couleurs)) throw new Refus(400, 'couleurs');
        r.couleurs = Object.fromEntries(CHOIX_COULEURS.map(k => [k, c.couleurs[k].toUpperCase()]));
    }
    for (const k of LIENS) {
        r[k] = String(c[k] || '').trim().slice(0, 300);
        if (r[k] && !/^(\/(?!\/)|https:\/\/)[^\s<>"']*$/i.test(r[k])) throw new Refus(400, 'lien');
    }
    for (const [k, max] of Object.entries(TAILLES)) r[k] = String(c[k] || '').trim().slice(0, max);
    if (!r.sujet || !r.titre || !r.intro) throw new Refus(400, 'texte_manquant');
    if (r.bouton2 && !r.lien2) throw new Refus(400, 'lien2_manquant');
    const mots = Object.keys(TAILLES).map(k => r[k]).join(' ').match(/\{(\w+)\}/g) || [];
    const inconnu = mots.map(m => m.slice(1, -1)).find(m => !MOTS.has(m) || (!r.page && ['city', 'dates'].includes(m)));
    if (inconnu) throw new Refus(400, MOTS.has(inconnu) ? 'mot_sans_page' : 'mot_inconnu', { mot: `{${inconnu}}` });
    return r;
}

/** Fabrique de messages : (email, prénom) → { subject, html }. La page n'est lue qu'une fois. */
async function redacteur(c, { env, lirePages, dispo }) {
    const base = getBaseUrl(null).replace(/\/$/, ''), campagne = `${c.modele}-${c.page || 'makena'}`;
    const [f = null] = c.page ? await lirePages({ slugs: new Set([c.page]) }) : [];
    if (c.page && !f) throw new Refus(409, 'page_absente');
    const visuel = await visuelPage(f, { ...c, dispo, base, campagne });
    const chemin = c.lien || f?.chemin || '/', doux = 'color:inherit';
    return (email, prenom) => {
        const v = { name: prenom || 'there', city: f?.nom || '', dates: f?.dates || '' }, l = lien(email, env);
        const pied = mails.html(mails.emails().camp_pied, v, doux) + (l ? ` <a href="${mails.echapper(l)}" style="${doux}">Unsubscribe</a>` : '');
        const second = c.bouton2 ? { bouton2: mails.html(c.bouton2, v, doux), lien2: lienSuivi(base, c.lien2, campagne) } : {};
        return rediger(c, v, { visuel: { ...visuel, ordre: c.ordre, ...second }, lien: c.bouton ? lienSuivi(base, chemin, campagne) : '', pied });
    };
}

/** Les destinataires d'une cible : une personne par adresse, et combien sont laissées de côté, pourquoi. */
async function destinataires(supabase, cible, marque, { lireDesinscrits, maintenant }) {
    const listes = await lireListes(supabase), voulue = String(cible?.liste || '');
    if (voulue !== 'toutes' && !listes.some(l => l.liste === voulue)) throw new Refus(400, 'liste');
    const par = new Map();
    for (const l of listes) for (const i of voulue === 'toutes' || l.liste === voulue ? l.inscrits : []) {
        const email = normaliser(i.email), deja = par.get(email);
        if (adresseValide(email)) par.set(email, { email, prenom: deja?.prenom || String(i.prenom || '').trim() });
    }
    const [suivis, desinscrits, achats] = await Promise.all([lireSuivis(supabase), lireDesinscrits(), cible.pas ? achatsDe(supabase, new Set(par.keys())) : {}]);
    if (!achats) throw new Refus(503, 'achats_illisibles');
    const n = { total: par.size, desinscrits: 0, deja: 0, acheteurs: 0, recents: 0 }, gardes = [];
    for (const p of par.values()) {
        const s = suivis.get(p.email);
        if (desinscrits.has(cle(p.email))) n.desinscrits++;
        else if (s?.envois.includes(marque)) n.deja++;
        else if (cible.pas && Object.hasOwn(achats, p.email)) n.acheteurs++;
        else if (cible.recents && s?.contacte && maintenant.getTime() - Date.parse(s.contacte) < (cible.pause || RECENT_MS)) n.recents++;
        else gardes.push(p);
    }
    return { gardes, suivis, compte: { ...n, envoyer: gardes.length } };
}

async function noterHistorique(supabase, plus) {
    const l = liste(await lireLigne(supabase, CLE_HISTORIQUE, [])), avant = l.find(x => x.id === plus.id);
    const n = avant ? { ...avant, envoyes: avant.envoyes + plus.envoyes, refuses: avant.refuses + plus.refuses } : plus;
    await ecrireLigne(supabase, CLE_HISTORIQUE, [n, ...l.filter(x => x.id !== plus.id)].slice(0, HISTORIQUE_MAX));
}

/** Lots de 100 jusqu'au budget de temps, chaque lot noté aussitôt. message(email, prénom) → { subject, html }.
 *  → { envoyes, refuses, reste, code } ; code : 'panne' (lot entier refusé : personne n'est marqué) ou 'suivi' (envoi fait mais pas noté : on s'arrête). */
async function envoyerPersonnes(supabase, gardes, message, { marque, cleEnvoi, par, suivis }, { env, envoyer, maintenant, budget }) {
    const debut = Date.now(), r = { envoyes: 0, refuses: 0, reste: gardes.length, code: '' };
    for (let i = 0; i < gardes.length && !r.code && (i === 0 || Date.now() - debut < budget);) {
        const lot = gardes.slice(i, i + TAILLE);
        const res = await envoyer(lot.map(x => ({ from: env.TICKET_FROM_EMAIL, to: x.email, ...message(x.email, x.prenom), headers: entetes(x.email, env) })), { idempotence: cleEnvoi });
        const ok = res.filter(x => x.ok).map(x => x.email), non = res.filter(x => !x.ok).map(x => x.email);
        /* l'appel entier a échoué : personne n'est marqué. Adresses refusées une à une (« lot » absent) : notées, jamais réessayées */
        if (!ok.length && res.some(x => x.lot)) { r.code = 'panne'; break; }
        let note = !ok.length || await noterEnvoi(supabase, suivis, ok, { empreinte: marque, le: maintenant.toISOString(), par });
        if (non.length) note = (await noterEnvoi(supabase, suivis, non, { empreinte: marque })) && note;
        if (!note) r.code = 'suivi';
        r.envoyes += ok.length; r.refuses += non.length; i += lot.length; r.reste = gardes.length - i;
    }
    return r;
}

/** Une annonce à sa cible. marque : empreinte du contenu essayé. */
async function envoyerAnnonce(supabase, c, { cible, id, par, marque = empreinte(c) }, d) {
    const message = await redacteur(c, d), { gardes, suivis } = await destinataires(supabase, cible, marque, d);
    const r = await envoyerPersonnes(supabase, gardes, message, { marque, cleEnvoi: `${id}-${marque}`, par, suivis }, d);
    if (r.envoyes || r.refuses) await noterHistorique(supabase, { id, t: d.maintenant.toISOString(), par, modele: c.modele, page: c.page, sujet: message('preview@makenaevents.com', '').subject, liste: cible.liste, envoyes: r.envoyes, refuses: r.refuses }).catch(e => { console.error('annonce : historique', e.message); });
    return r;
}

module.exports = { MODELES, TAILLES, PHOTOS_MAX, CLE_ESSAIS, CLE_HISTORIQUE, ESSAIS_MAX, Refus, lireLigne, ecrireLigne, contenuPropre, redacteur, destinataires, envoyerPersonnes, envoyerAnnonce };
