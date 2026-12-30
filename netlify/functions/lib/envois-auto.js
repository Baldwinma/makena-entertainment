// Envois automatiques ajoutés le 30/12/2026 : nouvelle release, dernière chance, réservation de séjour pas terminée, solde d'un séjour à payer.
// Règle du propriétaire : aucun envoi sans essai. Chacun est coupé au départ ; Admin l'allume après un essai de SON texte, et un texte changé
// l'arrête jusqu'au prochain essai. Textes, délais et heure : Réglages › E-mails. Un inscrit ne reçoit jamais deux annonces rapprochées.
const mails = require('./emails-site');
const { toutesLignes } = require('./lignes');
const { getBaseUrl } = require('./url-site');
const { cle, lien } = require('./desinscription');
const { adresseValide } = require('./envoi-lots');
const { normaliser, lireSuivis } = require('./suivi');
const { rediger, empreinte, lienSuivi } = require('./annonce-mail');
const { lireLigne, ecrireLigne, envoyerPersonnes } = require('./campagne');
const { heureParis, texteParis } = require('./heure-paris');
const { TRIP_CONFIGS, sejourTermine } = require('./trips');
const { restant, du, lienSolde } = require('./solde-sejour');

const CLE_ACTIFS = 'site:auto:actifs', CLE_JOURNAL = 'site:auto:journal', CLE_RELEASES = 'site:auto:releases', PREFIXE_SOLDE = 'site:auto:solde:';
const JOUR = 864e5, HEURE = 36e5;
const VU_MAX = 1.5 * JOUR;       /* releases pas regardées depuis plus longtemps : on repart de zéro, sans annoncer du vieux */
const EN_COURS_MAX = 5 * JOUR;   /* au-delà, une « nouvelle » release n'est plus une nouvelle */
const RESA_MAX = 7 * JOUR;       /* réservation plus vieille : abandonnée pour de bon */
const ACOMPTE_FRAIS = 2 * JOUR;  /* acompte payé hier : pas de rappel aussitôt */
const TYPES = ['auto_release', 'auto_derniere', 'relance', 'auto_solde'];
const TEXTES = ['theme', 'etiquette', 'sujet', 'titre', 'intro', 'urgence', 'bouton', 'pied'];
const DOUX = 'color:inherit';

const reglage = type => mails.emails()[type];
/** Empreinte des textes d'un envoi : c'est elle qu'un essai valide. */
const marqueDe = type => empreinte(TEXTES.map(k => reglage(type)[k] ?? null));
const nombreSur = (v, min, max, defaut) => (Number.isFinite(v) && v >= min && v <= max ? v : defaut);
const heureOk = (type, maintenant) => { const h = nombreSur(reglage(type).heure, 0, 23, 10); return heureParis(maintenant) >= h && heureParis(maintenant) < 22; };
const joursAvant = (date, maintenant) => Math.round((Date.parse(date) - Date.parse(texteParis(maintenant).slice(0, 10))) / JOUR);
const dollars = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
const dateLongue = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

const allume = (actifs, type) => actifs[type]?.actif === true && actifs[type].marque === marqueDe(type);

async function noterJournal(supabase, type, n, maintenant) {
    if (!n) return;
    const j = await lireLigne(supabase, CLE_JOURNAL, {});
    await ecrireLigne(supabase, CLE_JOURNAL, { ...j, [type]: { le: maintenant.toISOString(), n, total: (j[type]?.total || 0) + n } });
}

/* ---- annonces aux inscrits d'une page ---- */
function messagePage(type, d, { visuel, periode, base, env, release = '' }) {
    const lienPage = lienSuivi(base, d.chemin, `${type.replace('auto_', '')}-${d.slug}`);
    return (email, prenom) => {
        const v = { name: prenom || 'there', city: d.ville, dates: periode(d.debut, d.fin), release }, l = lien(email, env);
        return rediger(reglage(type), v, { lien: lienPage, visuel, pied: `${mails.html(reglage(type).pied, v, DOUX)}${l ? ` <a href="${mails.echapper(l)}" style="${DOUX}">Unsubscribe</a>` : ''}` });
    };
}

/** Inscrits d'une page à qui écrire : ni désinscrit, ni acheteur depuis son inscription, ni déjà servi, ni contacté ces derniers jours. */
function choisir(lignes, { genre, marque, suivis, desinscrits, dernier, servis, maintenant }) {
    const pause = nombreSur(mails.emails().auto_pause, 1, 30, 3) * JOUR, ouvertureActive = reglage(genre === 'voyage' ? 'ouverture_sejour' : 'ouverture').actif !== false, par = new Map();
    for (const { v } of lignes) {
        const email = normaliser(v.email), s = suivis.get(email);
        const recu = Math.max(0, ...[s?.contacte, v.alerte, v.rappel].map(x => Date.parse(x) || 0));
        if (!adresseValide(email) || par.has(email) || servis.has(email) || desinscrits.has(cle(email)) || s?.envois.includes(marque)) continue;
        if ((dernier.get(email) ?? -1) >= (Date.parse(v.t) || 0) || maintenant - recu < pause) continue;
        if (ouvertureActive && !v.alerte) continue; /* l'e-mail d'ouverture des ventes passe d'abord */
        par.set(email, { email, prenom: String(v.prenom || '').trim() });
    }
    return [...par.values()];
}

/** Billets dont la release fait foi : les pass d'une destination, sinon les billets de la page. */
const billetsSuivis = (d, f) => (f?.passes?.length ? f.passes.map(p => p.id) : d.billets);

/** Compare les releases en vente à celles du dernier passage. → { vus, change: { nom, marque, billet, tier } | null } */
async function releaseNouvelle(slug, billets, avant, dispo) {
    const vus = {}; let change = null;
    for (const id of billets) {
        const x = await dispo(id).catch(e => { console.error('envois-auto: availability', id, e.message); return null; }), actif = x && !x.soldOut && x.activeTier;
        if (!actif) { if (avant?.[id]) vus[id] = avant[id]; continue; }
        vus[id] = actif.id;
        const tiers = x.tiers || [], i = tiers.findIndex(t => t.id === avant?.[id]), j = tiers.findIndex(t => t.id === actif.id);
        if (!change && i >= 0 && j > i) change = { nom: String(actif.name || ''), marque: 'rel-' + empreinte([slug, id, actif.id]), billet: id, tier: actif.id };
    }
    return { vus, change };
}

async function annoncesPages(supabase, types, d) {
    const { env, maintenant, inscrits, ouvertes, fiches, dispo: lireDispo, libre, visuelDe, lireDesinscrits, achats, fin } = d, r = {};
    const par = await inscrits(supabase);
    if (!par.size) return r;
    const memo = new Map(), dispo = id => memo.get(id) || (memo.set(id, lireDispo(id)), memo.get(id));
    const iso = maintenant.toISOString(), pages = await ouvertes(new Set(par.keys()), iso.slice(0, 10)), prets = [];
    for (const [slug, p] of pages) if (par.has(slug) && (p.libre || await libre(p.billets, dispo))) prets.push([slug, { ...p, slug }]);
    prets.sort((a, b) => (a[1].genre === 'evenement') - (b[1].genre === 'evenement'));
    const envois = [];
    if (types.includes('auto_release')) {
        const etat = await lireLigne(supabase, CLE_RELEASES, {}), frais = maintenant - (Date.parse(etat.le) || 0) < VU_MAX, neuf = { le: iso, vus: { ...(frais && etat.vus) }, cours: { ...(frais && etat.cours) } };
        const parSlug = new Map((await fiches(new Set(prets.map(([s]) => s)))).map(f => [f.slug, f]));
        for (const [slug, p] of prets) {
            if (p.genre === 'voyage') continue; /* un séjour n'a pas de releases */
            const { vus, change } = await releaseNouvelle(slug, billetsSuivis(p, parSlug.get(slug)), frais ? etat.vus?.[slug] : null, dispo);
            neuf.vus[slug] = vus;
            const suite = etat.cours?.[slug], cours = change ? { ...change, t: iso } : suite && maintenant - Date.parse(suite.t) < EN_COURS_MAX && vus[suite.billet] === suite.tier ? suite : null;
            delete neuf.cours[slug];
            if (cours) { neuf.cours[slug] = cours; envois.push(['auto_release', p, cours.marque, cours.nom]); }
        }
        await ecrireLigne(supabase, CLE_RELEASES, neuf); /* noté avant l'envoi : une release n'est « nouvelle » qu'une fois */
    }
    if (types.includes('auto_derniere')) {
        const max = nombreSur(reglage('auto_derniere').jours, 1, 60, 7);
        for (const [slug, p] of prets) { const n = joursAvant(p.debut, maintenant); if (n >= 1 && n <= max) envois.unshift(['auto_derniere', p, `der-${slug}-${p.debut}`]); }
    }
    const aFaire = envois.filter(([type]) => heureOk(type, maintenant));
    if (!aFaire.length) return r;
    const [suivis, desinscrits, dernier, { periode }] = await Promise.all([lireSuivis(supabase), lireDesinscrits(), achats(supabase), import('./site/format.mjs')]);
    const base = getBaseUrl(null).replace(/\/$/, ''), servis = new Set();
    for (const [type, p, marque, release] of aFaire) {
        if (Date.now() > fin) break;
        const gardes = choisir(par.get(p.slug), { genre: p.genre, marque, suivis, desinscrits, dernier, servis, maintenant });
        if (!gardes.length) continue;
        const visuel = await visuelDe(type, p.slug, { fiches, dispo, base, campagne: `${type.replace('auto_', '')}-${p.slug}` });
        const x = await envoyerPersonnes(supabase, gardes, messagePage(type, p, { visuel, periode, base, env, release }), { marque, cleEnvoi: marque, par: '', suivis }, { ...d, budget: Math.max(0, fin - Date.now()) });
        gardes.forEach(g => servis.add(g.email));
        (r[type] ||= { envoyes: 0, refuses: 0 }).envoyes += x.envoyes; r[type].refuses += x.refuses;
        if (x.code) throw new Error('sending stopped: ' + x.code);
    }
    return r;
}

/* ---- séjours ---- */
const cleResa = b => normaliser(b.primary_email) + '|' + b.trip_id;
/** Réservations commencées, jamais payées : la dernière de chaque personne, une seule fois. */
async function relancer(supabase, { env, maintenant, envoyer, lireDesinscrits, messageRelance }) {
    const min = nombreSur(reglage('relance').heures, 2, 120, 24) * HEURE, depuis = new Date(maintenant - RESA_MAX).toISOString();
    const recentes = await toutesLignes(() => supabase.from('trip_bookings').select('*').eq('payment_status', 'pending').gte('created_at', depuis).order('created_at'));
    if (!recentes.length) return null;
    const derniere = new Map(recentes.map(b => [cleResa(b), b])), dejaRelance = new Set(recentes.filter(b => b.reminder_sent_at).map(cleResa));
    const payees = new Set((await toutesLignes(() => supabase.from('trip_bookings').select('id, primary_email, trip_id').eq('payment_status', 'paid').order('id'))).map(cleResa));
    const desinscrits = await lireDesinscrits();
    const cibles = [...derniere].filter(([k, b]) => { const c = TRIP_CONFIGS[b.trip_id]; return !dejaRelance.has(k) && !payees.has(k) && maintenant - Date.parse(b.created_at) >= min && c && !c.masque && !sejourTermine(c, maintenant.getTime()) && adresseValide(normaliser(b.primary_email)) && !desinscrits.has(cle(b.primary_email)); }).map(([, b]) => b);
    if (!cibles.length) return null;
    const res = await envoyer(await Promise.all(cibles.map(async b => ({ ...await messageRelance(b), from: env.TICKET_FROM_EMAIL }))), { idempotence: 'relance-' + cibles.map(b => b.id).join('-') });
    const partis = cibles.filter((_, i) => res[i]?.ok);
    /* une adresse refusée n'est pas réessayée ; tout refusé : panne, le prochain passage réessaie */
    if (partis.length) {
        const { error } = await supabase.from('trip_bookings').update({ reminder_sent_at: maintenant.toISOString() }).in('id', cibles.map(b => b.id));
        if (error) throw new Error('reminders sent but not recorded: ' + error.message);
    }
    return { envoyes: partis.length, refuses: cibles.length - partis.length };
}

function messageSolde(b, sejour, base, env) {
    const m = reglage('auto_solde'), montant = dollars(restant(b)), date = dateLongue(sejour.balanceDue), v = { name: b.primary_first_name || 'there', trip: sejour.nom, amount: montant, date, ref: b.booking_ref }, e = mails.echapper;
    return rediger(m, v, { lien: lienSolde(b.booking_ref, base, env) || '', visuel: { infos: [['Balance', e(montant)], ['Due by', e(date)]] }, pied: mails.html(m.pied, v, DOUX) });
}
/** Séjours qui ont une date limite de solde. */
const sejoursDates = () => Object.entries(TRIP_CONFIGS).filter(([, c]) => c.balanceDue);
/** Deux rappels au plus avant la date limite : au premier délai, puis au second. */
async function rappelerSoldes(supabase, { env, maintenant, envoyer }) {
    const m = reglage('auto_solde'), loin = nombreSur(m.jours, 1, 90, 14), pres = nombreSur(m.jours2, 0, 89, 3);
    const etapes = new Map(sejoursDates().map(([code, c]) => [code, joursAvant(c.balanceDue, maintenant)]).filter(([, n]) => n >= 0 && n <= loin).map(([code, n]) => [code, n <= pres ? 2 : 1]));
    if (!etapes.size) return null;
    const resas = (await toutesLignes(() => supabase.from('trip_bookings').select('*').eq('payment_status', 'paid').in('trip_id', [...etapes.keys()]).order('id')))
        .filter(b => du(b) && adresseValide(normaliser(b.primary_email)) && maintenant - (Date.parse(b.paid_at || b.created_at) || 0) > ACOMPTE_FRAIS);
    if (!resas.length) return null;
    const faits = new Set((await toutesLignes(() => supabase.from('app_settings').select('key').like('key', PREFIXE_SOLDE + '%').order('key'))).map(l => l.key));
    const cleFait = b => `${PREFIXE_SOLDE}${b.booking_ref}:${TRIP_CONFIGS[b.trip_id].balanceDue}:${etapes.get(b.trip_id)}`;
    const cibles = resas.filter(b => !faits.has(cleFait(b)));
    if (!cibles.length) return null;
    const base = getBaseUrl(null).replace(/\/$/, '');
    const res = await envoyer(cibles.map(b => ({ from: env.TICKET_FROM_EMAIL, to: b.primary_email, ...messageSolde(b, TRIP_CONFIGS[b.trip_id], base, env) })), { idempotence: 'solde-' + texteParis(maintenant).slice(0, 10) });
    const partis = cibles.filter((_, i) => res[i]?.ok);
    if (partis.length) {
        const { error } = await supabase.from('app_settings').upsert(cibles.map(b => ({ key: cleFait(b), value: JSON.stringify({ t: maintenant.toISOString() }) })), { onConflict: 'key' });
        if (error) throw new Error('balance reminders sent but not recorded: ' + error.message);
    }
    return { envoyes: partis.length, refuses: cibles.length - partis.length };
}

/** Tous les envois allumés. Un envoi en panne n'arrête pas les autres. → { [type]: { envoyes, refuses } | { erreur } } */
async function lancerAutomatiques(supabase, d) {
    const actifs = await lireLigne(supabase, CLE_ACTIFS, {}), r = {};
    if (!TYPES.some(t => actifs[t]?.actif)) return r;
    await d.charger();
    const types = TYPES.filter(t => allume(actifs, t));
    if (!types.length) return r;
    if (!d.env.RESEND_API_KEY || !d.env.TICKET_FROM_EMAIL || !lien('probe@makena.test', d.env)) throw new Error('email sending is not configured');
    const essayer = async (noms, faire) => { try { Object.assign(r, await faire()); } catch (e) { console.error('envois-auto:', noms.join(', '), e && e.message); for (const n of noms) r[n] = { erreur: true }; } };
    const pages = types.filter(t => ['auto_release', 'auto_derniere'].includes(t));
    if (types.includes('auto_solde') && heureOk('auto_solde', d.maintenant)) await essayer(['auto_solde'], async () => ({ auto_solde: await rappelerSoldes(supabase, d) }));
    if (types.includes('relance') && heureOk('relance', d.maintenant)) await essayer(['relance'], async () => ({ relance: await relancer(supabase, d) }));
    if (pages.length) await essayer(pages, () => annoncesPages(supabase, pages, d));
    for (const [type, x] of Object.entries(r)) if (x?.envoyes) await noterJournal(supabase, type, x.envoyes, d.maintenant).catch(e => { console.error('envois-auto: journal', e.message); });
    return r;
}

/* ---- aperçu et essai (Admin) : une vraie page ou un vrai séjour, une réservation inventée ---- */
async function exemple(type, d) {
    const { env, maintenant, fiches, ouvertes, dispo, visuelDe, messageRelance } = d, base = getBaseUrl(null).replace(/\/$/, '');
    if (type === 'relance' || type === 'auto_solde') {
        const dates = sejoursDates(), [code, sejour] = (type === 'auto_solde' && dates.find(([, c]) => !sejourTermine(c, maintenant.getTime()))) || Object.entries(TRIP_CONFIGS).find(([, c]) => !c.masque && !sejourTermine(c, maintenant.getTime())) || Object.entries(TRIP_CONFIGS)[0];
        const [chambre, c] = Object.entries(sejour.rooms)[0], b = { id: 'exemple', booking_ref: code + '-TEST', trip_id: code, room_type: chambre, primary_first_name: 'Alex', primary_email: 'preview@makenaevents.com', price_per_person: c.pricePerPerson, guest_count: 1, deposit_total: sejour.depositPerPerson, payment_status: 'paid' };
        return type === 'relance' ? messageRelance(b) : messageSolde(b, { ...sejour, balanceDue: sejour.balanceDue || new Date(maintenant.getTime() + 14 * JOUR).toISOString().slice(0, 10) }, base, env);
    }
    const f = (await fiches(null)).find(x => x.vend && x.genre !== 'voyage'), p = f && (await ouvertes(new Set([f.slug]), maintenant.toISOString().slice(0, 10))).get(f.slug);
    const { periode } = await import('./site/format.mjs');
    const page = p ? { ...p, slug: f.slug } : f ? { slug: f.slug, chemin: f.chemin, ville: f.nom, debut: f.debut, fin: f.fin || f.debut } : { slug: 'makena', chemin: '/', ville: 'Makena', debut: maintenant.toISOString().slice(0, 10), fin: maintenant.toISOString().slice(0, 10) };
    const x = p && await dispo(billetsSuivis(p, f)[0]).catch(() => null);
    return messagePage(type, page, { visuel: await visuelDe(type, page.slug, { fiches, dispo, base }), periode, base, env, release: x?.activeTier?.name || 'Release 2' })('preview@makenaevents.com', 'Alex');
}

module.exports = { TYPES, CLE_ACTIFS, CLE_JOURNAL, marqueDe, allume, lancerAutomatiques, exemple, sejoursDates, messageSolde };
