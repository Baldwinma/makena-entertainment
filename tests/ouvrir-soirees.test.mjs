// « Ouvrir les pages » d'une destination : toutes les soirées à venir en un geste ; adresse d'une soirée datée renommée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import page from '../netlify/functions/page.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const appel = async (base, corps, q = '') => { const r = await traiter(new Request('https://x/a' + q, { method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: corps ? JSON.stringify(corps) : undefined }), { base, purger: async () => true }); return { statut: r.status, corps: await r.json() }; };
const servir = (base, chemin) => page(new Request('https://makenaevents.com' + chemin), {}, async k => (await base.lire(k))?.value ?? null);
const poser = (base, k, v) => base.m.set(k, { value: JSON.stringify(v), updated_at: 't0', updated_by: 'x' });
const PT = Object.keys(DEFAUTS).filter(k => k.startsWith('portimao-2027-'));

test('ouvre les soirées à venir, pas celles d’une autre destination ; garde les textes et le brouillon ; referme', { skip: new Date() > new Date('2027-06-05') }, async () => {
  const base = baseMemoire(), id = 'portimao-2027-red-flag-party';
  poser(base, 'site:page:en:' + id, { ...DEFAUTS[id], description: 'Texte en ligne.' });
  poser(base, 'site:brouillon:en:' + id, { ...DEFAUTS[id], description: 'Brouillon en cours.' });
  assert.notEqual((await servir(base, '/events/' + id)).status, 200);
  const r = await appel(base, { action: 'soirees', id: 'portimao', ouvrir: true });
  assert.equal(r.statut, 200); assert.equal(r.corps.faites.length + r.corps.refusees.length, PT.length);
  assert.ok(r.corps.faites.every(x => PT.includes(x)));
  const l = await appel(base, null, '?action=liste');
  assert.equal(l.corps.pages.filter(p => p.ouverte).length, r.corps.faites.length);
  assert.equal((await servir(base, '/events/' + id)).status, 200);
  assert.equal(JSON.parse(base.m.get('site:page:en:' + id).value).description, 'Texte en ligne.');
  assert.deepEqual((({ description, landing }) => ({ description, landing }))(JSON.parse(base.m.get('site:brouillon:en:' + id).value)), { description: 'Brouillon en cours.', landing: true });
  const f = await appel(base, { action: 'soirees', id: 'portimao', ouvrir: false });
  assert.equal(f.corps.faites.length, r.corps.faites.length);
  assert.notEqual((await servir(base, '/events/' + id)).status, 200);
});

test('demande refusée : destination inconnue, sens absent', async () => {
  assert.equal((await appel(baseMemoire(), { action: 'soirees', id: 'jamaica', ouvrir: true })).statut, 404);
  assert.equal((await appel(baseMemoire(), { action: 'soirees', id: 'portimao' })).statut, 400);
});

test('soirée datée renommée (« …-brunch-day-party-june-6 ») : l’adresse suit le nom et garde sa date, l’ancienne redirige', async () => {
  const base = baseMemoire(), id = 'portimao-2027-brunch-day-party-june-6';
  poser(base, 'site:page:en:' + id, { ...DEFAUTS[id], nom: 'RNB Day Party', landing: true });
  const l = (await appel(base, null, '?action=liste')).corps.pages;
  assert.equal(l.find(p => p.id === id).chemin, '/events/portimao-2027-rnb-day-party-june-6');
  assert.equal(l.find(p => p.id === 'portimao-2027-brunch-day-party-june-13').chemin, '/events/portimao-2027-brunch-day-party-june-13', 'l’autre brunch ne bouge pas');
  const r = await servir(base, '/events/' + id);
  assert.equal(r.status, 301); assert.match(r.headers.get('location'), /rnb-day-party-june-6$/);
  const avant = base.m.get('site:index').value; await appel(base, null, '?action=liste'); assert.equal(base.m.get('site:index').value, avant, 'une seule fois');
});

test('soirée renommée : la liste dit quand ses textes citent encore l’ancien nom, pas quand le nouveau nom le contient', async () => {
  const base = baseMemoire(), a = 'portimao-2027-throwback-2000-hits', b = 'portimao-2027-all-white-day', c = 'portimao-2027-sunday-funday';
  poser(base, 'site:page:en:' + a, { ...DEFAUTS[a], nom: 'All Black Everything' });
  poser(base, 'site:page:en:' + b, { ...DEFAUTS[b], nom: 'All White Day Party', texte: '', accroche: '', photo_alt: '', seo_titre: 'All White Day Party in Portimão', seo_description: '' });
  poser(base, 'site:page:en:' + c, { ...DEFAUTS[c], nom: 'Old School Music Party', texte: 'x', accroche: '', photo_alt: '', seo_titre: '', seo_description: '' });
  const l = Object.fromEntries((await appel(base, null, '?action=liste')).corps.pages.map(p => [p.id, p.ancienNom]));
  assert.deepEqual([l[a], l[b], l[c], l['portimao-2027-welcome-party']], ['Throwback 2000 Hits', undefined, undefined, undefined]);
});
