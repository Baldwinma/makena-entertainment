// Phrase d'urgence d'une soirée (champs « fomo » et « fomo_fin » de sa page) : la même dans The Programme et en haut de sa landing.
// Vide, date de fin dépassée ou soirée passée : rien ne s'affiche, et le cache de la page expire à cette date.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { completer, valider } from '../netlify/functions/lib/site/champs.mjs';
import { programmeAuto } from '../netlify/functions/lib/site/programme-auto.mjs';
import { phraseFomo } from '../netlify/functions/lib/site/modeles/fomo.mjs';
import { cacheCdn } from '../netlify/functions/page.mjs';

const lire = n => JSON.parse(readFileSync(new URL(`../donnees/pages/${n}.json`, import.meta.url)));
const P = lire('portimao'), W = lire('portimao-2027-welcome-party');
const ctx = { base: 'https://makenaevents.com', url: 'https://makenaevents.com/x', page: { chemin: '/x' }, marque: { nom: 'Makena', nom_long: 'Makena Entertainment' }, repertoire: {} };
const TXT = '€15 until Sunday 31 January <b>';
const landing = o => MODELES.evenement.rendre(completer(MODELES.evenement.schema, { ...W, date: '2099-06-05', landing: true, ...o }), ctx).corps;
const festival = evs => MODELES.festival.rendre(completer(MODELES.festival.schema, { ...P, evenements: evs }), ctx).corps;
const carte = (h, id) => h.split(`data-id="${id}"`)[1].split('</article>')[0];

test('phraseFomo : affichée jusqu’au dernier jour compris, jamais après, ni pour une soirée passée', () => {
  const d = { fomo: ' Now or never ', fomo_fin: '2027-01-31', date: '2027-06-05' };
  assert.equal(phraseFomo(d, '2027-01-31'), 'Now or never');
  assert.equal(phraseFomo(d, '2027-02-01'), '');
  assert.equal(phraseFomo({ ...d, fomo_fin: '' }, '2027-06-05'), 'Now or never');
  assert.equal(phraseFomo({ ...d, fomo_fin: '' }, '2027-06-06'), '');
  assert.equal(phraseFomo({ ...d, statut: 'passe' }, '2027-01-01'), '');
  assert.equal(phraseFomo({}, '2027-01-01'), '');
});

test('admin : la phrase et sa date de fin suivent la description, dans la soirée et dans le programme', () => {
  for (const [champs, apres] of [[MODELES.evenement.schema, 'accroche'], [MODELES.festival.schema.find(c => c.cle === 'evenements').champs, 'description']]) {
    const i = champs.findIndex(c => c.cle === apres);
    assert.deepEqual(champs.slice(i + 1, i + 3).map(c => [c.cle, c.type]), [['fomo', 'texte'], ['fomo_fin', 'date']]);
  }
  const base = completer(MODELES.evenement.schema, W);
  assert.equal(JSON.stringify(valider(MODELES.evenement.schema, { ...base, fomo: 'x'.repeat(71) })).includes('fomo'), true);
});

test('landing : phrase au-dessus du prix, texte échappé ; vide ou expirée : rien', () => {
  const h = landing({ fomo: TXT });
  assert.match(h, /<p class="ld-fomo"><i aria-hidden="true"><\/i><span>€15 until Sunday 31 January &lt;b&gt;<\/span><\/p>/);
  assert.ok(h.indexOf('ld-fomo') < h.indexOf('ld-cta'));
  assert.doesNotMatch(landing({ fomo: '' }), /ld-fomo/);
  assert.doesNotMatch(landing({ fomo: TXT, fomo_fin: '2020-01-01' }), /ld-fomo/);
});

test('The Programme : phrase sur la bonne carte seulement, avant les billets', () => {
  const [a, b] = P.evenements.map(x => ({ ...x, date: '2099-06-05' }));
  const h = festival([{ ...a, fomo: TXT }, b]);
  assert.match(carte(h, a.id), /<p class="fs-fm"><i aria-hidden="true"><\/i><span>€15 until Sunday 31 January &lt;b&gt;<\/span><\/p>/);
  assert.doesNotMatch(carte(h, b.id), /fs-fm"/);
});

test('une seule saisie : la phrase de la page soirée va au programme, sans reprendre l’ancienne date de la ligne', () => {
  const page = { _id: 'a', _chemin: '/events/a', nom: 'A', date: '2027-06-06', festival: { lien: '/portimao' }, fomo: 'Last call' };
  const f = { debut: '2027-06-05', fin: '2027-06-13', evenements: [{ id: 'a', page: '/events/a', fomo: 'Old', fomo_fin: '2026-01-01' }] };
  const [l] = programmeAuto(f, ['/portimao'], { a: page });
  assert.deepEqual([l.fomo, l.fomo_fin], ['Last call', '']);
});

test('cache : la page expire le lendemain du dernier jour de la phrase', () => {
  const now = Date.parse('2027-01-20T00:00:00Z');
  assert.match(cacheCdn({ fomo_fin: '2027-01-31', date: '2027-06-05' }, now), new RegExp(`s-maxage=${12 * 86400},`));
});
