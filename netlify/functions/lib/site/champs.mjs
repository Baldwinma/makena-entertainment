// Schémas de contenu : un même schéma valide l'enregistrement, complète les contenus anciens et génère le formulaire admin.
// Champ : { cle, type, libelle: {fr, en}, aide?, requis?, valeurs? (choix), champs? (groupe, liste), unique? (liste), max?, motif? (texte : expression régulière à respecter) }
import { lienSur, imageSure, videoSure } from './echappe.mjs';

export const TYPES = ['texte', 'texte_long', 'image', 'video', 'lien', 'date', 'heure', 'nombre', 'choix', 'booleen', 'groupe', 'liste', 'ref', 'cases'];
const ID_CASE = /^[A-Za-z0-9_-]{1,120}$/;
const CASES_MAX = 500;
const MAX_TEXTE = { texte: 300, texte_long: 5000 };

const vide = v => v === undefined || v === null || v === '';

/** Liste dont chaque élément peut être masqué dans l'admin : les « grands » éléments (2 champs ou plus),
 *  sauf les répertoires de données (masquable: false), qui servent ailleurs sans s'afficher eux-mêmes. */
export const masquable = c => c.type === 'liste' && c.masquable !== false && c.champs.length >= 2;

/** Copie du contenu sans les éléments masqués (toutes profondeurs) : ce que le site affiche. */
export function sansMasques(schema, contenu) {
  if (!contenu || typeof contenu !== 'object' || Array.isArray(contenu)) return contenu;
  const r = { ...contenu };
  for (const c of schema) {
    const v = contenu[c.cle];
    if (c.type === 'groupe' && v && typeof v === 'object') r[c.cle] = sansMasques(c.champs, v);
    else if (c.type === 'liste' && Array.isArray(v)) r[c.cle] = v.filter(x => !(masquable(c) && x && x.masque === true)).map(x => sansMasques(c.champs, x));
  }
  return r;
}

export function dateOk(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
export const heureOk = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

const MSG = {
  requis: { fr: 'obligatoire', en: 'required' },
  type: { fr: 'valeur du mauvais type', en: 'wrong kind of value' },
  long: { fr: 'texte trop long', en: 'text too long' },
  date: { fr: 'date invalide (AAAA-MM-JJ)', en: 'invalid date (YYYY-MM-DD)' },
  heure: { fr: 'heure invalide (HH:MM)', en: 'invalid time (HH:MM)' },
  lien: { fr: 'lien refusé : https://, mailto:, tel: ou /page', en: 'link refused: https://, mailto:, tel: or /page' },
  image: { fr: 'image refusée : choisissez une image du site', en: 'image refused: pick an image from the site' },
  video: { fr: 'vidéo refusée : choisissez une vidéo MP4 ou WebM envoyée dans l’admin', en: 'video refused: pick an MP4 or WebM video uploaded in the admin' },
  choix: { fr: 'valeur non proposée', en: 'value not offered' },
  motif: { fr: 'format refusé', en: 'format refused' },
  double: { fr: 'déjà utilisé dans la liste', en: 'already used in the list' },
};

function verifier(c, v, chemin, err) {
  const ajoute = code => err.push({ champ: chemin, code, message: MSG[code] });
  if (vide(v) || (c.type === 'liste' && Array.isArray(v) && v.length === 0 && c.requis)) {
    if (c.requis) ajoute('requis');
    return;
  }
  switch (c.type) {
    case 'texte': case 'texte_long':
      if (typeof v !== 'string') return ajoute('type');
      if (v.length > (c.max || MAX_TEXTE[c.type])) ajoute('long');
      else if (c.motif && !new RegExp(c.motif).test(v)) ajoute('motif');
      return;
    case 'date': if (!dateOk(v)) ajoute('date'); return;
    case 'heure': if (!heureOk(v)) ajoute('heure'); return;
    case 'lien': if (!lienSur(v)) ajoute('lien'); return;
    case 'image': if (!imageSure(v)) ajoute('image'); return;
    case 'video': if (!videoSure(v)) ajoute('video'); return;
    case 'nombre': if (typeof v !== 'number' || !Number.isFinite(v)) ajoute('type'); return;
    case 'booleen': if (typeof v !== 'boolean') ajoute('type'); return;
    case 'choix': if (!c.valeurs.includes(v)) ajoute('choix'); return;
    case 'cases': /* identifiants cochés (destinations, soirées…) choisis dans une liste fournie par l'admin */
      if (!Array.isArray(v) || v.length > CASES_MAX || v.some(x => typeof x !== 'string' || !ID_CASE.test(x))) ajoute('type');
      return;
    case 'ref': if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(v)) ajoute('motif'); return; /* identifiant du répertoire (Commun) */
    case 'groupe':
      if (typeof v !== 'object' || Array.isArray(v)) return ajoute('type');
      for (const s of c.champs) verifier(s, v[s.cle], chemin + '.' + s.cle, err);
      return;
    case 'liste': {
      if (!Array.isArray(v)) return ajoute('type');
      const vus = new Set();
      v.forEach((item, i) => {
        const ici = `${chemin}[${i}]`;
        if (typeof item !== 'object' || item === null || Array.isArray(item)) return err.push({ champ: ici, code: 'type', message: MSG.type });
        for (const s of c.champs) verifier(s, item[s.cle], ici + '.' + s.cle, err);
        if (item.masque !== undefined && typeof item.masque !== 'boolean') err.push({ champ: ici + '.masque', code: 'type', message: MSG.type });
        if (c.unique && !vide(item[c.unique])) {
          if (vus.has(item[c.unique])) err.push({ champ: ici + '.' + c.unique, code: 'double', message: MSG.double });
          vus.add(item[c.unique]);
        }
      });
      return;
    }
    default: ajoute('type');
  }
}

/** { ok, erreurs: [{ champ: 'a.b[0].c', code, message: {fr, en} }] } */
export function valider(schema, contenu) {
  const err = [];
  const c = contenu && typeof contenu === 'object' ? contenu : {};
  for (const champ of schema) verifier(champ, c[champ.cle], champ.cle, err);
  return { ok: err.length === 0, erreurs: err };
}

function valeurVide(c) {
  if (c.type === 'liste' || c.type === 'cases') return [];
  if (c.type === 'groupe') return c.requis ? completer(c.champs, {}) : null;
  if (c.type === 'booleen') return false;
  if (c.type === 'nombre' || c.type === 'heure' || c.type === 'date') return null;
  return '';
}

/** Copie du contenu où chaque champ absent prend sa valeur par défaut (contenu ancien ou partiel). */
export function completer(schema, contenu) {
  const src = contenu && typeof contenu === 'object' && !Array.isArray(contenu) ? contenu : {};
  const r = { ...src };
  for (const c of schema) {
    const v = src[c.cle];
    if (v === undefined) r[c.cle] = 'defaut' in c ? structuredClone(c.defaut) : valeurVide(c);
    else if (c.type === 'groupe' && v && typeof v === 'object') r[c.cle] = completer(c.champs, v);
    else if (c.type === 'liste' && Array.isArray(v)) r[c.cle] = v.map(x => completer(c.champs, x));
  }
  return r;
}
