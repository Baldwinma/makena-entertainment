// Réglages : règles en phrases (mots modifiables), barre commune aux onglets, e-mail dessiné pendant la saisie, séjours.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire } from './aide-admin.mjs';
import { ROUTES } from './donnees-admin.mjs';

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav?.close(); srv?.close(); });
const ouvrir = async (onglet = '', o = {}) => {
  const base = o.base || baseMemoire(), p = await ouvrirAdmin(nav, srv, { largeur: 390, base, routes: ROUTES, ...o });
  await p.goto(srv.url + '/admin#/reglages' + (onglet && '/' + onglet));
  await p.waitForSelector('[data-rg]');
  return { p, base, lu: cle => JSON.parse(base.m.get(cle).value) };
};
const enregistre = p => p.waitForFunction(() => /tout est enregistré/i.test(document.querySelector('[data-rg-etat]')?.textContent || ''));

test('Règles : un mot changé montre « avant → maintenant », Annuler le remet, seul le document changé est enregistré', async () => {
  const { p, base, lu } = await ouvrir();
  assert.equal(await p.getAttribute('[data-rg-onglet="regles"]', 'aria-selected'), 'true', 'Réglages s’ouvre sur les règles');
  await p.focus('[data-chemin="pourcentage"]');
  await p.click('.ph-mot:has([data-chemin="pourcentage"]) [data-ph-pas="1"]');
  assert.equal(await p.inputValue('[data-chemin="pourcentage"]'), '11');
  assert.match(await p.getAttribute('.ph-mot:has([data-chemin="pourcentage"])', 'class'), /mv-monte/);
  assert.match(await p.textContent('[data-ph-avant="pourcentage"]'), /10.*11/);
  await p.click('.ph-mot:has([data-chemin="pourcentage"]) [data-ph-pas="-1"]');
  assert.match(await p.getAttribute('.ph-mot:has([data-chemin="pourcentage"])', 'class'), /mv-descend/);
  assert.equal(await p.locator('[data-ph-avant]').count(), 0, 'valeur revenue : plus rien à dire');
  assert.match(await p.textContent('[data-rg-etat]'), /tout est enregistré/i);
  await p.fill('[data-chemin="commission_elite"]', '12');
  await p.click('[data-rg-annuler]');
  assert.equal(await p.inputValue('[data-chemin="commission_elite"]'), '8');
  await p.fill('[data-chemin="commission_elite"]', '12');
  await p.click('[data-rg-barre] [data-ad-action="reglage"]');
  await enregistre(p);
  assert.deepEqual([...base.m.keys()].filter(k => /^site:(ambassadeurs|invitations|emails)$/.test(k)), ['site:ambassadeurs']);
  assert.deepEqual(lu('site:ambassadeurs').commission_elite, 12);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Règles : hors bornes, le mot dit pourquoi et rien n’est envoyé ; seuil d’avis et mots interdits rangés dans site:emails sans toucher au reste', async () => {
  const { p, base, lu } = await ouvrir();
  await p.fill('[data-chemin="pourcentage"]', '80');
  await p.click('[data-rg-barre] [data-ad-action="reglage"]');
  assert.match(await p.textContent('[data-rg="ambassadeurs"] [role="alert"]'), /entre 1 et 50/);
  assert.equal(await p.getAttribute('[data-chemin="pourcentage"]', 'aria-invalid'), 'true');
  assert.equal(base.m.size, 0);
  await p.fill('[data-chemin="pourcentage"]', '10');
  await p.fill('[data-chemin="soiree_lendemain.seuil_avis"]', '5');
  await p.click('[data-rg-ouvrir="mots"]');
  await p.fill('.vz-pan [data-chemin="soiree_lendemain.mots_interdits"]', 'arnaque');
  await p.click('.vz-pan [data-ad-action="reglage"]');
  await enregistre(p);
  assert.match(await p.textContent('[data-rg-ouvrir="mots"]'), /arnaque/);
  const s = lu('site:emails').soiree_lendemain;
  assert.deepEqual([s.seuil_avis, s.mots_interdits, s.sujet, s.actif], [5, 'arnaque', 'How was {event}?', true]);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Une seule barre : un changement survit au passage d’un onglet à l’autre et tout part ensemble', async () => {
  const { p, base, lu } = await ouvrir();
  await p.fill('[data-chemin="seuil_elite"]', '30');
  await p.click('[data-rg-onglet="textes"]');
  await p.waitForSelector('[data-rg="textes"]');
  assert.match(p.url(), /#\/reglages\/textes$/);
  await p.fill('[data-rg-chercher]', 'get notified');
  await p.fill('[data-chemin="partage.inscrire"]', 'Join');
  await p.click('[data-rg-barre] [data-ad-action="reglage"]');
  await enregistre(p);
  assert.equal(lu('site:ambassadeurs').seuil_elite, 30);
  assert.equal(lu('site:textes').partage.inscrire, 'Join');
  assert.equal(base.m.has('site:invitations'), false);
  await p.context().close();
});

test('E-mail : l’aperçu suit la saisie, un mot se glisse au curseur, l’e-mail automatique se coupe', async () => {
  const { p, lu } = await ouvrir('emails');
  await p.click('[data-rg-mail="soiree_veille"]');
  await p.fill('.vz-pan [data-chemin="soiree_veille.sujet"]', 'Demain : ');
  await p.click('.vz-pan [data-rg-mot="event"]');
  assert.equal(await p.inputValue('.vz-pan [data-chemin="soiree_veille.sujet"]'), 'Demain : {event}');
  assert.equal(await p.textContent('[data-ma-champ="sujet"]'), 'Demain : la soirée');
  await p.uncheck('.vz-pan [data-chemin="soiree_veille.actif"]');
  await p.click('.vz-pan [data-ad-action="reglage"]');
  await enregistre(p);
  assert.match(await p.textContent('[data-rg-mail="soiree_veille"]'), /Coupé.*Demain : \{event\}|Demain : \{event\}/);
  assert.deepEqual([lu('site:emails').soiree_veille.sujet, lu('site:emails').soiree_veille.actif], ['Demain : {event}', false]);
  /* le lendemain : seuil et mots interdits ne sont montrés que dans Règles */
  await p.click('[data-rg-mail="soiree_lendemain"]');
  assert.equal(await p.locator('.vz-pan [data-chemin="soiree_lendemain.seuil_avis"]').count(), 0);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('E-mails : chaque e-mail du schéma a sa ligne', async () => {
  const { p } = await ouvrir('emails');
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  const attendus = REGLAGES.emails.schema.filter(c => c.type === 'groupe' && !['candidature', 'messages'].includes(c.cle)).map(c => c.cle);
  const vus = await p.$$eval('[data-rg-mail]', l => l.map(x => x.dataset.rgMail));
  assert.deepEqual(attendus.filter(c => !vus.includes(c)), []);
  await p.context().close();
});

test('Séjours : prix sous l’acompte refusé dans le panneau ; masquer, dupliquer (code à ressaisir), supprimer après confirmation nommée', async () => {
  const { p, base, lu } = await ouvrir('sejours');
  await p.click('[data-rg-passes] > summary');
  await p.click('[data-rg-code="PC2026"] [data-vz-aller="sejour"]');
  await p.fill('.vz-pan [data-chemin="chambres[0].prix"]', '10');
  await p.click('.vz-pan [data-ad-action="reglage"]');
  await p.waitForFunction(() => /acompte/i.test(document.querySelector('.vz-pan [data-err-serveur], .vz-pan [data-rp-err]')?.textContent || ''));
  assert.equal(base.m.size, 0);
  await p.fill('.vz-pan [data-chemin="chambres[0].prix"]', '650');
  await p.click('.vz-pan .rg-ranger [data-element-masquer]');
  await p.click('.vz-pan [data-ad-action="reglage"]');
  await enregistre(p);
  assert.equal(lu('site:sejours').sejours[0].masque, true);
  await p.click('[data-rg-code="AS2027"] [data-vz-aller="sejour"]');
  await p.click('.vz-pan .rg-ranger [data-element-dupliquer]');
  assert.equal(await p.inputValue('.vz-pan [data-chemin="code"]'), '');
  await p.fill('.vz-pan [data-chemin="code"]', 'AS2028');
  await p.click('.vz-pan [data-ad-action="reglage"]');
  await enregistre(p);
  assert.deepEqual(lu('site:sejours').sejours.map(s => s.code), ['PC2026', 'AS2027', 'AS2028']);
  let message = ''; p.once('dialog', d => { message = d.message(); d.accept(); });
  await p.click('[data-rg-code="PC2026"] [data-vz-aller="sejour"]');
  await p.click('.vz-pan .rg-ranger [data-element-suppr]');
  assert.match(message, /Punta Cana 2026/);
  assert.equal(await p.locator('[data-rg-sejour]').count(), 2);
  await p.click('[data-rg-barre] [data-ad-action="reglage"]');
  await p.waitForFunction(() => /tout est enregistré/i.test(document.querySelector('[data-rg-etat]').textContent));
  assert.deepEqual(lu('site:sejours').sejours.map(s => s.code), ['AS2027', 'AS2028']);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Phrases et onglets : pas de débordement à 360, 390 et 1280, mots de 44 px nommés, textes d’au moins 13 px', async () => {
  for (const largeur of [360, 390, 1280]) for (const onglet of ['', 'emails', 'sejours', 'textes', 'meta', 'outils']) {
    const { p } = await ouvrir(onglet, { largeur });
    const r = await p.evaluate(() => ({ d: document.documentElement.scrollWidth - innerWidth,
      mots: [...document.querySelectorAll('.ph-mot :is(input,select)')].map(x => [x.getAttribute('aria-label'), x.getBoundingClientRect().height]),
      petits: [...document.querySelectorAll('.rg *')].filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 13).map(x => x.textContent) }));
    assert.ok(r.d <= 0, `${onglet} ${largeur} : déborde de ${r.d}`);
    assert.ok(r.mots.every(([n, h]) => n && h >= 44), JSON.stringify(r.mots));
    assert.deepEqual(r.petits, [], onglet + largeur);
    await p.context().close();
  }
});
