// Gestes de l'admin qui touchent plusieurs pages à la fois : group trip complet, réservations d'un voyage, pages des soirées d'une destination.
import trips from '../trips.js';
import { MODELES } from './modeles/index.mjs';
import { DEFAUTS } from './defauts.gen.mjs';
import { valider, completer } from './champs.mjs';
import { cle, normaliser } from './contenu.mjs';
import { lireSaisie, contenuVoyage, contenuReservation, ouvrirVente, codeSejour, sejourDe } from './voyage-complet.mjs';

const refusSaisie = (o, erreurs) => o.outils.json(400, { erreur: 'saisie', erreurs });
const complet = (modele, contenu) => completer(MODELES[modele].schema, contenu);

/** Première adresse libre : /ghana-2027, puis /ghana-2027-2… Rend null si le nom n'en donne aucune. */
function adresseLibre(racine, index, { cheminRefuse }) {
  for (let n = 1; n < 20; n++) { const c = n === 1 ? racine : `${racine}-${n}`, r = cheminRefuse(c, index); if (!r) return c; if (r !== 'pris') return null; }
  return null;
}
const idLibre = (chemin, index) => { const ids = new Set([...index.map(p => p.id), 'commun']), r = chemin.slice(1).replace(/\//g, '-').slice(0, 58); let id = r; for (let n = 2; ids.has(id); n++) id = `${r}-${n}`; return id; };

async function lireSejours({ base, outils }) {
  const l = await base.lire(trips.CLE), v = outils.valeur(l);
  return { sejours: v && Array.isArray(v.sejours) ? v.sejours : structuredClone(trips.DEFAUTS_SEJOURS), version: l?.updated_at ?? null, brut: v || {} };
}
/** Séjour ajouté au réglage (historique et contrôles compris) ; relu une fois si quelqu'un vient de l'enregistrer. */
async function ajouterSejour(o, sejour) {
  for (let essai = 0; essai < 2; essai++) {
    const { sejours, version, brut } = await lireSejours(o);
    const r = await o.outils.enregistrerReglage(o.base, o.purger, o.qui, { nom: 'sejours', contenu: { ...brut, sejours: [...sejours, sejour] }, version });
    if (r.status === 200) return;
    if (r.status !== 409) throw new Error('séjour refusé : ' + await r.text());
  }
  throw new Error('séjours modifiés pendant la création');
}
const codesPris = async o => [...(await lireSejours(o)).sejours.map(s => s.code), ...trips.DEFAUTS_SEJOURS.map(s => s.code)];
async function ecrireBrouillon({ base, qui, langue, outils }, id, contenu) {
  const k = outils.garde(cle.brouillon(langue, id)), l = await base.lire(k);
  const r = await base.ecrire(k, JSON.stringify(contenu), { version: l?.updated_at ?? null, qui });
  if (r.conflit) throw new Error('brouillon modifié pendant la création');
}
/* une page que l'admin refuserait de publier n'est jamais créée en silence */
function controler(modele, contenu) {
  const v = valider(MODELES[modele].schema, contenu);
  if (!v.ok) throw new Error(`contenu ${modele} invalide : ` + v.erreurs.map(e => e.champ).join(', '));
}

/** Nouveau group trip : page du voyage en brouillon ; avec `vente`, sa page de réservation (brouillon) et le séjour vendu. */
export async function creerVoyage(o, corps) {
  const { erreurs, s } = lireSaisie(corps), { json, vers, conflit, garde, indexAvecVersion } = o.outils;
  if (Object.keys(erreurs).length) return refusSaisie(o, erreurs);
  const { index, version } = await indexAvecVersion(o.base), annee = s.fin.slice(0, 4), nom = vers(s.nom);
  const chemin = nom && adresseLibre('/' + (nom.endsWith(annee) ? nom : `${nom}-${annee}`), index, o.outils);
  if (!chemin) return refusSaisie(o, { nom: { fr: 'Ce nom ne donne pas d’adresse de page. Ajoutez des lettres.', en: 'This name gives no page address. Add letters.' } });
  const id = idLibre(chemin, index), entrees = [{ id, modele: 'voyage', chemin, titre: `${s.nom}${s.nom.includes(annee) ? '' : ' ' + annee}`, statut: 'brouillon' }];
  let code = null, resa = null;
  if (s.vente) {
    code = codeSejour(s.nom, annee, await codesPris(o));
    const c = adresseLibre(chemin + '-booking', index, o.outils);
    resa = { id: idLibre(c, index), chemin: c };
    entrees.push({ id: resa.id, modele: 'reservation', chemin: c, titre: `${entrees[0].titre} · Booking`, statut: 'brouillon' });
  }
  const voyage = complet('voyage', contenuVoyage(s, { slug: id, code, chemin: resa?.chemin }));
  const reservation = resa && complet('reservation', contenuReservation(s, voyage, { slug: resa.id, code, chemin }));
  controler('voyage', voyage); if (resa) controler('reservation', reservation);
  const r = await o.base.ecrire(garde(cle.index), JSON.stringify([...index, ...entrees]), { version, qui: o.qui });
  if (r.conflit) return conflit(r.conflit);
  await ecrireBrouillon(o, id, voyage);
  if (resa) { await ecrireBrouillon(o, resa.id, reservation); await ajouterSejour(o, sejourDe(s, voyage, { code, chemin: resa.chemin })); }
  return json(200, { ok: true, id, chemin, code, reservation: resa?.id ?? null, versionIndex: r.version });
}

/** Voyage déjà en place (liste d'intérêt) : réservation et séjour créés, page préparée en brouillon. Rien ne change en ligne avant « Publier ». */
export async function ouvrirReservations(o, corps) {
  const { json, valeur, conflit, garde, indexAvecVersion } = o.outils, { index, version } = await indexAvecVersion(o.base);
  const p = index.find(x => x.id === corps.id && x.modele === 'voyage');
  if (!p) return json(404, { erreur: 'introuvable' });
  const [b, pub] = await Promise.all([o.base.lire(cle.brouillon(o.langue, p.id)), o.base.lire(cle.page(o.langue, p.id))]);
  const avant = complet('voyage', valeur(b) || valeur(pub) || DEFAUTS[p.id] || {});
  if (avant.statut !== 'interet') return json(400, { erreur: 'statut' });
  const { erreurs, s } = lireSaisie({ ...corps, debut: avant.debut }, { ouvrir: true });
  if (Object.keys(erreurs).length) return refusSaisie(o, erreurs);
  const code = codeSejour(avant.titre, avant.fin.slice(0, 4), await codesPris(o));
  const chemin = adresseLibre(p.chemin + '-booking', index, o.outils), id = idLibre(chemin, index);
  const voyage = complet('voyage', ouvrirVente(avant, s, { code, chemin }));
  const reservation = complet('reservation', contenuReservation(s, voyage, { slug: id, code, chemin: p.chemin }));
  controler('voyage', voyage); controler('reservation', reservation);
  const r = await o.base.ecrire(garde(cle.index), JSON.stringify([...index, { id, modele: 'reservation', chemin, titre: `${p.titre} · Booking`, statut: 'brouillon' }]), { version, qui: o.qui });
  if (r.conflit) return conflit(r.conflit);
  await ecrireBrouillon(o, id, reservation);
  await ajouterSejour(o, sejourDe(s, voyage, { code, chemin }));
  await ecrireBrouillon(o, p.id, voyage);
  return json(200, { ok: true, id: p.id, code, reservation: id, versionIndex: r.version });
}

/** Ouvre (ou ferme) en une fois les pages des soirées à venir d'une destination. Seules les pages déjà en ligne changent, et seul
 *  leur interrupteur « Page ouverte » : un brouillon en cours garde ses textes. Une page incomplète est laissée fermée et nommée. */
export async function ouvrirSoirees(o, { id, ouvrir }) {
  const { base, qui, langue, purger } = o, { json, valeur, garde, indexAvecVersion, garderVersion, purgerSansEchec } = o.outils;
  if (typeof ouvrir !== 'boolean') return json(400, { erreur: 'requete' });
  const { index } = await indexAvecVersion(base), dest = index.find(p => p.id === id && p.modele === 'festival');
  if (!dest) return json(404, { erreur: 'introuvable' });
  const adresses = new Set([dest.chemin, ...(dest.anciens || [])].map(normaliser)), auj = new Date().toISOString().slice(0, 10), schema = MODELES.evenement.schema;
  const faites = [], refusees = [];
  const changer = async p => {
    const k = garde(cle.page(langue, p.id)), l = await base.lire(k), c = valeur(l) || DEFAUTS[p.id];
    const lien = String(c?.festival?.lien || '').replace(/^https?:\/\/(www\.)?makenaevents\.com/i, '');
    if (!c || !lien || !adresses.has(normaliser(lien)) || !(c.date >= auj) || (c.landing === true) === ouvrir) return;
    const nom = c.nom || p.titre, neuf = { ...complet('evenement', c), landing: ouvrir };
    if (ouvrir && !(valider(schema, neuf).ok && neuf.photo)) return void refusees.push(nom);
    const r = await base.ecrire(k, JSON.stringify(neuf), { version: l?.updated_at ?? null, qui });
    if (r.conflit) return void refusees.push(nom);
    await garderVersion(base, cle.historique(langue, p.id), l ? { contenu: valeur(l), le: l.updated_at, par: l.updated_by } : { contenu: DEFAUTS[p.id], le: null, par: null }, qui);
    const kb = garde(cle.brouillon(langue, p.id)), b = await base.lire(kb);
    const suit = b && valeur(b) && '_publie' in valeur(b) && valeur(b)._publie === (l?.updated_at ?? null); /* brouillon à jour avant : il le reste */
    if (b && valeur(b)) await base.ecrire(kb, JSON.stringify({ ...valeur(b), landing: ouvrir, ...(suit ? { _publie: r.version } : {}) }), { version: b.updated_at, qui });
    faites.push(p.id);
  };
  await Promise.all(index.filter(p => p.modele === 'evenement' && p.statut === 'publie').map(changer));
  const purge = faites.length ? await purgerSansEchec(purger, ['site']) : true;
  return json(200, { ok: true, faites, refusees, purge });
}
