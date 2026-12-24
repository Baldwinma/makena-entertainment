// Écran « Ambassadeurs » : sections par statut, approbation avec code et notes, refus confirmé, vente manuelle, notes.
// Fonction existante admin-ambassadors simulée : on vérifie les requêtes envoyées (contrat inchangé).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });

const AMB = [
  { id: 'a1', first_name: '<i>Ama</i>', last_name: 'Owusu', email: 'ama@x.com', instagram_handle: 'ama', city: 'DC', why: 'Love it', how_heard: 'IG', status: 'pending', tier: 'scout', tickets_sold: 0, commission_earned_cents: 0, total_revenue_cents: 0, created_at: '2026-01-01T10:00:00Z', sales: [] },
  { id: 'a2', first_name: 'Kofi', last_name: 'M', email: 'kofi@x.com', status: 'approved', discount_code: 'KOFI10', tier: 'scout', tickets_sold: 4, commission_earned_cents: 1600, total_revenue_cents: 32000, notes: 'Top', created_at: '2026-01-01T10:00:00Z',
    sales: [{ id: 's1', event_names: 'DC - Boat Party', tickets_count: 4, amount_paid_cents: 32000, customer_name: 'Yaw', purchased_at: '2026-02-01T10:00:00Z' }] },
];

test('ambassadeurs : sections, approbation, refus confirmé, vente manuelle, notes', async () => {
  for (const largeur of [375, 1280]) {
    const posts = [], gets = [];
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-ambassadors*': r => {
        if (r.request().method() === 'GET') { gets.push(r.request().url()); const st = new URL(r.request().url()).searchParams.get('status'); return r.fulfill(json(200, { ambassadors: st ? AMB.filter(a => a.status === st) : AMB })); }
        const c = JSON.parse(r.request().postData()); posts.push(c); return r.fulfill(json(200, c.action === 'approve' ? { ok: true, discountCode: String(c.discountCode).toUpperCase(), emailSent: true, ...(c.id === 'a2' ? { oldCodeDisabled: true } : {}) } : { ok: true }));
      },
    } });
    await p.goto(srv.url + '/admin#/ambassadeurs');
    await p.waitForSelector('[data-amb="a1"]');
    assert.match(await p.textContent('[data-am-bloc="candidatures"] [data-amb="a1"]'), /<i>Ama<\/i>/);
    assert.match(await p.textContent('[data-am-course] [data-amb="a2"]'), /Kofi M/);
    assert.equal(await p.locator('[data-am-course] [data-amb="a1"]').count(), 0, 'une candidature ne court pas encore');
    const F = '#vz-pan[open] ', ouvrir = async id => { await p.click(`[data-amb="${id}"]`); await p.waitForSelector(`#vz-pan[open][data-am-fiche="${id}"]`); };

    // Approbation : code facultatif (proposé par la fonction) mais au bon format ; la fonction crée le code Stripe et envoie l'e-mail.
    await ouvrir('a1');
    await p.fill(F + 'input[name=code]', 'a!');
    await p.click(F + '[data-am-approuver]');
    assert.match(await p.textContent(F + '[data-am-err]'), /code/i);
    await p.fill(F + 'input[name=code]', 'ama15');
    await p.fill(F + 'textarea[name=notes]', 'Good fit');
    await p.click(F + '[data-am-approuver]');
    await p.waitForFunction(() => /AMA15/.test(document.querySelector('.mka-etat')?.textContent || ''));
    assert.deepEqual(posts.at(-1), { id: 'a1', action: 'approve', discountCode: 'ama15', notes: 'Good fit' });

    // Refus : confirmation refusée → rien d'envoyé.
    await ouvrir('a1');
    const n = posts.length;
    p.once('dialog', d => d.dismiss());
    await p.click(F + '[data-am-refuser]');
    await p.waitForTimeout(150);
    assert.equal(posts.length, n);

    // Vente manuelle sur un ambassadeur approuvé, montant en dollars converti en centimes.
    await p.keyboard.press('Escape');
    await ouvrir('a2');
    assert.equal(await p.inputValue(F + 'input[name=code]'), 'KOFI10');
    await p.click(F + '[data-am-hors-ligne] summary');
    assert.match(await p.textContent(F), /DC - Boat Party/);
    await p.fill(F + 'input[name=soiree]', 'Paris Night');
    await p.fill(F + 'input[name=billets]', '2');
    await p.fill(F + 'input[name=montant]', '90.50');
    await p.click(F + '[data-am-vente]');
    await p.waitForFunction(() => /Paris Night/.test(document.querySelector('.mka-etat')?.textContent || ''));
    assert.deepEqual(posts.find(x => x.action === 'add_manual_sale'), { id: 'a2', action: 'add_manual_sale', eventName: 'Paris Night', ticketsCount: 2, amountPaidCents: 9050, discountCode: 'KOFI10' });

    // Ambassadeur approuvé : remplacer son code (l'ancien est désactivé chez Stripe par la fonction).
    /* la fiche reste ouverte après une vente ajoutée */
    await p.fill(F + 'input[name=code]', 'kofi10');
    await p.click(F + '[data-am-enregistrer]');
    await p.waitForFunction(() => !document.querySelector('#vz-pan')?.open);
    assert.equal(posts.length, posts.filter(x => x.action !== 'approve' || x.id !== 'a2').length, 'code identique à l’actuel : seules les notes partent');
    assert.deepEqual(posts.at(-1), { id: 'a2', action: 'update_notes', notes: 'Top' });
    await ouvrir('a2');
    await p.fill(F + 'input[name=code]', 'kofivip');
    p.once('dialog', d => { assert.match(d.message(), /KOFI10[\s\S]*KOFIVIP/); d.accept(); });
    await p.click(F + '[data-am-enregistrer]');
    await p.waitForFunction(() => /KOFIVIP/.test(document.querySelector('.mka-etat')?.textContent || ''));
    assert.deepEqual(posts.at(-1), { id: 'a2', action: 'approve', discountCode: 'kofivip', notes: 'Top' });
    assert.match(await p.textContent('.mka-etat'), /KOFI10/);

    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('course : la ligne Elite vient des réglages, chacun est à sa place, une vente ajoutée fait passer devant', async () => {
  let liste = [{ ...AMB[1], id: 'b1', first_name: 'Ama', tickets_sold: 30, tier: 'elite' }, { ...AMB[1], id: 'b2', tickets_sold: 12 }, { ...AMB[1], id: 'b3', first_name: 'Rui', tickets_sold: 0, sales: [] }];
  const p = await ouvrirAdmin(b, srv, { largeur: 390, api: q => (q.url().includes('nom=ambassadeurs') ? json(200, { contenu: { seuil_elite: 20, commission_scout: 5, commission_elite: 8 }, version: 'v' }) : null), routes: {
    '**/.netlify/functions/admin-ambassadors*': r => {
      if (r.request().method() === 'GET') return r.fulfill(json(200, { ambassadors: liste }));
      const c = JSON.parse(r.request().postData()); liste = liste.map(a => (a.id === c.id ? { ...a, tickets_sold: a.tickets_sold + c.ticketsCount } : a)); r.fulfill(json(200, { ok: true }));
    } } });
  await p.goto(srv.url + '/admin#/ambassadeurs');
  await p.waitForSelector('[data-am-seuil="20"]');
  const ordre = () => p.$$eval('[data-am-course] [data-amb]', l => l.map(x => x.dataset.amb));
  const place = () => p.evaluate(() => { const x = s => document.querySelector(s).getBoundingClientRect(), l = x('[data-am-seuil]').left; return ['b1', 'b2'].map(i => { const u = x(`[data-amb="${i}"] u`); return u.left + u.width / 2 > l; }); });
  assert.deepEqual(await ordre(), ['b1', 'b2', 'b3']);
  assert.deepEqual(await place(), [true, false], 'seul Elite a passé la ligne');
  await p.click('[data-am-course] [data-amb="b2"]');
  assert.match(await p.textContent('#vz-pan'), /Encore 8 billets/);
  await p.click('[data-am-hors-ligne] summary');
  await p.fill('#am-soiree', 'Paris'); await p.fill('#am-billets', '25'); await p.fill('#am-montant', '10');
  await p.fill('#am-notes', 'en cours');
  await p.click('[data-am-vente]');
  await p.waitForFunction(() => document.querySelector('[data-am-course] [data-amb]').dataset.amb === 'b2');
  assert.deepEqual(await place(), [true, true]);
  await p.waitForFunction(() => /^37/.test(document.querySelector('#vz-pan dd').textContent));
  assert.equal(await p.inputValue('#am-notes'), 'en cours', 'la saisie en cours survit à la vente ajoutée');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
