// FAQ automatique (L1) : les soirées d'un guide viennent du programme de sa destination (une seule saisie).
// Une section « auto » se remplit avec les soirées du programme ; {nombre}, {nuits}, {jours} et {soirees}
// dans l'intro, les textes de section et les réponses sont remplacés par les valeurs du programme.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideAuto } from '../netlify/functions/lib/site/guide-auto.mjs';
import page from '../netlify/functions/page.mjs';

const EV = [
  { id: 'welcome-party', nom: 'Welcome Party', date: '2027-06-05', debut: '22:00', fin: '04:00', type: 'nuit', description: 'Opening night.', photo: 'images/a.webp' },
  { id: 'brunch-6', nom: 'RNB Day Party', date: '2027-06-06', debut: '12:00', fin: '20:00', type: 'jour', photo: 'images/b.webp' },
  { id: 'boat', nom: 'Boat Party', date: '2027-06-07', debut: '14:00', fin: '19:00', type: 'bateau' },
];
const FEST = { evenements: EV, page_lien: '/portimao' };

test('section auto : cartes tirées du programme, lien vers la soirée dans le programme', () => {
  const d = guideAuto({ intro: '{nombre} parties', sections: [{ titre: 'Nights', texte: '{nuits} nights', auto: 'nuit', cartes: [{ nom: 'Old', quand: 'x', type: 'nuit' }] }], faq: [] }, FEST);
  const s = d.sections[0];
  assert.equal(s.cartes.length, 1, 'la saisie à la main est remplacée par le programme');
  assert.deepEqual(s.cartes[0], { nom: 'Welcome Party', quand: 'Jun 5, 2027 · 10 PM – 4 AM', type: 'nuit', texte: 'Opening night.', photo: 'images/a.webp', lien: '/portimao#soiree-welcome-party' });
  assert.equal(s.texte, '1 nights');
  assert.equal(d.intro, '3 parties');
});

test('section auto jour : jour et bateau ; tout : toutes les soirées', () => {
  const d = guideAuto({ intro: '', sections: [{ titre: 'Days', texte: '', auto: 'jour', cartes: [] }, { titre: 'All', texte: '', auto: 'tout', cartes: [] }], faq: [] }, FEST);
  assert.deepEqual(d.sections[0].cartes.map(c => c.nom), ['RNB Day Party', 'Boat Party']);
  assert.equal(d.sections[1].cartes.length, 3);
  assert.equal(d.sections[0].cartes[1].quand, 'Jun 7, 2027 · 2 PM – 7 PM');
});

test('réponses : {soirees} = la liste du programme avec la date, {jours} compte jour + bateau', () => {
  const d = guideAuto({ intro: '', sections: [], faq: [{ q: 'Which parties?', r: '{soirees}.' }, { q: 'Days?', r: '{jours} day parties' }] }, FEST);
  assert.equal(d.faq[0].r, 'Welcome Party (June 5), RNB Day Party (June 6) and Boat Party (June 7).');
  assert.equal(d.faq[1].r, '2 day parties');
});

test('sans programme : le guide reste tel quel, jetons compris', () => {
  const c = { intro: '{nombre} parties', sections: [{ titre: 'N', texte: '', auto: 'nuit', cartes: [{ nom: 'Old', quand: 'x', type: 'nuit' }] }], faq: [] };
  assert.deepEqual(guideAuto(c, null), c);
  assert.deepEqual(guideAuto(c, { evenements: [] }), c);
});

test('page FAQ Portimão : soirées et réponses tirées du programme, aucun lien vers les pages soirée archivées', async () => {
  const r = await page(new Request('https://makenaevents.com/afronation-portimao-faq'), {}, async () => null);
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.match(h, /href="\/portimao#soiree-welcome-party"/);
  assert.match(h, /href="\/portimao#soiree-rnb-day-party"/);
  assert.doesNotMatch(h, /href="\/events\/portimao-2027/);
  assert.match(h, /RnB Day Party \(June 12\)/);
  assert.doesNotMatch(h, /\{(nombre|nuits|jours|soirees)\}/);
});
