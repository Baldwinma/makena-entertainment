// Écran « Ambassadeurs » : filtre par statut, approbation avec code et notes, refus confirmé, vente manuelle, notes.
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

test('ambassadeurs : filtre, approbation, refus confirmé, vente manuelle, notes', async () => {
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
    assert.match(await p.textContent('[data-amb="a1"] summary'), /<i>Ama<\/i>/);
    assert.match(await p.textContent('[data-amb="a2"] summary'), /KOFI10/);
    await p.selectOption('#am-statut', 'approved');
    await p.waitForFunction(() => !document.querySelector('[data-amb="a1"]'));
    assert.match(gets.at(-1), /status=approved/);
    await p.selectOption('#am-statut', '');
    await p.waitForSelector('[data-amb="a1"]');

    // Approbation : code facultatif (proposé par la fonction) mais au bon format ; la fonction crée le code Stripe et envoie l'e-mail.
    await p.click('[data-amb="a1"] summary');
    await p.fill('[data-amb="a1"] input[name=code]', 'a!');
    await p.click('[data-amb="a1"] [data-am-approuver]');
    assert.match(await p.textContent('[data-amb="a1"] .ad-err'), /code/i);
    await p.fill('[data-amb="a1"] input[name=code]', 'ama15');
    await p.fill('[data-amb="a1"] textarea[name=notes]', 'Good fit');
    await p.click('[data-amb="a1"] [data-am-approuver]');
    await p.waitForFunction(() => /AMA15/.test(document.querySelector('.ad-etat')?.textContent || ''));
    assert.deepEqual(posts.at(-1), { id: 'a1', action: 'approve', discountCode: 'ama15', notes: 'Good fit' });

    // Refus : confirmation refusée → rien d'envoyé.
    await p.click('[data-amb="a1"] summary');
    const n = posts.length;
    p.once('dialog', d => d.dismiss());
    await p.click('[data-amb="a1"] [data-am-refuser]');
    await p.waitForTimeout(150);
    assert.equal(posts.length, n);

    // Vente manuelle sur un ambassadeur approuvé, montant en dollars converti en centimes.
    await p.click('[data-amb="a2"] summary');
    assert.match(await p.textContent('[data-amb="a2"]'), /DC - Boat Party/);
    await p.fill('[data-amb="a2"] input[name=soiree]', 'Paris Night');
    await p.fill('[data-amb="a2"] input[name=billets]', '2');
    await p.fill('[data-amb="a2"] input[name=montant]', '90.50');
    await p.click('[data-amb="a2"] [data-am-vente]');
    await p.waitForFunction(() => /Paris Night/.test(document.querySelector('.ad-etat')?.textContent || ''));
    assert.deepEqual(posts.find(x => x.action === 'add_manual_sale'), { id: 'a2', action: 'add_manual_sale', eventName: 'Paris Night', ticketsCount: 2, amountPaidCents: 9050, discountCode: 'KOFI10' });

    // Ambassadeur approuvé : remplacer son code (l'ancien est désactivé chez Stripe par la fonction).
    if (!(await p.evaluate(() => document.querySelector('[data-amb="a2"]').open))) await p.click('[data-amb="a2"] summary');
    await p.fill('[data-amb="a2"] input[name=code]', 'kofi10');
    await p.click('[data-amb="a2"] [data-am-code]');
    assert.equal(posts.length, posts.filter(x => x.action !== 'approve' || x.id !== 'a2').length, 'code identique à l’actuel : rien envoyé');
    await p.fill('[data-amb="a2"] input[name=code]', 'kofivip');
    await p.click('[data-amb="a2"] [data-am-code]');
    await p.waitForFunction(() => /KOFIVIP/.test(document.querySelector('.ad-etat')?.textContent || ''));
    assert.deepEqual(posts.at(-1), { id: 'a2', action: 'approve', discountCode: 'kofivip', notes: 'Top' });
    assert.match(await p.textContent('.ad-etat'), /KOFI10/);

    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
