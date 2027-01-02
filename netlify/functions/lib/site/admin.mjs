// Logique de l'admin du site : lire, enregistrer en brouillon, publier, rétablir, archiver.
// N'écrit que des clés « site: » de app_settings (jamais de table créée ni modifiée). Base et purge injectables pour les tests.
import { createHash } from 'node:crypto';
import auth from '../admin-auth.js';
import comptes from '../comptes.js';
import trips from '../trips.js';
import { MODELES } from './modeles/index.mjs';
import { DEFAUTS, STATIQUES } from './defauts.gen.mjs';
import { ANCIENS } from './anciens.gen.mjs';
import { valider, completer } from './champs.mjs';
import { cle, lireIndex, normaliser, chargerPage, avecNotif, pagesLiees } from './contenu.mjs';
import { liensAuto } from './liens-auto.mjs';
import { imageSure } from './echappe.mjs';
import { reduite, largeur } from './reduite.mjs';
import { lireLiens, lirePassages } from './passages.mjs';
import { SCHEMA_BILLETS } from './billets.mjs';
import { REGLAGES } from './reglages.mjs';
import billetsSite from '../site-tickets.js';
import catalogue from '../ticket-catalog.js';
import promo from '../codes-promo.js';
import incidents from '../incidents.js';
import { creerVoyage, ouvrirReservations, ouvrirSoirees } from './admin-lots.mjs';

const CLE_BILLETS = 'site:billets';

export const LANGUES = ['en', 'fr'];
const PROTEGEES = new Set(['accueil', '404', 'commun']);
const TAILLE_MAX = 512 * 1024;
const VERSIONS_MAX = 10;
/** Modèles d'où l'on peut créer une page (les autres sont uniques : accueil, billetterie, commun). */
export const CREABLES = ['festival', 'evenement', 'voyage', 'guide', 'simple', 'formulaire'];
const FORMAT_CHEMIN = /^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
const RESERVES = ['/admin', '/assets', '/images', '/maquettes', '/docs', '/outils', '/tests', '/donnees', '/netlify', '/api', '/audit', '/events', '/check-in', '/checkout-test', '/trip-bookings-admin'];
const COMMUN = { id: 'commun', modele: 'commun', chemin: null, titre: 'Commun : en-tête, menu, pied de page', statut: 'publie' };

const json = (statut, corps) => new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const garde = k => { if (!k.startsWith('site:')) throw new Error('clé interdite : ' + k); return k; };

/** Lecture d'une valeur JSON ; null si absente ou illisible. */
const valeur = ligne => { try { return ligne ? JSON.parse(ligne.value) : null; } catch { return null; } };

async function indexAvecVersion(base) {
  const ligne = await base.lire(cle.index);
  const index = await lireIndex(async () => ligne?.value ?? null);
  return { index, version: ligne?.updated_at ?? null };
}

/** Raison du refus d'une adresse, ou null si elle est libre. */
export function cheminRefuse(chemin, index) {
  const c = String(chemin || '');
  const prises = new Set(index.flatMap(p => [p.chemin, ...(p.anciens || []).map(normaliser)]));
  if (prises.has(c)) return 'pris';
  if (c.length > 80 || !FORMAT_CHEMIN.test(c)) return 'format';
  if (STATIQUES.includes(c) || RESERVES.some(r => c === r || c.startsWith(r + '/') && r !== '/events')) return 'reserve';
  return null;
}

async function trouver(base, id) {
  if (id === 'commun') return COMMUN;
  const index = await lireIndex(async k => (await base.lire(k))?.value ?? null);
  return index.find(p => p.id === id) || null;
}

/* parent de chaque page pour l'arbre de l'admin : la destination d'une soirée ou d'un guide, le voyage d'une
   réservation (d'après le lien saisi dans la page, version en ligne sinon celle du code), la page Trips d'un voyage */
const SITE = /^https?:\/\/(www\.)?makenaevents\.com(?=\/|$)/i;
const LIEN_PARENT = { evenement: c => c?.festival?.lien, guide: c => c?.cible?.lien, reservation: c => c?.retour?.href };
function parents(index, enLigne) {
  const parChemin = new Map(index.flatMap(p => [p.chemin, ...(p.anciens || [])].filter(Boolean).map(c => [normaliser(c), p.id])));
  const trips = index.find(p => p.modele === 'voyages')?.id ?? null;
  const paires = index.map(p => {
    if (p.modele === 'voyage' || p.modele === 'festival') { /* fin du séjour ou de la semaine : range ce qui est passé */
      const c = valeur(enLigne.get(p.id)) || DEFAUTS[p.id] || {};
      const fin = [c.fin, c.debut].find(x => /^\d{4}-\d{2}-\d{2}$/.test(x || '')) || null;
      return [p.id, { ...(p.modele === 'voyage' ? { parent: trips } : {}), fin }];
    }
    if (!LIEN_PARENT[p.modele]) return [p.id, {}];
    const c = valeur(enLigne.get(p.id)) || DEFAUTS[p.id] || {};
    const lien = LIEN_PARENT[p.modele](c);
    const parent = typeof lien === 'string' && lien ? parChemin.get(normaliser(lien.replace(SITE, ''))) ?? null : null;
    const date = p.modele === 'evenement' && /^\d{4}-\d{2}-\d{2}$/.test(c.date || '') ? c.date : null;
    /* soirée : la liste affiche le nom publié (une page renommée garde sinon son nom de création) */
    const nom = p.modele === 'evenement' && enLigne.has(p.id) && typeof c.nom === 'string' && c.nom.trim() ? { titre: c.nom.trim() } : {};
    return [p.id, { parent: parent === p.id ? null : parent, date, ...(p.modele === 'evenement' ? { ouverte: c.landing === true, ancienNom: nomRestant(c, DEFAUTS[p.id]?.nom) } : {}), ...nom }];
  });
  return new Map(paires);
}

/** Soirée en ligne dont le nom publié a changé mais dont l'adresse porte encore le nom d'origine (renommée avant que
 *  l'adresse suive le nom) : prend l'adresse de son nom, l'ancienne redirige. Une adresse choisie à la main n'est pas touchée.
 *  Un échec ne bloque jamais la liste. */
async function rattraperAdresses(base, purger, qui, index, enLigne) {
  let bouge = false;
  try {
    const soirees = index.filter(p => p.modele === 'evenement' && p.statut === 'publie' && typeof p.chemin === 'string' && p.chemin.startsWith('/events/') && DEFAUTS[p.id]?.nom);
    for (const p of soirees) {
      const nouveauNom = String(valeur(enLigne.get(p.id))?.nom || '').trim();
      const ancienNom = String(DEFAUTS[p.id].nom).trim(), seg = p.chemin.split('/').pop();
      if (!nouveauNom || nouveauNom === ancienNom || !porte(seg, ancienNom) || porte(seg, nouveauNom)) continue;
      const avant = p.chemin;
      bouge = ((await majIndex(base, qui, p.id, null, { ancienNom, nouveauNom })) || avant) !== avant || bouge;
    }
    if (bouge) await purgerSansEchec(purger, ['site']);
  } catch (e) { console.error('admin-site : adresses non rattrapées :', e.message); }
  return bouge;
}

/* photo qui représente une page dans l'écran Pages : celle du haut, sinon la première du contenu */
const PHOTO = /^(\/?images\/|https:\/\/).+\.(webp|jpe?g|png|avif)$/i, PAS_PHOTO = /(^|\/)(partage|logo)-/i;
function premierePhoto(x, n = 0) {
  if (typeof x === 'string') return PHOTO.test(x) && !PAS_PHOTO.test(x) ? x : null;
  if (!x || typeof x !== 'object' || n > 6) return null;
  for (const v of [x.photo_haut, x.photo, ...Object.values(x)]) { const p = premierePhoto(v, n + 1); if (p) return p; }
  return null;
}
const photoDe = (p, ligne) => { const f = p.modele !== 'commun' && imageSure(premierePhoto(valeur(ligne) || DEFAUTS[p.id])); return f ? (/^https:/.test(f) ? largeur(f, 400) : reduite(f)) : null; };

const PAGES_EN = 'site:page:en:';
/** Index et pages en ligne (anglais, valeurs comprises) en deux requêtes, au lieu d'une lecture par page. */
async function lireListe(base) {
  const [ligneIndex, lignes] = await Promise.all([base.lire(cle.index), base.lireTout(PAGES_EN)]);
  const index = await lireIndex(async () => ligneIndex?.value ?? null);
  return { index, ligneIndex, maj: new Map(lignes.map(l => [l.key.slice(PAGES_EN.length), l])) };
}

async function liste(base, purger, qui) {
  const [lu, brouillons] = await Promise.all([lireListe(base), base.lister('site:brouillon:en:')]);
  /* soirées renommées avant que l'adresse suive le nom : rattrapées à l'ouverture de la liste ; relue seulement si une adresse a bougé */
  const { index, ligneIndex, maj } = (await rattraperAdresses(base, purger, qui, lu.index, lu.maj)) ? await lireListe(base) : lu;
  /* brouillon enregistré mais pas publié : signalé dans la liste pour ne pas l'oublier */
  const enAttente = new Set(brouillons.map(l => l.key.slice('site:brouillon:en:'.length)));
  const liens = parents(index, maj);
  const pages = [...index, COMMUN].map(p => ({ id: p.id, modele: p.modele, chemin: p.chemin, titre: p.titre, statut: p.statut, brouillon: enAttente.has(p.id), maj: maj.get(p.id)?.updated_at ?? null, par: maj.get(p.id)?.updated_by ?? null, photo: photoDe(p, maj.get(p.id)), ...liens.get(p.id) }));
  return json(200, { pages, versionIndex: ligneIndex?.updated_at ?? null });
}

async function page(base, id, langue) {
  const p = await trouver(base, id);
  if (!p || !MODELES[p.modele]) return json(404, { erreur: 'introuvable' });
  const [brouillon, publie, ligneIndex, index] = await Promise.all([base.lire(cle.brouillon(langue, id)), base.lire(cle.page(langue, id)), base.lire(cle.index), lireIndex(async k => (await base.lire(k))?.value ?? null)]);
  /* adresses proposées dans les champs « lien » : les pages en ligne */
  const liens = index.filter(x => x.chemin && x.statut === 'publie').map(x => ({ chemin: x.chemin, titre: x.titre }));
  const b = valeur(brouillon), pub = valeur(publie);
  const source = b ? 'brouillon' : pub ? 'publie' : 'defaut';
  /* choix proposés dans les champs « ref » : le répertoire de Commun (version en ligne) */
  const c = valeur(await base.lire(cle.page(langue, 'commun'))) || DEFAUTS.commun || {};
  const references = Object.fromEntries(['lieux', 'artistes'].map(k => [k, (Array.isArray(c[k]) ? c[k] : []).filter(x => x && x.id).map(x => ({ id: x.id, nom: x.nom || x.id, info: x.ville || x.role || '' }))]));
  /* pages citées par les champs « ref » de page (une seule saisie : la page citée garde ses infos) */
  for (const m of ['festival', 'voyage', 'evenement']) references['pages_' + m] = index.filter(x => x.modele === m && x.statut !== 'archive').map(x => ({ id: x.id, nom: x.titre || x.id, info: x.chemin }));
  const schema = MODELES[p.modele].schema;
  return json(200, {
    page: p, schema, source, retablissable: !!(pub || DEFAUTS[id]), contenu: completer(schema, avecNotif(p, sansBase(b) || pub || DEFAUTS[id] || {})),
    ...(depasse(b, publie) ? { depasse: true, publiePar: publie?.updated_by ?? null } : {}),
    versions: { brouillon: brouillon?.updated_at ?? null, publie: publie?.updated_at ?? null }, versionIndex: ligneIndex?.updated_at ?? null, liens, references,
  });
}

async function purgerSansEchec(purger, tags) {
  try { return (await purger(tags)) !== false; } catch { return false; }
}

/* un brouillon retient la version en ligne qu'il avait sous les yeux : publiée depuis par quelqu'un d'autre, il l'effacerait */
const sansBase = c => { if (!c || typeof c !== 'object' || !('_publie' in c)) return c; const { _publie, ...r } = c; return r; };
const depasse = (b, publie) => !!b && '_publie' in b && (b._publie ?? null) !== (publie?.updated_at ?? null);

const conflit = c => json(409, { erreur: 'conflit', par: c?.updated_by ?? null, maj: c?.updated_at ?? null });

/** Le brouillon a-t-il changé depuis que l'éditeur l'a ouvert ? (autre éditeur) — vérifié avant de le supprimer. */
async function brouillonChange(base, langue, id, corps) {
  if (!('versionBrouillon' in corps)) return null;
  const l = await base.lire(garde(cle.brouillon(langue, id)));
  return l && (l.updated_at ?? null) !== (corps.versionBrouillon ?? null) ? l : null;
}

async function enregistrer(base, purger, qui, corps) {
  const { action, id, langue, version } = corps;
  let contenu = sansBase(corps.contenu);
  const p = await trouver(base, id);
  if (!p || !MODELES[p.modele]) return json(404, { erreur: 'introuvable' });
  if (!contenu || typeof contenu !== 'object' || Array.isArray(contenu)) return json(400, { erreur: 'contenu', erreurs: [] });
  /* le pixel ne se règle que dans Réglages › Meta : un brouillon ou une ancienne version de Commun n'y touche pas */
  if (id === 'commun') contenu = { ...contenu, meta: (await lirePixel(base)).contenu };
  const schema = MODELES[p.modele].schema;
  const v = valider(schema, contenu);
  if (!v.ok) return json(400, { erreur: 'validation', erreurs: v.erreurs });
  const k = garde(action === 'publier' ? cle.page(langue, id) : cle.brouillon(langue, id));
  if (action === 'publier') { const autre = await brouillonChange(base, langue, id, corps); if (autre) return conflit(autre); }
  if (action === 'publier' && corps.depasse !== true) {
    const [b, pub] = await Promise.all([base.lire(garde(cle.brouillon(langue, id))), base.lire(k)]);
    if (depasse(valeur(b), pub)) return json(409, { erreur: 'conflit', depasse: true, par: pub?.updated_by ?? null, maj: pub?.updated_at ?? null });
  }
  /* voyage en vente : sa page de réservation passe en ligne d'abord, sinon « Book » mènerait dans le vide */
  if (action === 'publier') { const refus = await publierReservation(base, purger, qui, p, contenu, langue); if (refus) return refus; }
  const avant = action === 'publier' ? await base.lire(k) : null;
  const texte = JSON.stringify(completer(schema, contenu));
  /* sans versionPublie (brouillon déjà dépassé) : il garde la version qu'il avait sous les yeux, l'avertissement revient à la publication */
  const b0 = action === 'brouillon' && !('versionPublie' in corps) ? valeur(await base.lire(k)) : null;
  const sur = action !== 'brouillon' ? undefined : 'versionPublie' in corps ? corps.versionPublie ?? null : b0 && '_publie' in b0 ? b0._publie : undefined;
  const aEcrire = sur === undefined ? texte : JSON.stringify({ ...JSON.parse(texte), _publie: sur });
  const r = await base.ecrire(k, aEcrire, { version: version ?? null, qui });
  if (r.conflit) return conflit(r.conflit);
  if (action === 'brouillon') return json(200, { ok: true, version: r.version });
  /* republier le même contenu ne pousse pas une version identique dans l'historique */
  if (!avant || JSON.stringify(valeur(avant)) !== texte) await garderVersion(base, cle.historique(langue, id), avant ? { contenu: valeur(avant), le: avant.updated_at, par: avant.updated_by } : { contenu: DEFAUTS[id] || null, le: null, par: null }, qui);
  await base.supprimer(garde(cle.brouillon(langue, id)));
  const enLigne = id !== 'commun' && p.statut !== 'publie';
  const titre = nomPublie(p, langue, contenu);
  /* soirée en ligne renommée : son adresse suit le nouveau nom (l'ancienne redirige) */
  /* l'ancien nom est celui que l'adresse porte encore : nom publié avant, ou nom d'origine (un nom changé avant que
     l'adresse suive le nom est rattrapé à la publication suivante, même sans nouveau changement de nom) */
  const nouveauNom = typeof contenu.nom === 'string' ? contenu.nom.trim() : '';
  const seg = typeof p.chemin === 'string' ? p.chemin.split('/').pop() : '';
  const ancienNom = [avant ? valeur(avant)?.nom : null, DEFAUTS[id]?.nom].map(x => String(x || '').trim())
    .find(x => x && x !== nouveauNom && porte(seg, x) && !porte(seg, nouveauNom)) || '';
  const renomme = p.modele === 'evenement' && langue === 'en' && !enLigne && ancienNom && nouveauNom ? { ancienNom, nouveauNom } : null;
  let chemin = p.chemin;
  if (enLigne || titre || renomme) chemin = (await majIndex(base, qui, id, titre, renomme)) || chemin;
  /* page reprise ailleurs (destination, voyage, soirée, commun) ou nouvelle page : tout le site ; sinon la page seule */
  const purge = await purgerSansEchec(purger, [id === 'commun' || enLigne || ['festival', 'voyage', 'evenement'].includes(p.modele) ? 'site' : `page-${id}`]);
  /* version de l'index après publication : l'archivage ou le changement d'adresse qui suit n'est pas pris pour un conflit */
  return json(200, { ok: true, version: r.version, purge, chemin, versionIndex: (await base.lire(cle.index))?.updated_at ?? null });
}

async function publierReservation(base, purger, qui, p, contenu, langue) {
  const lien = p.modele === 'voyage' && contenu.statut === 'en_vente' ? contenu.tarifs?.reservation?.page : null;
  if (typeof lien !== 'string' || !lien) return null;
  const { index } = await indexAvecVersion(base), r = index.find(x => x.modele === 'reservation' && x.statut === 'brouillon' && normaliser(x.chemin) === normaliser(lien));
  if (!r) return null;
  const b = await base.lire(cle.brouillon(langue, r.id));
  const rep = b && await enregistrer(base, purger, qui, { action: 'publier', id: r.id, langue, contenu: valeur(b), version: null, versionBrouillon: b.updated_at });
  if (rep && rep.status === 200) return null;
  return json(400, { erreur: 'validation', erreurs: [{ champ: 'tarifs.reservation.page', code: 'reservation', message: { fr: 'la page de réservation a un champ à corriger : ouvrez-la d’abord', en: 'the booking page has a field to fix: open it first' } }] });
}

/** Ajoute la version remplacée en tête de l'historique (10 au plus). Un échec n'empêche pas la publication. */
async function garderVersion(base, cleHistorique, v, qui) {
  if (!v.contenu) return;
  const k = garde(cleHistorique);
  for (let essai = 0; essai < 2; essai++) {
    try {
      const l = await base.lire(k);
      const liste = [v, ...(valeur(l) || [])].slice(0, VERSIONS_MAX);
      const r = await base.ecrire(k, JSON.stringify(liste), { version: l?.updated_at ?? null, qui });
      if (!r.conflit) return;
    } catch (e) { console.error('historique :', e.message); return; }
  }
}

async function historique(base, id, langue) {
  if (!(await trouver(base, id))) return json(404, { erreur: 'introuvable' });
  const l = valeur(await base.lire(cle.historique(langue, id))) || [];
  return json(200, { versions: l.map((v, n) => ({ n, le: v.le, par: v.par, titre: typeof v.contenu?.titre === 'string' ? v.contenu.titre : null })) });
}

/** Remet la version n de l'historique dans le brouillon (la page en ligne ne change pas). */
async function restaurer(base, qui, corps) {
  const { id, langue, n, version, le } = corps;
  const p = await trouver(base, id);
  if (!p || !MODELES[p.modele]) return json(404, { erreur: 'introuvable' });
  const v = (valeur(await base.lire(cle.historique(langue, id))) || [])[Number(n)];
  if (!Number.isInteger(Number(n)) || !v?.contenu) return json(404, { erreur: 'introuvable' });
  /* « le » absent : ancien appel ; présent, même à null (version d'origine) : doit correspondre */
  if ('le' in corps && String(v.le ?? null) !== String(le ?? null)) return json(409, { erreur: 'historique_change' });
  const r = await base.ecrire(garde(cle.brouillon(langue, id)), JSON.stringify(completer(MODELES[p.modele].schema, v.contenu)), { version: version ?? null, qui });
  if (r.conflit) return conflit(r.conflit);
  return json(200, { ok: true, version: r.version });
}

async function creer(base, qui, { modele, titre, chemin, depuis, parent, versionIndex }, langue) {
  if (!CREABLES.includes(modele)) return json(400, { erreur: 'modele' });
  const nom = typeof titre === 'string' ? titre.trim() : '';
  if (!nom || nom.length > 120) return json(400, { erreur: 'titre' });
  const { index } = await indexAvecVersion(base);
  const raison = cheminRefuse(chemin, index);
  if (raison) return json(400, { erreur: 'chemin', raison });
  let contenu = {};
  if (depuis) {
    const source = index.find(p => p.id === depuis);
    if (!source || source.modele !== modele) return json(400, { erreur: 'depuis' });
    const [b, pub] = await Promise.all([base.lire(cle.brouillon(langue, depuis)), base.lire(cle.page(langue, depuis))]);
    contenu = sansBase(valeur(b)) || valeur(pub) || DEFAUTS[depuis] || {};
    /* la copie ne reprend ni le référencement de l'original ni son code statistiques */
    contenu = { ...contenu, seo_titre: '', seo_description: '' };
  }
  /* soirée créée sous sa destination : le lien « Destination parente » la range dans le programme */
  const dest = modele === 'evenement' && typeof parent === 'string' ? index.find(p => p.id === parent && p.modele === 'festival') : null;
  if (dest) contenu = { ...contenu, festival: { nom: dest.titre || dest.id, lien: dest.chemin } };
  const racine = chemin.slice(1).replace(/^events\//, '').replace(/\//g, '-').slice(0, 60);
  const ids = new Set([...index.map(p => p.id), 'commun']);
  let id = racine, n = 2;
  while (ids.has(id)) id = `${racine}-${n++}`;
  if (depuis && 'slug' in contenu) contenu.slug = id.slice(0, 40);
  const entree = { id, modele, chemin, titre: nom, statut: 'brouillon' };
  const r = await base.ecrire(garde(cle.index), JSON.stringify([...index, entree]), { version: versionIndex ?? null, qui });
  if (r.conflit) return conflit(r.conflit);
  const b = await base.ecrire(garde(cle.brouillon(langue, id)), JSON.stringify(completer(MODELES[modele].schema, contenu)), { version: null, qui });
  if (b.conflit) await base.ecrire(garde(cle.brouillon(langue, id)), JSON.stringify(completer(MODELES[modele].schema, contenu)), { version: b.conflit.updated_at, qui });
  return json(200, { ok: true, id, versionIndex: r.version });
}

/** Nom d'une soirée publiée (version anglaise) quand il diffère de son nom dans l'index ; sinon null. */
function nomPublie(p, langue, contenu) {
  const nom = p.modele === 'evenement' && langue === 'en' && typeof contenu.nom === 'string' ? contenu.nom.trim() : '';
  return nom && nom !== p.titre ? nom.slice(0, 120) : null;
}

/** Adresse tirée d'un titre (comme à la création d'une page). */
const vers = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

/** Deux soirées du même nom ont leur date dans l'adresse (« …-brunch-day-party-june-6 ») : « -june-6 », sinon ''. */
const DATE_ADRESSE = /-(?:january|february|march|april|may|june|july|august|september|october|november|december)-\d{1,2}$/;
const suffixeDate = (seg, nom) => { const d = DATE_ADRESSE.exec(seg)?.[0] || ''; return d && nom && seg.slice(0, -d.length).endsWith(nom) ? d : ''; };
/** L'adresse porte ce nom (avec ou sans sa date). */
const porte = (seg, nom) => { const v = vers(nom); return !!v && (seg.endsWith(v) || !!suffixeDate(seg, v)); };

/** Nouvelle adresse d'une soirée renommée : le nom remplace l'ancien à la fin de l'adresse (sinon après le préfixe
 *  de la ville, ex. « dc- »), avec -2, -3… si elle est prise ; null si l'adresse n'est pas une adresse de soirée. */
function adresseRenommee(p, { ancienNom, nouveauNom }, index) {
  if (typeof p.chemin !== 'string' || !p.chemin.startsWith('/events/')) return null;
  const seg = p.chemin.slice('/events/'.length), a = vers(ancienNom), n = vers(nouveauNom);
  if (!n) return null;
  const suffixe = suffixeDate(seg, a), corps = suffixe ? seg.slice(0, -suffixe.length) : seg;
  const prefixe = a && corps.endsWith(a) ? corps.slice(0, corps.length - a.length) : (seg.includes('-') ? seg.slice(0, seg.indexOf('-') + 1) : '');
  const racine = '/events/' + prefixe + n + suffixe;
  const autres = index.filter(x => x.id !== p.id);
  for (let i = 1; i < 50; i++) {
    const c = i === 1 ? racine : `${racine}-${i}`;
    const raison = cheminRefuse(c, autres);
    if (!raison) return c;
    if (raison !== 'pris') return null;
  }
  return null;
}

/** Entrée d'index déplacée à une nouvelle adresse : l'ancienne rejoint les adresses qui redirigent. */
function deplacer(p, chemin) {
  if (!chemin || chemin === p.chemin) return p;
  const anciens = [...new Set([...(p.anciens || []), p.chemin].filter(c => c && normaliser(c) !== normaliser(chemin)))];
  return { ...p, chemin, anciens };
}

/** Page publiée : passe « publie » dans l'index et, pour une soirée renommée, prend son nouveau nom et sa nouvelle
 *  adresse (deux essais en cas d'écriture concurrente). Rend l'adresse de la page. */
async function majIndex(base, qui, id, titre, renomme = null) {
  for (let essai = 0; essai < 2; essai++) {
    const { index, version } = await indexAvecVersion(base);
    const p = index.find(x => x.id === id);
    if (!p) return null;
    const chemin = renomme ? adresseRenommee(p, renomme, index) : null;
    if (p.statut === 'publie' && (!titre || p.titre === titre) && (!chemin || chemin === p.chemin)) return p.chemin;
    const maj = deplacer({ ...p, statut: 'publie', ...(titre ? { titre } : {}) }, chemin);
    const r = await base.ecrire(garde(cle.index), JSON.stringify(index.map(x => (x.id === id ? maj : x))), { version, qui });
    if (!r.conflit) return maj.chemin;
  }
  throw new Error('index modifié pendant la publication');
}

/** Change à la main l'adresse d'une page (fiche de la page) ; l'ancienne redirige vers la nouvelle. */
async function changerAdresse(base, purger, qui, { id, chemin, versionIndex }) {
  const { index } = await indexAvecVersion(base);
  const p = index.find(x => x.id === id);
  if (!p) return json(404, { erreur: 'introuvable' });
  if (typeof p.chemin !== 'string' || p.chemin === '/' || STATIQUES.includes(p.chemin)) return json(400, { erreur: 'chemin', raison: 'fixe' });
  if (typeof chemin !== 'string') return json(400, { erreur: 'chemin', raison: 'format' });
  if (chemin === p.chemin) return json(200, { ok: true, chemin, versionIndex: versionIndex ?? null });
  const raison = cheminRefuse(chemin, index.filter(x => x.id !== id));
  if (raison) return json(400, { erreur: 'chemin', raison });
  const r = await base.ecrire(garde(cle.index), JSON.stringify(index.map(x => (x.id === id ? deplacer(x, chemin) : x))), { version: versionIndex ?? null, qui });
  if (r.conflit) return conflit(r.conflit);
  const purge = await purgerSansEchec(purger, ['site']);
  return json(200, { ok: true, chemin, versionIndex: r.version, purge });
}

const idBillet = x => (x && typeof x.billet_id === 'string' && x.billet_id ? x.billet_id : '');
/** Billets vendus par une page destination : soirées du programme (et leurs autres billets), packages. */
function billetsDeDestination(c) {
  const evs = Array.isArray(c?.evenements) ? c.evenements : [];
  return [idBillet(c), ...evs.flatMap(ev => [idBillet(ev), ...(Array.isArray(ev?.autres_billets) ? ev.autres_billets.map(idBillet) : [])]),
    ...(Array.isArray(c?.packages?.liste) ? c.packages.liste.map(idBillet) : [])].filter(Boolean);
}

/** Rangement des billets pour l'écran Billets : billet → destination (page festival qui le vend, ou parent de la page soirée). */
async function rangementBillets(base) {
  const { index, maj } = await lireListe(base);
  const lire = async p => valeur(maj.get(p.id)) || DEFAUTS[p.id] || {};
  const festivals = index.filter(p => p.modele === 'festival' && p.statut !== 'archive');
  const evenements = index.filter(p => p.modele === 'evenement');
  const [contenus, evs] = await Promise.all([Promise.all(festivals.map(lire)), Promise.all(evenements.map(lire))]);
  /* page soirée : sa destination est la page festival vers laquelle pointe son lien « festival » */
  const parChemin = new Map(festivals.flatMap(p => [p.chemin, ...(p.anciens || [])].filter(Boolean).map(c => [normaliser(c), p.id])));
  const rangement = {};
  festivals.forEach((p, i) => { for (const b of billetsDeDestination(contenus[i])) rangement[b] ??= p.id; });
  evenements.forEach((p, i) => {
    const b = idBillet(evs[i]);
    const lien = evs[i]?.festival?.lien;
    const dest = typeof lien === 'string' && lien ? parChemin.get(normaliser(lien.replace(SITE, ''))) : null;
    if (b && dest) rangement[b] ??= dest;
  });
  return { rangement, destinations: festivals.map(p => ({ id: p.id, titre: p.titre || p.id, chemin: p.chemin || null })) };
}

async function lireBillets(base) {
  const [l, r] = await Promise.all([base.lire(CLE_BILLETS), rangementBillets(base).catch(err => { console.error('rangement des billets', err); return { rangement: {}, destinations: [] }; })]);
  const v = valeur(l);
  return json(200, { schema: SCHEMA_BILLETS, contenu: completer(SCHEMA_BILLETS, { billets: Array.isArray(v) ? v : [] }), version: l?.updated_at ?? null, ...r });
}

/** Donne un code stable (tier_N) aux paliers qui n'en ont pas ; N n'est jamais réutilisé pour un même billet. */
function numeroterPaliers(billets, precedents) {
  const avant = new Map((Array.isArray(precedents) ? precedents : []).map(b => [b?.id, b]));
  const num = id => Number(/^tier_(\d+)$/.exec(id || '')?.[1] || 0);
  const sortie = [];
  for (const b of billets) {
    const connus = [...(b.paliers || []), ...((avant.get(b.id)?.paliers) || [])].map(p => num(p?.id));
    let prochain = Math.max(0, ...connus) + 1;
    const paliers = (b.paliers || []).map(p => (p.id ? p : { ...p, id: `tier_${prochain++}` }));
    if (new Set(paliers.map(p => p.id)).size !== paliers.length) return null;
    sortie.push({ ...b, paliers });
  }
  return sortie;
}

/** Soirées d'un pass : billets d'une seule soirée existants (code ou enregistrés ensemble), jamais un autre pass. */
function erreursPass(billets) {
  const simples = new Set(catalogue.listTicketDefinitions().filter(d => !String(d.id).startsWith('site_') && !(d.includedEventIds || []).length).map(d => d.id));
  for (const b of billets) if (b && !(Array.isArray(b.inclut) && b.inclut.length)) simples.add(b.id);
  return billets.flatMap((b, i) => {
    const ids = Array.isArray(b?.inclut) ? b.inclut.map(x => x?.billet) : [];
    if (!ids.length) return [];
    return ids.length < 2 || ids.some(id => !simples.has(id) || id === b.id)
      ? [{ champ: `billets[${i}].inclut`, code: 'pass', message: { fr: 'au moins deux billets d’une seule soirée existants', en: 'at least two existing single-party tickets' } }] : [];
  });
}

/** Billet déjà vendu : le supprimer ou changer son nom perdrait ses ventes (places, liste des acheteurs, scan). Il se désactive. */
async function erreursVendus(base, avant, billets) {
  const nomDe = b => String(b?.nom || '').trim();
  const touches = avant.filter(b => b && b.id).map(b => ({ b, i: billets.findIndex(x => x.id === b.id) })).filter(({ b, i }) => i < 0 || nomDe(billets[i]) !== nomDe(b));
  const vendus = await Promise.all(touches.map(({ b }) => base.vendu({ id: b.id, nom: nomDe(b) })));
  return touches.filter((_, n) => vendus[n]).map(({ b, i }) => (i < 0
    ? { champ: 'billets', code: 'vendu', message: { fr: `« ${nomDe(b)} » a déjà été vendu : il ne se supprime pas. Remettez-le, puis éteignez « actif » pour arrêter la vente`, en: `“${nomDe(b)}” has been sold: it can’t be deleted. Put it back, then turn off “active” to stop selling` } }
    : { champ: `billets[${i}].nom`, code: 'vendu', message: { fr: `déjà vendu sous le nom « ${nomDe(b)} » : gardez ce nom ici, le nom montré au public se change sur la page`, en: `already sold as “${nomDe(b)}”: keep this name here, the public name is changed on the page` } }));
}

async function enregistrerBillets(base, qui, { contenu, version }) {
  const c = contenu && typeof contenu === 'object' ? contenu : {};
  const v = valider(SCHEMA_BILLETS, c);
  const erreurs = [...v.erreurs];
  const avant = v.ok ? valeur(await base.lire(CLE_BILLETS)) : null;
  const billets = v.ok ? numeroterPaliers(c.billets || [], avant) : null;
  if (v.ok && !billets) erreurs.push({ champ: 'billets', code: 'palier', message: { fr: 'code de palier en double', en: 'duplicate tier code' } });
  if (billets) billets.forEach((b, i) => {
    if (!billetsSite.versCatalogue(b)) erreurs.push({ champ: `billets[${i}].paliers`, code: 'palier', message: { fr: 'prix positif et places en nombre entier', en: 'positive price and whole number of seats' } });
  });
  const nomsCode = new Set(catalogue.listTicketDefinitions().filter(d => !String(d.id).startsWith('site_')).map(d => String(d.name).trim().toLowerCase()));
  (c.billets || []).forEach((b, i) => {
    if (nomsCode.has(String(b?.nom || '').trim().toLowerCase())) erreurs.push({ champ: `billets[${i}].nom`, code: 'nom', message: { fr: 'nom déjà utilisé par un billet existant', en: 'name already used by an existing ticket' } });
  });
  erreurs.push(...erreursPass(c.billets || []));
  if (!erreurs.length) erreurs.push(...await erreursVendus(base, Array.isArray(avant) ? avant : [], billets));
  if (erreurs.length) return json(400, { erreur: 'validation', erreurs });
  const r = await base.ecrire(garde(CLE_BILLETS), JSON.stringify(billets), { version: version ?? null, qui });
  if (r.conflit) return conflit(r.conflit);
  return json(200, { ok: true, version: r.version });
}

async function archiver(base, purger, qui, { id, versionIndex }) {
  if (PROTEGEES.has(id)) return json(400, { erreur: 'protegee' });
  const index = await lireIndex(async k => (await base.lire(k))?.value ?? null);
  if (!index.some(p => p.id === id)) return json(404, { erreur: 'introuvable' });
  const nouveau = index.map(p => (p.id === id ? { ...p, statut: 'archive' } : p));
  const r = await base.ecrire(garde(cle.index), JSON.stringify(nouveau), { version: versionIndex ?? null, qui });
  if (r.conflit) return conflit(r.conflit);
  const purge = await purgerSansEchec(purger, ['site']);
  return json(200, { ok: true, version: r.version, purge });
}

/* Pixel Meta et bandeau cookies : réglés dans Réglages › Meta, gardés dans le bloc « meta » de Commun, lu par toutes les pages. */
const PIXEL = { schema: MODELES.commun.schema.find(c => c.cle === 'meta').champs, dansCommun: true };
const cleCommun = () => cle.page('en', 'commun');
async function lirePixel(base) {
  const ligne = await base.lire(cleCommun()), commun = valeur(ligne) || DEFAUTS.commun || {}, contenu = completer(PIXEL.schema, commun.meta || {});
  return { ligne, commun, contenu, version: empreinte(contenu) };
}
const empreinte = o => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);
/** Change seulement le bloc « meta » de la version en ligne : un brouillon de Commun en attente n'est ni publié ni perdu. */
async function ecrirePixel(base, purger, qui, contenu, version) {
  const p = await lirePixel(base), nouveau = completer(PIXEL.schema, contenu);
  if (version !== p.version) return conflit(p.ligne);
  const k = garde(cleCommun());
  const e = await base.ecrire(k, JSON.stringify({ ...p.commun, meta: nouveau }), { version: p.ligne?.updated_at ?? null, qui });
  if (e.conflit) return conflit(e.conflit);
  if (empreinte(nouveau) !== p.version) await garderVersion(base, cleHistoriqueReglage('meta'), { contenu: p.contenu, le: p.ligne?.updated_at ?? null, par: p.ligne?.updated_by ?? null }, qui);
  return json(200, { ok: true, version: empreinte(nouveau), purge: await purgerSansEchec(purger, ['site']) });
}

const reglage = nom => (nom === 'meta' ? PIXEL : typeof nom === 'string' && Object.hasOwn(REGLAGES, nom) ? REGLAGES[nom] : null);
const cleHistoriqueReglage = nom => `site:historique:reglage:${nom}`;

/** Réglage (séjours, e-mails…) : schéma, contenu enregistré ou valeurs du code, version.
 *  Avec `n` : le contenu de la version n de l'historique, pour la remettre dans le formulaire (rien n'est écrit). */
async function lireReglageAdmin(base, nom, n = null, le = null) {
  const r = reglage(nom);
  if (!r) return json(400, { erreur: 'reglage' });
  const pixel = r.dansCommun ? await lirePixel(base) : null, l = pixel ? { updated_at: pixel.version } : await base.lire(r.cle);
  if (n !== null) {
    const h = (valeur(await base.lire(cleHistoriqueReglage(nom))) || [])[Number(n)];
    if (!/^\d+$/.test(n) || !h?.contenu) return json(404, { erreur: 'introuvable' });
    /* la liste affichée a pu se décaler (enregistrement depuis) : la date dit si c'est bien la version choisie */
    if (le !== null && String(h.le) !== le) return json(409, { erreur: 'historique_change' });
    return json(200, { schema: r.schema, contenu: completer(r.schema, h.contenu), version: l?.updated_at ?? null });
  }
  if (pixel) return json(200, { schema: r.schema, contenu: pixel.contenu, version: pixel.version });
  const v = valeur(l);
  /* codes promo : nombre de paiements par code (une clé par paiement, écrite par le webhook) */
  const usages = r.usages ? promo.usagesParCode((await base.lister(r.usages)).map(x => x.key)) : undefined;
  return json(200, { schema: r.schema, contenu: completer(r.schema, v && typeof v === 'object' ? enrichi(r, v) : r.defauts()), version: l?.updated_at ?? null, usages });
}

async function historiqueReglage(base, nom) {
  if (!reglage(nom)) return json(400, { erreur: 'reglage' });
  const l = valeur(await base.lire(cleHistoriqueReglage(nom))) || [];
  return json(200, { versions: l.map((v, n) => ({ n, le: v.le, par: v.par, titre: null })) });
}

/** Champs absents = valeurs par défaut : premier niveau (fusionner: true), ou en profondeur comme à l'envoi (emails). */
function enrichi(r, v, ecrit) {
  if (typeof r.fusionner !== 'function') return r.fusionner ? { ...r.defauts(), ...v } : v;
  return ecrit ? { ...r.fusionner(null), ...v } : r.fusionner(v); /* à l'écriture, un champ vidé reste vide : il est vérifié */
}

/** Séjour déjà réservé : retiré ou recodé, ses clients ne pourraient plus payer leur solde. Il se masque. */
async function erreursSejoursReserves(base, avant, apres) {
  const codes = new Set((apres.sejours || []).map(s => s.code)), partis = (avant?.sejours || []).filter(s => s?.code && !codes.has(s.code) && !trips.DEFAUTS_SEJOURS.some(d => d.code === s.code));
  const reserves = await Promise.all(partis.map(s => base.reserve(s.code)));
  return partis.filter((_, i) => reserves[i]).map(s => ({ champ: 'sejours', code: 'reserve', message: { fr: `« ${s.nom || s.code} » (${s.code}) a des réservations : il ne se supprime pas et son code ne change pas. Remettez-le, puis masquez-le`, en: `“${s.nom || s.code}” (${s.code}) has bookings: it can’t be removed and its code can’t change. Put it back, then hide it` } }));
}

async function enregistrerReglage(base, purger, qui, { nom, contenu, version }) {
  const r = reglage(nom);
  if (!r) return json(400, { erreur: 'reglage' });
  const brut = contenu && typeof contenu === 'object' && !Array.isArray(contenu) ? contenu : {};
  const c = enrichi(r, brut, true); /* réglage enrichi au fil du temps : champ absent = sa valeur par défaut */
  const v = valider(r.schema, c);
  const erreurs = [...v.erreurs, ...(v.ok && r.erreurs ? r.erreurs(c) : [])];
  if (!erreurs.length && nom === 'sejours') erreurs.push(...await erreursSejoursReserves(base, valeur(await base.lire(r.cle)), c));
  if (erreurs.length) return json(400, { erreur: 'validation', erreurs });
  if (r.dansCommun) return await ecrirePixel(base, purger, qui, c, version);
  const avant = await base.lire(r.cle);
  const e = await base.ecrire(garde(r.cle), JSON.stringify(c), { version: version ?? null, qui });
  if (e.conflit) return conflit(e.conflit);
  const ancien = valeur(avant);
  if (JSON.stringify(ancien) !== JSON.stringify(c)) await garderVersion(base, cleHistoriqueReglage(nom), ancien && typeof ancien === 'object' ? { contenu: ancien, le: avant.updated_at, par: avant.updated_by } : { contenu: r.defauts(), le: null, par: null }, qui);
  const purge = r.purge ? await purgerSansEchec(purger, r.purge) : null;
  return json(200, { ok: true, version: e.version, purge });
}

/** Jeton de l'API Conversions de Meta (Réglages › Meta) : écrit seulement. La lecture dit s'il existe, jamais sa valeur. */
const CLE_META = 'site:secret:meta-capi';
const JETON_META = /^[A-Za-z0-9_-]{20,500}$/;
async function lireJetonMeta(base) {
  const l = await base.lire(CLE_META);
  return json(200, l ? { enregistre: true, le: l.updated_at, par: l.updated_by } : { enregistre: false });
}
async function ecrireJetonMeta(base, qui, { jeton }) {
  if (typeof jeton !== 'string') return json(400, { erreur: 'jeton' });
  const j = jeton.trim();
  if (!j) { await base.supprimer(CLE_META); return json(200, { ok: true, enregistre: false }); }
  if (!JETON_META.test(j)) return json(400, { erreur: 'jeton' });
  const avant = await base.lire(CLE_META);
  const e = await base.ecrire(CLE_META, JSON.stringify({ jeton: j }), { version: avant?.updated_at ?? null, qui });
  if (e.conflit) return json(409, { erreur: 'conflit' });
  return json(200, { ok: true, enregistre: true });
}

/** Comptes : ceux de l'environnement (propriétaires, non modifiables ici) puis les comptes stockés, sans empreinte. */
async function listeComptes(base) {
  const ligne = await base.lire(comptes.CLE);
  const env = comptes.comptesEnv().map(c => ({ nom: c.nom, role: 'proprietaire', env: true }));
  const l = comptes.analyser(ligne?.value).map(({ nom, role, actif, cree, par, depuis }) => ({ nom, role, actif: actif !== false, cree, par, depuis }));
  return json(200, { comptes: [...env, ...l], version: ligne?.updated_at ?? null });
}

/** Crée ou modifie un compte (rôle, actif, mot de passe) ; on ne peut ni se retirer ses droits ni se supprimer. */
async function ecrireCompte(base, admin, corps, supprimer = false) {
  const nom = String(corps.nom || '').trim();
  if (!comptes.FORMAT_NOM.test(nom)) return json(400, { erreur: 'nom' });
  const ligne = await base.lire(comptes.CLE);
  const l = comptes.analyser(ligne?.value);
  const i = l.findIndex(c => comptes.memeNom(c.nom, nom));
  const soi = admin.src === 'compte' && comptes.memeNom(admin.username, nom);
  let nouvelle;
  if (supprimer) {
    if (soi) return json(400, { erreur: 'soi' });
    if (i < 0) return json(404, { erreur: 'introuvable' });
    nouvelle = l.filter((_, j) => j !== i);
  } else {
    if (!comptes.ROLES.includes(corps.role)) return json(400, { erreur: 'role' });
    if (comptes.comptesEnv().some(c => comptes.memeNom(c.nom, nom)) || (corps.nouveau && i >= 0)) return json(400, { erreur: 'pris' });
    /* rogné comme à la connexion (authentifier) : sinon un espace collé rendrait le compte inutilisable */
    const mdp = String(corps.mdp ?? '').trim() || null;
    if ((i < 0 && !mdp) || (mdp && (mdp.length < comptes.MDP_MIN || mdp.length > comptes.MDP_MAX))) return json(400, { erreur: 'mdp' });
    const actif = corps.actif !== false;
    if (soi && (corps.role !== admin.role || !actif)) return json(400, { erreur: 'soi' });
    const maintenant = new Date().toISOString();
    const avant = i >= 0 ? l[i] : { nom, cree: maintenant, par: admin.username };
    const change = !!mdp || avant.role !== corps.role || (avant.actif !== false) !== actif;
    const c = { ...avant, role: corps.role, actif, ...(mdp ? { hash: comptes.hacher(mdp) } : {}), ...(i < 0 || change ? { depuis: maintenant } : {}) };
    nouvelle = i >= 0 ? l.map((x, j) => (j === i ? c : x)) : [...l, c];
  }
  const r = await base.ecrire(garde(comptes.CLE), JSON.stringify(nouvelle), { version: corps.version ?? null, qui: admin.username });
  comptes.viderCache();
  if (r.conflit) return conflit(r.conflit);
  /* compte parti ou tout neuf : aucune double vérification d'un ancien compte du même nom */
  if (supprimer || i < 0) await base.supprimer(garde(comptes.cle2fa(nom)));
  return json(200, { ok: true, version: r.version });
}

/** Remplace chaque texte égal à un ancien texte du dépôt par le texte actuel ; rend le contenu et le nombre de textes changés. */
export function reprendreTextes(v, paires) {
  /* comparaison sans tenir compte de la façon dont les accents sont enregistrés (ã composé ou décomposé) */
  if (typeof v === 'string') { const k = v.normalize('NFC'); return paires.has(k) ? { contenu: paires.get(k), n: 1 } : { contenu: v, n: 0 }; }
  if (!v || typeof v !== 'object') return { contenu: v, n: 0 };
  let n = 0;
  const sortie = Array.isArray(v) ? [] : {};
  for (const [k, x] of Object.entries(v)) { const r = reprendreTextes(x, paires); sortie[k] = r.contenu; n += r.n; }
  return { contenu: sortie, n };
}

/** Pages publiées et brouillons (anglais) restés à un ancien texte du dépôt : aperçu (GET) ou mise à jour (POST).
    Les textes écrits dans l'admin et les réglages ne changent pas ; la version publiée remplacée va dans l'historique. */
async function reprise(base, purger, qui, appliquer) {
  const index = await lireIndex(async k => (await base.lire(k))?.value ?? null);
  const pages = [];
  let textes = 0, conflits = 0;
  for (const [id, l] of Object.entries(ANCIENS)) {
    const paires = new Map(l.map(([a, n]) => [a.normalize('NFC'), n]));
    let n = 0, enLigne = null; /* page mise à jour : le brouillon qui la suivait la suit encore */
    for (const k of [cle.page('en', id), cle.brouillon('en', id)]) {
      const ligne = await base.lire(garde(k));
      const avant = valeur(ligne);
      if (!avant) continue;
      const r = reprendreTextes(avant, paires);
      if (!r.n) continue;
      if (appliquer) {
        const suit = enLigne && '_publie' in r.contenu && r.contenu._publie === enLigne.avant ? { _publie: enLigne.apres } : {};
        const e = await base.ecrire(k, JSON.stringify({ ...r.contenu, ...suit }), { version: ligne.updated_at ?? null, qui });
        if (e.conflit) { conflits++; continue; }
        if (k === cle.page('en', id)) enLigne = { avant: ligne.updated_at ?? null, apres: e.version };
        if (k === cle.page('en', id)) await garderVersion(base, cle.historique('en', id), { contenu: avant, le: ligne.updated_at, par: ligne.updated_by }, qui);
      }
      n += r.n;
    }
    if (n) { pages.push({ id, titre: id === 'commun' ? COMMUN.titre : index.find(p => p.id === id)?.titre || id, textes: n }); textes += n; }
  }
  const purge = appliquer && textes ? await purgerSansEchec(purger, ['site']) : true;
  return json(200, { ok: true, pages, textes, conflits, purge });
}

/** Admin › Pages › Links : toutes les lignes (masquées, passées, pages disparues) et les soirées proposées pour les ★. */
/** Lecteur pour les écrans qui chargent beaucoup de pages : pages en ligne lues en une requête, chaque autre clé une fois. */
async function lecteurGroupe(base) {
  const pages = new Map((await base.lireTout(PAGES_EN)).map(l => [l.key, l.value ?? null]));
  const memo = new Map();
  return k => {
    if (k.startsWith(PAGES_EN)) return Promise.resolve(pages.get(k) ?? null);
    if (!memo.has(k)) memo.set(k, base.lire(k).then(l => l?.value ?? null));
    return memo.get(k);
  };
}

async function lignesLiens(base) {
  const lire = await lecteurGroupe(base);
  const index = await lireIndex(lire);
  const [r, pages, soirees] = await Promise.all([
    chargerPage({ id: 'liens', lireReglage: lire, sansLiens: true }).catch(() => null),
    pagesLiees(lire, ['festival', 'voyage'], { index }).catch(() => ({})),
    pagesLiees(lire, ['evenement'], { index }).catch(() => ({})),
  ]);
  return json(200, liensAuto(r?.contenu || {}, pages, soirees, new Date().toISOString().slice(0, 10), { tout: true }));
}

/* ---- Écriture par les agents IA de Makena Business (rôle « agent », permission « pages » seulement) ---- */
export const QUI_AGENT = 'agent';

/** Page et contenu en ligne (ou par défaut) pour un agent : { page, contenu, version, brouillon } ou null. */
export async function lireParAgent(base, id, langue) {
  const p = await trouver(base, id);
  if (!p || !MODELES[p.modele] || id === 'commun') return null;
  const [pub, brouillon] = await Promise.all([base.lire(cle.page(langue, id)), base.lire(cle.brouillon(langue, id))]);
  const schema = MODELES[p.modele].schema;
  return { page: p, contenu: completer(schema, valeur(pub) || DEFAUTS[id] || {}), version: pub?.updated_at ?? null, brouillon: !!brouillon };
}

/** Publication directe par un agent (décision D3) ; l'historique garde la version remplacée (retour en arrière possible). */
export async function publierParAgent(base, purger, { id, langue, contenu, version }) {
  if (!comptes.autorise(QUI_AGENT, 'pages')) return json(403, { erreur: 'droits' });
  /* versionBrouillon null : un brouillon humain apparu depuis la lecture fait échouer (409), jamais effacé */
  return enregistrer(base, purger, QUI_AGENT, { action: 'publier', id, langue, contenu, version, versionBrouillon: null });
}

/** Pages en ligne (hors Commun et archives), par langue, avec leurs textes de premier niveau et leur version. */
export async function pagesPubliees(base) {
  const index = await lireIndex(async k => (await base.lire(k))?.value ?? null);
  const enLigne = index.filter(p => p.statut === 'publie' && MODELES[p.modele]);
  const pages = await Promise.all(enLigne.flatMap(p => LANGUES.map(async langue => {
    const l = await base.lire(cle.page(langue, p.id));
    const c = valeur(l) || (langue === 'en' ? DEFAUTS[p.id] : null);
    if (!c) return null;
    const textes = Object.fromEntries(Object.entries(c).filter(([, v]) => typeof v === 'string' && v.length <= 4000));
    return { id: p.id, modele: p.modele, chemin: p.chemin, langue, titre: p.titre, version: l?.updated_at ?? null, textes };
  })));
  return pages.filter(Boolean);
}

/* pièces prêtées aux gestes en lot (admin-lots.mjs) */
const outils = { json, conflit, valeur, garde, vers, cheminRefuse, indexAvecVersion, garderVersion, purgerSansEchec, enregistrerReglage };

/** Soirée renommée dont les textes citent encore l'ancien nom (page, Google, partage) : cet ancien nom, sinon undefined. */
function nomRestant(c, ancien) {
  if (!ancien || !c.nom || c.nom === ancien) return undefined;
  const textes = ['accroche', 'description', 'texte', 'photo_alt', 'seo_titre', 'seo_description'].map(k => String(c[k] || '')).join('\n').replaceAll(c.nom, '');
  return textes.includes(ancien) ? ancien : undefined;
}

/** Permission demandée par une requête de l'admin du site. */
function permission(methode, action) {
  if (action === 'moi') return null;
  if (action === 'billets') return 'billets';
  if (action === 'passages') return 'ventes'; /* chiffres de vente : propriétaire */
  if (action === 'reglage' || action === 'voyage-vente' || action === 'incidents' || action === 'meta-jeton' || action === 'vider-cache') return 'reglages';
  if (action === 'comptes' || action === 'compte' || action === 'compte-supprimer') return 'comptes';
  return 'pages';
}

/** Point d'entrée : (Request, { base, purger }) → Response JSON. */
export async function traiter(req, { base, purger }) {
  const admin = auth.requireAdmin({ headers: Object.fromEntries(req.headers) });
  if (!admin) return json(401, { erreur: 'connexion' });
  try {
    if (!(await comptes.jetonToujoursValable(admin, async k => (await base.lire(k))?.value ?? null))) return json(401, { erreur: 'connexion' });
    const peut = action => { const p = permission(req.method, action); return !p || comptes.autorise(admin.role, p); };
    if (req.method === 'GET') {
      const u = new URL(req.url);
      const langue = u.searchParams.get('langue') || 'en';
      if (!LANGUES.includes(langue)) return json(400, { erreur: 'langue' });
      const action = u.searchParams.get('action');
      if (!peut(action === 'historique' && u.searchParams.has('reglage') ? 'reglage' : action)) return json(403, { erreur: 'droits' });
      if (action === 'moi') {
        /* session qui sert encore : prolongée (compte déjà revérifié plus haut) */
        const jeton = auth.prolonger(admin);
        return json(200, { nom: admin.username, role: admin.role, ...(jeton ? { jeton } : {}) });
      }
      if (action === 'comptes') return await listeComptes(base);
      if (action === 'liste') {
        /* soirées renommées avant que l'adresse suive le nom : rattrapées à l'ouverture de la liste (même droit « pages » que publier) */
        return await liste(base, purger, admin.username);
      }
      if (action === 'reprise') return await reprise(base, purger, admin.username, false);
      if (action === 'page') return await page(base, u.searchParams.get('id'), langue);
      if (action === 'billets') return await lireBillets(base);
      if (action === 'liens-auto') return await lignesLiens(base);
      if (action === 'liens-stats') return json(200, await lireLiens(base, Number(u.searchParams.get('jours'))));
      if (action === 'passages') return json(200, await lirePassages(base, { du: u.searchParams.get('du'), au: u.searchParams.get('au') }));
      if (action === 'incidents') return json(200, incidents.depuisLignes(await base.lireTout(incidents.PREFIXE)));
      if (action === 'meta-jeton') return await lireJetonMeta(base);
      if (action === 'reglage') return await lireReglageAdmin(base, u.searchParams.get('nom'), u.searchParams.get('n'), u.searchParams.get('le'));
      if (action === 'historique' && u.searchParams.has('reglage')) return await historiqueReglage(base, u.searchParams.get('reglage'));
      if (action === 'historique') return await historique(base, u.searchParams.get('id'), langue);
      return json(400, { erreur: 'action' });
    }
    if (req.method !== 'POST') return json(405, { erreur: 'methode' });
    const texte = await req.text();
    if (texte.length > TAILLE_MAX) return json(413, { erreur: 'taille' });
    let corps;
    try { corps = JSON.parse(texte); } catch { return json(400, { erreur: 'json' }); }
    if (!corps || typeof corps !== 'object' || Array.isArray(corps)) return json(400, { erreur: 'json' });
    const langue = corps.langue || 'en';
    if (!peut(corps.action)) return json(403, { erreur: 'droits' });
    if (corps.action === 'compte') return await ecrireCompte(base, admin, corps);
    if (corps.action === 'compte-supprimer') return await ecrireCompte(base, admin, corps, true);
    if (corps.action === 'billets') return await enregistrerBillets(base, admin.username, corps);
    if (corps.action === 'meta-jeton') return await ecrireJetonMeta(base, admin.username, corps);
    if (corps.action === 'reglage') return await enregistrerReglage(base, purger, admin.username, corps);
    if (corps.action === 'reprise') return await reprise(base, purger, admin.username, true);
    /* Réglages › Vider le cache : tout le site relu depuis Supabase à la prochaine visite (après un SQL lancé à la main). */
    if (corps.action === 'vider-cache') return json(200, { ok: true, purge: await purgerSansEchec(purger, ['site']) });
    if (!LANGUES.includes(langue) || (!['creer', 'voyage', 'voyage-vente'].includes(corps.action) && typeof corps.id !== 'string')) return json(400, { erreur: 'requete' });
    const args = { ...corps, langue };
    if (corps.action === 'brouillon' || corps.action === 'publier') return await enregistrer(base, purger, admin.username, args);
    if (corps.action === 'retablir') {
      if (!(await trouver(base, corps.id))) return json(404, { erreur: 'introuvable' });
      /* jamais publiée : le brouillon est la seule copie de la page */
      if (!DEFAUTS[corps.id] && !(await base.lire(cle.page(langue, corps.id)))) return json(400, { erreur: 'jamais_publie' });
      const autre = await brouillonChange(base, langue, corps.id, corps);
      if (autre) return conflit(autre);
      await base.supprimer(garde(cle.brouillon(langue, corps.id)));
      return json(200, { ok: true });
    }
    if (corps.action === 'archiver') return await archiver(base, purger, admin.username, args);
    if (corps.action === 'restaurer') return await restaurer(base, admin.username, args);
    /* group trip : la page seule (liste d'intérêt), ou avec sa réservation et son séjour (droit « reglages » : des prix sont fixés) */
    if (corps.action === 'voyage' || corps.action === 'voyage-vente') {
      const o = { base, purger, qui: admin.username, langue, outils };
      return corps.action === 'voyage' ? await creerVoyage(o, { ...corps, vente: false }) : typeof corps.id === 'string' ? await ouvrirReservations(o, corps) : await creerVoyage(o, { ...corps, vente: true });
    }
    if (corps.action === 'soirees') return await ouvrirSoirees({ base, purger, qui: admin.username, langue, outils }, corps);
    if (corps.action === 'creer') return await creer(base, admin.username, corps, langue);
    if (corps.action === 'adresse') return await changerAdresse(base, purger, admin.username, corps);
    return json(400, { erreur: 'action' });
  } catch (e) {
    console.error('admin-site :', e.message);
    return json(503, { erreur: 'base' });
  }
}
