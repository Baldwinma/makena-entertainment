// Admin plus rapide (Pat, 23/12/2026) : ouvrir la liste des pages lit les pages en ligne en une seule requête,
// pas une requête Supabase par page (plus de 60 allers-retours, dont une quarantaine l'un après l'autre).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { DEFAUTS, INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

test('liste des pages : au plus 3 lectures une à une, quel que soit le nombre de pages en ligne', async () => {
  const b = baseMemoire();
  for (const p of INDEX) b.m.set('site:page:en:' + p.id, { value: JSON.stringify(DEFAUTS[p.id] || {}), updated_at: 't', updated_by: 'sam' });
  let lectures = 0;
  const lire = b.lire.bind(b);
  b.lire = async k => { lectures++; return lire(k); };
  const r = await traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site?action=liste', { headers: { authorization: 'Bearer ' + createAdminToken('lea') } }), { base: b, purger: async () => true });
  assert.equal(r.status, 200);
  const { pages } = await r.json();
  assert.ok(pages.length > 40);
  assert.ok(pages.some(p => p.date), 'dates des soirées toujours lues');
  assert.ok(lectures <= 3, `${lectures} lectures`);
});

test('Links : les pages en ligne lues en une requête, chaque autre clé une seule fois', async () => {
  const b = baseMemoire();
  for (const p of INDEX) b.m.set('site:page:en:' + p.id, { value: JSON.stringify(DEFAUTS[p.id] || {}), updated_at: 't', updated_by: 'sam' });
  const vues = [];
  const lire = b.lire.bind(b);
  b.lire = async k => { vues.push(k); return lire(k); };
  const r = await traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site?action=liens-auto', { headers: { authorization: 'Bearer ' + createAdminToken('lea') } }), { base: b, purger: async () => true });
  assert.equal(r.status, 200);
  assert.equal(vues.filter(k => k.startsWith('site:page:en:')).length, 0, 'pages en ligne déjà lues');
  assert.equal(new Set(vues).size, vues.length, 'aucune clé lue deux fois');
});
