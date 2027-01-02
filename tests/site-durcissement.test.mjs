// Durcissement après revue : panne de base jamais mise en cache longtemps, 404 courts, aperçu privé, images Supabase strictes.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { imageSure } from '../netlify/functions/lib/site/echappe.mjs';
import page from '../netlify/functions/page.mjs';
import sitemap from '../netlify/functions/sitemap.mjs';

const panne = async () => { throw new Error('timeout'); };
const vide = async () => null;
const req = (c, h = {}) => new Request('https://makenaevents.com' + c, { headers: h });

test('base en panne : la page de secours est servie mais pas mise en cache durablement', async () => {
  const ok = await page(req('/portimao'), {}, vide);
  assert.match(ok.headers.get('netlify-cdn-cache-control'), /durable/);
  const r = await page(req('/portimao'), {}, panne);
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.headers.get('netlify-cdn-cache-control'), /durable|31536000/);
  const s = await sitemap(req('/sitemap.xml'), {}, panne);
  assert.doesNotMatch(s.headers.get('netlify-cdn-cache-control'), /durable|31536000/);
});

test('404 : cache court ; les paramètres d’URL inventés ne créent pas d’entrées de cache', async () => {
  const r = await page(req('/nexiste-pas?r=123'), {}, vide);
  assert.equal(r.status, 404);
  assert.doesNotMatch(r.headers.get('netlify-cdn-cache-control'), /durable|31536000/);
  assert.equal(r.headers.get('netlify-vary'), 'query=apercu');
  assert.equal((await page(req('/portimao?utm=x'), {}, vide)).headers.get('netlify-vary'), 'query=apercu');
});

test('aperçu de brouillon : jamais en cache public', async () => {
  process.env.ADMIN_SESSION_SECRET ||= 's';
  const { createAdminToken } = (await import('../netlify/functions/lib/admin-auth.js')).default;
  const r = await page(req('/portimao?apercu=1', { authorization: 'Bearer ' + createAdminToken('lea') }), {}, vide);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control'), /private, no-store/);
});

test('image Supabase : ni %2e%2e ni paramètres pour sortir de l’espace « site »', () => {
  const S = 'https://p.supabase.co';
  assert.ok(imageSure(S + '/storage/v1/object/public/site/envois/2027-01-a.webp', S));
  assert.equal(imageSure(S + '/storage/v1/object/public/site/%2e%2e/autre/x.png', S), null);
  assert.equal(imageSure(S + '/storage/v1/object/public/site/a.webp?x=1', S), null);
});

test('aperçu dans l’admin : iframe isolée (sandbox sans même origine)', () => {
  const js = readFileSync(new URL('../assets/admin/admin.js', import.meta.url), 'utf8');
  assert.match(js, /el\('iframe', \{[^}]*sandbox: 'allow-scripts'/);
});
