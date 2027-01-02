// Pages : ce qu'on doit VOIR. Publier depuis la liste (nombre qui descend, ligne qui part, arbre à jour), refus et conflit,
// arbre qui s'ouvre en hauteur, section qui glisse dans le bon sens, compteurs Google, lien inconnu, point sur la photo, archiver.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const appel = (base, q, corps) => traiter(new Request('https://x/.netlify/functions/admin-site' + q, { method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: corps ? JSON.stringify(corps) : undefined }), { base, purger: async () => true }).then(r => r.json());
async function avecBrouillons(ids) {
  const base = baseMemoire();
  for (const id of ids) { const d = await appel(base, '?action=page&id=' + id); await appel(base, '', { action: 'brouillon', id, contenu: d.contenu, version: null }); }
  return base;
}
const apercu = { '**/*?apercu=1': r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><h1>Aperçu</h1>' }) };
const nombre = p => p.textContent('[data-pg-nombre]');

test('publier depuis la liste : le nombre descend, la ligne part, l’arbre suit, puis « Tout est en ligne »', async () => {
  const base = await avecBrouillons(['privacy', 'terms']);
  const p = await ouvrirAdmin(b, srv, { base, largeur: 390, routes: apercu });
  await p.goto(srv.url + '/admin#/');
  await p.click('[data-pg-liste]'); /* téléphone : la loupe ouvre la liste complète */
  await p.waitForSelector('[data-pg-attente="privacy"]');
  assert.equal((await nombre(p)).trim(), '2');
  assert.match(await p.textContent('[data-ad-ligne="privacy"]'), /À publier/);
  await p.click('[data-pg-publier="privacy"]');
  await p.waitForSelector('[data-pg-attente="privacy"]', { state: 'detached' });
  assert.equal((await nombre(p)).trim(), '1');
  assert.doesNotMatch(await p.textContent('[data-ad-ligne="privacy"]'), /À publier/);
  assert.ok(base.m.has('site:page:en:privacy') && !base.m.has('site:brouillon:en:privacy'), 'vraiment publiée');
  await p.click('[data-pg-publier="terms"]');
  await p.waitForFunction(() => /Tout est en ligne/.test(document.querySelector('[data-apercu="pages"]').textContent));
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('publier refusé (champ à corriger, ou quelqu’un d’autre a enregistré) : la ligne reste, le message dit pourquoi', async () => {
  for (const [rep, attendu] of [[{ status: 409, contentType: 'application/json', body: '{"erreur":"conflit","par":"sam","maj":"2026-12-10T09:30:00+00:00"}' }, /sam/], [{ status: 400, contentType: 'application/json', body: '{"erreurs":{"titre":"requis"}}' }, /\S/]]) {
    const p = await ouvrirAdmin(b, srv, { base: await avecBrouillons(['privacy']), routes: apercu, api: q => (q.method() === 'POST' ? rep : null) });
    await p.goto(srv.url + '/admin#/');
    await p.click('[data-pg-publier="privacy"]');
    await p.waitForSelector('[data-ad-etat]:not(:empty)');
    assert.match(await p.textContent('[data-ad-etat]'), attendu);
    assert.ok(await p.isVisible('[data-pg-attente="privacy"]'));
    assert.equal((await nombre(p)).trim(), '1');
    assert.ok(await p.isEnabled('[data-pg-publier="privacy"]'), 'on peut réessayer');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('mouvements : la branche s’ouvre en hauteur, la section suivante vient de droite, la précédente de gauche', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390, sections: 'une', routes: apercu });
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  /* chaque animation lancée est notée : cible et première image */
  await p.addInitScript(() => { window.__a = []; const o = Element.prototype.animate; Element.prototype.animate = function (k, x) { window.__a.push({ n: this.className + '#' + this.id, k: JSON.stringify(k) }); return o.call(this, k, x); }; });
  await p.reload();
  await p.goto(srv.url + '/admin#/');
  await p.click('[data-pg-liste]'); /* téléphone : la loupe ouvre la liste complète */
  await p.waitForSelector('[data-ad-basculer="portimao"]');
  await p.evaluate(() => { window.__a.length = 0; });
  await p.click('[data-ad-basculer="portimao"]');
  assert.ok(await p.evaluate(() => window.__a.some(x => /mka-enf-portimao/.test(x.n) && /height/.test(x.k))), 'hauteur animée');
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-som-tel-suivant]');
  const depart = async () => p.evaluate(() => { const x = window.__a.map(a => /translateX\((-?[\d.]+)/.exec(a.k)).filter(Boolean)[0]; window.__a.length = 0; return x ? Number(x[1]) : 0; });
  await p.waitForTimeout(500); await depart();
  await p.click('[data-som-tel-suivant]');
  assert.ok(await depart() > 0, 'vient de la droite');
  await p.waitForTimeout(400); await depart();
  await p.click('[data-som-tel-precedent]');
  assert.ok(await depart() < 0, 'vient de la gauche');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Google : compteurs et résultat suivent la saisie ; un lien vers une page inconnue est signalé, pas un lien connu', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: apercu });
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.fill('[data-chemin="seo_titre"]', 'x'.repeat(68));
  assert.match(await p.textContent('[data-compteur="seo_titre"]'), /68/);
  assert.ok(await p.$eval('[data-compteur="seo_titre"]', x => x.closest('.pe-compte').classList.contains('pe-compte--trop')));
  await p.fill('[data-chemin="seo_titre"]', 'Notre confidentialité');
  assert.equal(await p.textContent('[data-google-titre]'), 'Notre confidentialité');
  /* accueil : aucun faux signal avec les textes du site */
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('input[list]');
  assert.deepEqual(await p.$$eval('[data-lien-inconnu]', l => l.filter(x => !x.hidden && x.textContent).map(x => x.textContent)), []);
  const lien = p.locator('input[list]').first();
  await lien.evaluate(i => { i.value = '/page-qui-nexiste-pas'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.equal(await p.$$eval('[data-lien-inconnu]', l => l.filter(x => !x.hidden && x.textContent).length), 1);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('photo : on touche l’endroit à garder visible, directement dans le champ ; flèches au clavier ; envoyé avec la page', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390, routes: apercu });
  await p.goto(srv.url + '/admin#/page/dc-welcome-party');
  const zone = p.locator('.mka-champ:has([data-chemin="photo"]) [data-photo-point]');
  await p.waitForSelector('.mka-champ:has([data-chemin="photo"]) [data-photo-point]');
  await zone.evaluate(x => { x.scrollIntoView({ block: 'end' }); scrollBy(0, 100); }) /* au-dessus de la barre Enregistrer */;
  await p.waitForFunction(() => { const i = document.querySelector('.mka-champ:has([data-chemin="photo"]) [data-photo-point] img'); return i.complete && i.naturalWidth > 0; });
  const z = await zone.locator('img').boundingBox();
  await zone.locator('img').click({ position: { x: z.width * .25, y: z.height * .75 + .5 }, force: true });
  assert.equal(await zone.locator('.mka-centre-point').evaluate(x => `${Math.round(parseFloat(x.style.left))} ${Math.round(parseFloat(x.style.top))}`), '25 75');
  await p.keyboard.press('ArrowRight');
  await p.click('[data-ad-action="brouillon"]');
  await p.waitForSelector('.mka-etat--ok');
  assert.equal(p.requetes.find(r => r.corps?.action === 'brouillon').corps.contenu.photo_centre, '27 75');
  assert.match(await p.textContent('[data-pe-etat]'), /À publier/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('archiver : bouton rouge, confirmation qui nomme la page, annuler ne fait rien ; état de la page à jour à chaque geste', async () => {
  const base = baseMemoire();
  const p = await ouvrirAdmin(b, srv, { base, routes: apercu });
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-chemin="titre"]');
  assert.match(await p.textContent('[data-pe-etat]'), /En ligne/);
  await p.fill('[data-chemin="titre"]', 'Autre');
  assert.match(await p.textContent('[data-pe-etat]'), /Pas enregistrée/);
  await p.click('[data-ad-action="publier"]');
  await p.waitForFunction(() => /En ligne/.test(document.querySelector('[data-pe-etat]').textContent));
  assert.match(await p.getAttribute('[data-ad-action="archiver"]', 'class'), /vz-bt--mal/);
  await p.click('[data-ad-action="archiver"]');
  assert.match(await p.textContent('[data-pg-confirmer]'), /Privacy Policy|Autre/);
  await p.click('[data-pg-non]');
  assert.ok(!p.requetes.some(r => r.corps?.action === 'archiver'));
  await p.click('[data-ad-action="archiver"]');
  await p.click('[data-pg-oui]');
  await p.waitForSelector('[data-ad-arbre]');
  assert.ok(p.requetes.some(r => r.corps?.action === 'archiver'));
  assert.match(await p.textContent('[data-ad-etat]'), /Page archivée/, 'le message reste une fois la liste affichée');
  assert.deepEqual(p.errs, []);
  await p.context().close();
  /* l'accueil ne s'archive pas */
  const q = await ouvrirAdmin(b, srv, { routes: apercu });
  await q.goto(srv.url + '/admin#/page/accueil');
  await q.waitForSelector('[data-ad-action="retablir"]', { state: 'attached' });
  assert.equal(await q.locator('[data-ad-action="archiver"]').count(), 0);
  await q.context().close();
});

test('Links : ouvrir la page n’est pas une modification', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: apercu });
  await p.goto(srv.url + '/admin#/page/liens');
  await p.waitForSelector('[data-lk-liste="destinations"] > li');
  assert.match(await p.textContent('[data-pe-etat]'), /En ligne/);
  await p.context().close();
});
