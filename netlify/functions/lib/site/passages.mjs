// Fréquentation du site, sans cookies : des totaux par jour (visites par page, provenance, étapes d'achat, clics de /links),
// jamais une personne. Lignes « site:passages:<jour>:<part> » de app_settings ; plusieurs parts par jour pour que deux visites
// en même temps ne se gênent pas. Lu dans Admin › Ventes › Visiteurs et Admin › Pages › Links.
import { lireIndex } from './contenu.mjs';

const PREFIXE = 'site:passages:';
const PARTS = 4, ESSAIS = 6;
const CLES_MAX = 300; /* entrées différentes gardées par liste et par ligne : un envoi fantaisiste ne fait pas grossir la base */
const CORPS_MAX = 1000;
const JOURS_MAX = 366;
export const PERIODES = [1, 7, 30, 90];
const CLICS = new Set(['liens_billets', 'liens_groupe', 'liens_soiree', 'liens_pass', 'liens_plus', 'liens_ouvrir', 'liens_site', 'liens_externe', 'liens_reseau']);
/* événements du site → étape du parcours d'achat (billets, part de groupe, séjour) */
const ETAPES = { add_to_cart: 'ajout', checkout_start: 'paiement', group_checkout_start: 'paiement', trip_checkout_start: 'paiement', purchase: 'achat', trip_purchase: 'achat', signup_sent: 'inscription', trip_interest_sent: 'inscription', notif_open: 'notif', notif_sent: 'mail' };
const PAGE = /^\/[a-z0-9/_-]{0,80}$/;
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp\//i;
const SOURCES = [['email', /get_notified|e-?mail|newsletter/i], ['instagram', /instagram/i], ['tiktok', /tiktok|musical_ly|bytedance/i], ['whatsapp', /whatsapp|wa\.me/i], ['facebook', /facebook|fban|fbav|fb\.me/i], ['google', /google/i]];

/** Jour (AAAA-MM-JJ) en temps universel, comme les ventes et les périodes de l'Admin : visites et achats tombent le même jour. */
const jourDe = d => d.toISOString().slice(0, 10);
const reculer = (jour, n) => { const d = new Date(jour + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const objet = v => { try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
const propre = v => String(v || '').replace(/[\u0000-\u001f|<>]/g, ' ').trim().slice(0, 60);

/** Provenance : étiquette du lien (utm_source), page d'avant, sinon l'appli qui ouvre la page. L'agent n'est jamais gardé. */
export function provenance({ utm = '', avant = '', agent = '' }) {
  const source = v => SOURCES.find(([, motif]) => motif.test(v))?.[0];
  if (utm) return source(utm) || 'autre';
  if (avant) return source(avant) || 'autre';
  return source(agent.replace(/google/gi, '')) || 'direct';
}

/** Corps envoyé par la page → compteurs à augmenter ([liste, entrée]), ou null s'il n'est pas valable. */
export function lireEnvoi(texte, agent = '') {
  if (typeof texte !== 'string' || texte.length > CORPS_MAX || ROBOT.test(agent)) return null;
  const o = objet(texte);
  if (typeof o.p !== 'string' || !PAGE.test(o.p)) return null;
  if (o.e === 'vue') return [['pages', o.p], ...(o.i ? [] : [['sources', `${o.p}|${provenance({ utm: String(o.u || ''), avant: String(o.r || ''), agent })}`]])];
  if (CLICS.has(o.e)) return [['clics', `${o.e}|${propre(o.s)}`]];
  if (!Object.hasOwn(ETAPES, o.e)) return null;
  const billet = o.e === 'add_to_cart' && propre(o.s);
  return [['etapes', `${ETAPES[o.e]}|${o.p}`], ...(billet ? [['ajouts', billet]] : [])];
}

const plusUn = (totaux = {}, k) => (Object.hasOwn(totaux, k) || Object.keys(totaux).length < CLES_MAX ? { ...totaux, [k]: (Number(totaux[k]) || 0) + 1 } : totaux);

/** Augmente les compteurs. Écriture conditionnelle : si la ligne a changé entre-temps, on relit et on recommence. */
export async function compter(base, compteurs, { date = new Date(), hasard = Math.random } = {}) {
  const jour = jourDe(date);
  for (let i = 0; i < ESSAIS; i++) {
    const k = `${PREFIXE}${jour}:${Math.floor(hasard() * PARTS)}`;
    const ligne = await base.lire(k);
    const total = compteurs.reduce((l, [liste, entree]) => ({ ...l, [liste]: plusUn(l[liste], entree) }), ligne ? objet(ligne.value) : {});
    const r = await base.ecrire(k, JSON.stringify(total), { version: ligne?.updated_at ?? null, qui: 'passages' });
    if (!r.conflit) return true;
  }
  return false;
}

const additionner = (a, b = {}) => { const r = { ...a }; for (const [k, n] of Object.entries(b)) r[k] = (r[k] || 0) + (Number(n) || 0); return r; };
const somme = o => Object.values(o || {}).reduce((s, n) => s + (Number(n) || 0), 0);
const trier = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
const couper = k => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };

/** Totaux de `du` à `au` compris (un an au plus), et visites jour par jour. */
async function totaux(base, du, au) {
  const jours = [];
  for (let j = au; j >= du && jours.length < JOURS_MAX; j = reculer(j, 1)) jours.push(j);
  const mois = [...new Set(jours.map(j => j.slice(0, 7)))];
  const voulus = new Set(jours);
  const lignes = (await Promise.all(mois.map(m => base.lireTout(PREFIXE + m)))).flat()
    .map(l => ({ jour: l.key.slice(PREFIXE.length, PREFIXE.length + 10), ...objet(l.value) })).filter(l => voulus.has(l.jour));
  const t = Object.fromEntries(['pages', 'sources', 'etapes', 'ajouts', 'clics'].map(k => [k, lignes.reduce((r, l) => additionner(r, l[k]), {})]));
  return { ...t, parJour: lignes.reduce((r, l) => additionner(r, { [l.jour]: somme(l.pages) }), {}) };
}

/** Provenances additionnées, pour une page ou pour tout le site. */
const sourcesDe = (sources, page) => trier(Object.entries(sources).reduce((r, [k, n]) => { const [p, s] = couper(k); return page && p !== page ? r : additionner(r, { [s]: n }); }, {})).map(([source, n]) => ({ source, n }));

/** Tout le site : parcours d'achat, pages, provenance, billets ajoutés. Dates vides ou illisibles : la dernière année. */
export async function lirePassages(base, { du, au }, date = new Date()) {
  const fin = JOUR.test(au) ? au : jourDe(date);
  const [t, index] = await Promise.all([totaux(base, JOUR.test(du) ? du : reculer(fin, JOURS_MAX - 1), fin), lireIndex(async k => (await base.lire(k))?.value ?? null)]);
  const titres = new Map(index.map(p => [p.chemin, p.titre]));
  const etape = (nom, page) => Number(t.etapes[`${nom}|${page}`]) || 0;
  const total = nom => Object.entries(t.etapes).reduce((s, [k, n]) => (couper(k)[0] === nom ? s + n : s), 0);
  const adresses = [...new Set([...Object.keys(t.pages), ...Object.keys(t.etapes).map(k => couper(k)[1])])];
  /* Get notified : visites des seules pages où le billet a été ouvert, sinon la part ne voudrait rien dire */
  const avecNotif = adresses.filter(p => etape('notif', p));
  const surNotif = f => avecNotif.reduce((s, p) => s + f(p), 0);
  return {
    parcours: { visites: somme(t.pages), ajout: total('ajout'), paiement: total('paiement'), achat: total('achat'), inscription: total('inscription') },
    notif: { visites: surNotif(p => t.pages[p] || 0), notif: surNotif(p => etape('notif', p)), mail: surNotif(p => etape('mail', p)) },
    pages: adresses.map(p => ({ page: p, titre: titres.get(p) || p, visites: t.pages[p] || 0, ajouts: etape('ajout', p), paiements: etape('paiement', p), notifs: etape('notif', p), mails: etape('mail', p) })).sort((a, b) => b.visites - a.visites),
    sources: sourcesDe(t.sources), ajouts: trier(t.ajouts).map(([billet, n]) => ({ billet, n })),
    parJour: Object.entries(t.parJour).sort().map(([jour, n]) => ({ jour, n })),
  };
}

/** Page Links : visites, provenance et clics par lien des `jours` derniers jours, aujourd'hui compris. */
export async function lireLiens(base, jours, date = new Date()) {
  const n = PERIODES.includes(jours) ? jours : 7, fin = jourDe(date);
  const [t, index] = await Promise.all([totaux(base, reculer(fin, n - 1), fin), lireIndex(async k => (await base.lire(k))?.value ?? null)]);
  const chemin = index.find(p => p.id === 'liens')?.chemin || '/links';
  const clics = trier(t.clics).map(([k, nb]) => { const [type, cible] = couper(k); return { type, cible, n: nb }; });
  const total = f => clics.filter(f).reduce((s, c) => s + c.n, 0);
  return {
    jours: n, vues: t.pages[chemin] || 0, clicsTotal: total(() => true),
    billets: total(c => ['liens_billets', 'liens_soiree', 'liens_pass'].includes(c.type)), groupe: total(c => c.type === 'liens_groupe'),
    sources: sourcesDe(t.sources, chemin), clics,
  };
}
