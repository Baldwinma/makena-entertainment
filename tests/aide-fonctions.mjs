// Outillage des tests des fonctions Netlify CommonJS : faux modules npm (pas de node_modules ici) et fausse base Supabase.
import './horloge.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Module = require('module');
const faux = new Map();
const resoudre = Module._resolveFilename;
Module._resolveFilename = function (r, ...a) { return faux.has(r) ? 'faux:' + r : resoudre.call(this, r, ...a); };

/** Remplace un paquet npm par `exports` pour les require() qui suivent. */
export function fauxModule(nom, exports) {
  faux.set(nom, exports);
  require.cache['faux:' + nom] = { id: 'faux:' + nom, filename: 'faux:' + nom, loaded: true, exports };
}

/** Fausse base : `tables` = { nom: [lignes] }. Note chaque requête dans `journal` ; select/eq/not/like/order/limit/in/update/insert/upsert/delete.
 *  `erreurs` = { 'table:op': { message } } : cette opération échoue (comme une panne Supabase). */
export function fausseBase(tables = {}, { erreurs = {}, reel = false, plafond = Infinity } = {}) {
  let suite = 0;
  const journal = [];
  const requete = nom => {
    const q = { table: nom, op: 'select', filtres: [], valeur: null };
    journal.push(q);
    /* plafond : comme PostgREST, une lecture rend au plus `plafond` lignes (1000 sur Supabase), même avec range */
    const lignes = () => { const t = (tables[nom] || []).filter(l => q.filtres.every(f => f(l))); const p = q.plage ? t.slice(q.plage[0], q.plage[1] + 1) : t; return q.op === 'select' ? p.slice(0, plafond) : p; };
    const fin = () => {
      if (erreurs[`${nom}:${q.op}`]) return { data: null, error: erreurs[`${nom}:${q.op}`] };
      if (q.op === 'select') return { data: lignes(), error: null, count: lignes().length };
      if (q.op === 'update') { const l = lignes(); l.forEach(x => Object.assign(x, q.valeur)); return { data: l, error: null }; }
      if (q.op === 'delete') { const l = lignes(); tables[nom] = (tables[nom] || []).filter(x => !l.includes(x)); return { data: l, error: null }; }
      const n = [].concat(q.valeur); tables[nom] = tables[nom] || [];
      /* `reel` : comme la vraie base, un identifiant par ligne créée et un upsert qui met à jour la ligne en conflit */
      if (reel) return { data: n.map(v => { const cles = q.conflit, deja = cles && tables[nom].find(l => cles.every(k => l[k] === v[k])); if (deja) return q.ignorer ? null : Object.assign(deja, v); const l = { id: nom + '-' + (++suite), ...v }; tables[nom].push(l); return l; }).filter(Boolean), error: null };
      tables[nom].push(...n); return { data: n, error: null };
    };
    const c = {
      select() { return c; }, update(v) { q.op = 'update'; q.valeur = v; return c; }, insert(v) { q.op = 'insert'; q.valeur = v; return c; },
      upsert(v, o) { q.op = 'upsert'; q.valeur = v; q.ignorer = !!(o && o.ignoreDuplicates); q.conflit = o && o.onConflict ? String(o.onConflict).split(',').map(x => x.trim()) : null; return c; }, delete() { q.op = 'delete'; return c; },
      eq(k, v) { q.filtres.push(l => l[k] === v); return c; }, neq(k, v) { q.filtres.push(l => l[k] !== v); return c; },
      is(k, v) { q.filtres.push(l => (l[k] ?? null) === v); return c; },
      in(k, v) { q.filtres.push(l => v.includes(l[k])); return c; },
      not(k, op, v) { q.filtres.push(l => !(op === 'like' && new RegExp('^' + v.replace(/%/g, '.*') + '$').test(l[k]))); return c; },
      ilike(k, v) { const re = new RegExp('^' + String(v).replace(/\\([%_\\])|([%_])|([.*+?^${}()|[\]\\])/g, (m, e, j, x) => e ? '\\' + e : j ? (j === '%' ? '.*' : '.') : '\\' + x) + '$', 'i'); q.filtres.push(l => re.test(String(l[k] ?? ''))); return c; }, like(k, v) { const re = new RegExp('^' + String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$'); q.filtres.push(l => re.test(String(l[k] ?? ''))); return c; }, gte() { return c; }, lte() { return c; }, lt(k, v) { q.filtres.push(l => l[k] < v); return c; }, gt(k, v) { q.filtres.push(l => l[k] > v); return c; }, or() { return c; }, is(k, v) { q.filtres.push(l => (l[k] ?? null) === v); return c; },
      gte(k, v) { q.filtres.push(l => l[k] >= v); return c; },
      lt(k, v) { q.filtres.push(l => l[k] < v); return c; },
      order() { return c; }, limit() { return c; }, range(a, b) { q.plage = [a, b]; return c; },
      single() { const r = fin(); if (r.error) return Promise.resolve(r); return Promise.resolve({ data: r.data[0] || null, error: r.data[0] ? null : { message: 'none' } }); },
      maybeSingle() { const r = fin(); if (r.error) return Promise.resolve(r); return Promise.resolve({ data: r.data[0] || null, error: null }); },
      then(ok, ko) { return Promise.resolve(fin()).then(ok, ko); },
    };
    return c;
  };
  return { from: requete, journal, tables };
}

let base = fausseBase();
export const utiliserBase = b => { base = b; };
fauxModule('@supabase/supabase-js', { createClient: () => base });
fauxModule('ws', function WebSocket() {});

/** Réponse simulée de app_settings (REST Supabase) : key=eq.x, key=in.("x","y") et key=like.préfixe* comme la vraie base.
 *  `valeurs` : { clé: objet } ; renvoie [{ key, value }] avec la valeur en texte JSON. */
export function lignesReglages(url, valeurs) {
  const u = decodeURIComponent(String(url));
  const like = /key=like\.([^*&]*)\*/.exec(u), eq = /key=eq\.([^&]*)/.exec(u);
  const garde = k => (like ? k.startsWith(like[1]) : eq ? k === eq[1] : u.includes('key=in.') && u.includes(`"${k}"`));
  return Object.entries(valeurs).filter(([k, v]) => v != null && garde(k)).map(([key, v]) => ({ key, value: JSON.stringify(v) }));
}
