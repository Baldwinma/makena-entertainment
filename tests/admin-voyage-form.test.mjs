// Admin › Pages : créer un group trip en un formulaire, ouvrir ses réservations, ouvrir les pages des soirées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { ouvrirAdmin, baseMemoire } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const an = new Date().getUTCFullYear() + 1, CAP = process.env.CAPTURES;
const apercu = { '**/*?apercu=1': r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><h1>Aperçu</h1>' }) };
const photo = (p, nom, o = {}) => (CAP ? p.screenshot({ path: `${CAP}/${nom}.png`, ...o }) : null);
const deborde = p => p.evaluate(() => { const c = document.querySelector('#mka-creer'); return Math.max(c.scrollWidth - c.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth); });

test('nouveau voyage : erreurs sous les champs, saisie gardée à la fermeture, puis page, réservation et prix créés', async () => {
  for (const largeur of [375, 1280]) {
    const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { base, largeur, routes: apercu });
    await p.goto(srv.url + '/admin#/');
    if (largeur < 1024) { await p.click('[data-pg-rayon=voyages]'); await p.click('[data-pg-enfants]'); }
    await p.click('[data-ad-ajout-groupe=voyage]:visible');
    await p.waitForSelector('#mka-creer:not([hidden]) [data-vf-form=nouveau]');
    assert.equal(await p.isVisible('#vf-acompte'), false, 'liste d’intérêt : pas d’acompte');
    await photo(p, `voyage-${largeur}`);
    await p.click('#mka-creer [type=submit]');
    await p.waitForFunction(() => /remplir/i.test(document.querySelector('#err-vf-nom').textContent));
    assert.equal(await p.evaluate(() => document.activeElement.id), 'vf-nom');
    for (const [k, v] of Object.entries({ nom: 'Ghana', accroche: 'A week in Accra.', lieu: 'Accra', pays: 'Ghana', debut: `${an}-05-10`, fin: `${an}-05-15` })) await p.fill('#vf-' + k, v);
    assert.equal(await p.textContent('#err-vf-nom'), '');
    await p.fill('[data-vf-ch=nom]', 'Double share'); await p.fill('[data-vf-ch=personnes]', '2'); await p.fill('[data-vf-ch=prix]', '900');
    await p.click('[data-vf-plus]'); await p.locator('[data-vf-ch=nom]').nth(1).fill('Single'); await p.locator('[data-vf-ch=personnes]').nth(1).fill('1'); await p.locator('[data-vf-ch=prix]').nth(1).fill('1500');
    await p.keyboard.press('Escape'); await p.waitForSelector('#mka-creer', { state: 'hidden' });
    if (largeur < 1024) await p.click('[data-pg-enfants]');
    await p.click('[data-ad-ajout-groupe=voyage]:visible');
    assert.equal(await p.inputValue('#vf-nom'), 'Ghana'); assert.equal(await p.locator('[data-vf-ch=nom]').count(), 2);
    await p.click('.vf-choix:has([value=direct])'); await p.waitForSelector('#vf-acompte');
    await p.fill('#vf-acompte', '250'); await p.fill('#vf-solde_avant', `${an}-04-01`);
    assert.ok(await deborde(p) <= 0, 'rien ne dépasse');
    if (CAP) { await p.locator('.vf-vente').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await photo(p, `voyage-vente-${largeur}`); }
    await p.click('#mka-creer [type=submit]');
    await p.waitForFunction(x => location.hash === '#/page/' + x, `ghana-${an}`);
    assert.equal(JSON.parse(base.m.get('site:sejours').value).sejours.at(-1).code, 'GH' + an);
    assert.ok(base.m.has(`site:brouillon:en:ghana-${an}-booking`));
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('voyage en liste d’intérêt : « Ouvrir les réservations » reprend ses chambres et ses prix', { skip: new Date() > new Date('2027-04-01') }, async () => {
  const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { base, largeur: 1280, routes: apercu });
  await p.goto(srv.url + '/admin#/');
  if (!await p.isVisible('[data-ad-ligne="jamaica"]')) await p.click('[data-ad-basculer=trips]');
  await p.click('[data-ad-ligne="jamaica"] a');
  await p.click('[data-pg-reserver]');
  await p.waitForSelector('[data-vf-form=jamaica]');
  assert.deepEqual(await p.$$eval('.vf-ch', l => l.map(r => [...r.querySelectorAll('input')].map(i => i.value))), [['Triple share', '3', '850'], ['Double share', '2', '1050'], ['Single room', '1', '1750']]);
  await photo(p, 'reserver-1280');
  await p.fill('#vf-acompte', '200'); await p.fill('#vf-solde_avant', '2027-04-01');
  await p.click('#mka-creer [type=submit]');
  await p.waitForFunction(() => location.hash === '#/page/jamaica');
  const c = JSON.parse(base.m.get('site:brouillon:en:jamaica').value);
  assert.equal(c.statut, 'en_vente'); assert.equal(c.tarifs.liste[1].details, '2 people · 1 room · 6 nights · all activities'); assert.equal(c.tarifs.reservation.sejour, 'JA2027');
  assert.ok(!base.m.has('site:page:en:jamaica'), 'rien en ligne');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('destination : « Tout ouvrir » nomme les soirées, les ouvre, puis propose de fermer', { skip: new Date() > new Date('2027-06-05') }, async () => {
  for (const largeur of [375, 1280]) {
    const base = baseMemoire(), id = 'portimao-2027-throwback-2000-hits';
    base.m.set('site:page:en:' + id, { value: JSON.stringify({ ...DEFAUTS[id], nom: 'All Black Everything' }), updated_at: 't0', updated_by: 'x' });
    const p = await ouvrirAdmin(b, srv, { base, largeur, routes: apercu });
    await p.goto(srv.url + '/admin#/');
    if (largeur < 1024) { await p.click('[data-pg-film=portimao]'); await p.click('[data-pg-enfants=portimao]'); } else await p.click('[data-ad-ligne="portimao"] a, [data-ad-ligne="portimao"] button:not([aria-expanded])');
    const bloc = p.locator('[data-po-bloc=portimao]'); await bloc.waitFor();
    assert.match(await bloc.textContent(), /sur 13/);
    assert.match(await p.textContent('[data-po-relire]'), /All Black Everything \(ancien nom : Throwback 2000 Hits\)/);
    await p.waitForTimeout(400); await photo(p, `ouvrir-${largeur}`);
    await bloc.locator('[data-po=ouvrir]').click();
    assert.ok(await p.locator('[data-pg-confirmer] li').count() >= 1);
    await photo(p, `ouvrir-oui-${largeur}`);
    await p.click('[data-pg-oui]');
    await p.waitForFunction(() => /13 ouvertes sur 13/.test(document.querySelector('[data-po-compte]').textContent));
    assert.equal(await bloc.locator('[data-po=ouvrir]').count(), 0); assert.equal(await bloc.locator('[data-po=fermer]').count(), 1);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('téléphone : « Ajouter une soirée » s’ouvre devant, le formulaire se remplit', async () => {
  const p = await ouvrirAdmin(b, srv, { base: baseMemoire(), largeur: 375, routes: apercu });
  await p.goto(srv.url + '/admin#/');
  await p.click('[data-pg-film=portimao]'); await p.click('[data-pg-enfants=portimao]'); await p.click('[data-ad-ajout-soiree=portimao]:visible');
  await p.waitForSelector('#mka-creer:not([hidden]) #cr-titre');
  await p.click('#cr-titre', { timeout: 3000 });
  assert.equal(await p.locator('#vz-pan[open]').count(), 0);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
