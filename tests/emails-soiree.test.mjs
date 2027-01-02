// E-mails d'une soirée : sa photo, ses détails (date, heure, lieu, plan) et la petite liste ; chacun se coupe dans l'Admin.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
process.env.SITE_URL = 'https://makenaevents.com';
const { corps } = require('../netlify/functions/rappels-soirees.js'), mails = require('../netlify/functions/lib/emails-site.js'), groupes = require('../netlify/functions/lib/groupes.js');
const { fichesSoirees, soireeMail, lignesSoiree } = require('../netlify/functions/lib/soiree-mail.js');
const png = async () => { const o = Buffer.alloc(24); o.write('\x89PNG', 0, 'latin1'); o.writeUInt32BE(200, 16); o.writeUInt32BE(66, 20); return new Response(o); };
const V = { event: 'Boat <Party>', name: 'Ana', date: 'June 5, 2027', time: '2 PM', venue: 'Marina' };
const FICHE = { date: 'Saturday, June 5, 2027', heure: '2 PM – 7 PM', lieu: 'Marina', adresse: '1 Quay St', tenue: 'All white', artistes: ['DJ <A>', 'DJ B'] };

test('fiches : photo, date et heure viennent des pages du site', async () => {
  const f = (await fichesSoirees({ lire: async () => null })).get('pt27_welcome_party');
  assert.match(f.photo, /welcome-party/); assert.equal(f.date, 'Saturday, June 5, 2027'); assert.match(f.heure, /10 ?PM/i); assert.match(f.chemin, /^\/portimao#soiree-/);
  const s = await soireeMail('pt27_welcome_party', { fiches: async () => new Map([['pt27_welcome_party', f]]), lire: png });
  assert.match(s.photo, /\.netlify\/images\?url=.*welcome-party.*&w=1200&fm=jpg/); assert.deepEqual(s.details.map(x => x[0]), ['Date', 'Time']);
});
test('pages en panne : aucune fiche, l’e-mail part avec les détails du billet', async () => {
  assert.equal((await soireeMail('x', { fiches: async () => new Map(), repli: V })).photo, '');
  const m = corps(mails.emails().soiree_jour, V, 'https://x.co');
  assert.match(m.html, /June 5, 2027/); assert.match(m.html, /Marina/); assert.doesNotMatch(m.html, /\.netlify\/images/);
});
test('veille et jour J : photo, détails échappés, plan, liste ; lendemain : photo sans détails', () => {
  for (const k of ['soiree_veille', 'soiree_jour']) {
    const h = corps(mails.emails()[k], V, 'https://x.co', null, { photo: 'https://makenaevents.com/p.jpg', fiche: FICHE }).html;
    assert.match(h, /p\.jpg/); assert.match(h, /1 Quay St/); assert.match(h, /google\.com\/maps\/search\/\?api=1&amp;query=Marina%2C%201%20Quay%20St/); assert.match(h, /All white/); assert.match(h, /DJ &lt;A&gt;, DJ B/); assert.match(h, /✓/); assert.doesNotMatch(h, /<Party>|<A>/);
  }
  const h = corps(mails.emails().soiree_lendemain, V, 'https://x.co', n => 'https://x.co/' + n, { photo: 'https://makenaevents.com/p.jpg', fiche: FICHE }).html;
  assert.match(h, /p\.jpg/); assert.doesNotMatch(h, /Dress code|✓/);
});
test('coupés dans l’Admin : ni photo ni liste', () => {
  const h = corps({ ...mails.emails().soiree_jour, photo: false, conseils_voir: false }, V, 'https://x.co', null, { photo: 'https://makenaevents.com/p.jpg', fiche: FICHE }).html;
  assert.doesNotMatch(h, /p\.jpg|✓/);
});
test('paiement groupé : photo et détails de la soirée', () => {
  const h = groupes.message('groupe_invite', { name: 'Bo', organizer: 'Ana', event: 'Boat', amount: '€39', deadline: 'Fri', count: '3' }, 'https://x.co', '', '', { photo: 'https://makenaevents.com/p.jpg', details: lignesSoiree(FICHE) }).html;
  assert.match(h, /p\.jpg/); assert.match(h, /Saturday, June 5/);
});
