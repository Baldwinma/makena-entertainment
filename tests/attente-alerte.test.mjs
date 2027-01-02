// Liste d'attente : quand une place revient sur une soirée complète (remboursement, part de groupe non payée, stock
// augmenté dans l'admin…), la fonction planifiée (chaque heure) envoie un e-mail à chaque inscrit pas encore prévenu,
// avec le lien vers la soirée. Un inscrit n'est prévenu qu'une fois ; un envoi raté repart à l'heure suivante.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com' });
const { traiterAttente } = require('../netlify/functions/attente-alerte.js');
const emails = require('../netlify/functions/lib/emails-site.js');

const ligne = (billet, email, extra = {}) => ({ key: `site:liste:attente:${billet}:${email.slice(0, 3)}`, value: JSON.stringify({ email, liste: 'attente:' + billet, t: '2026-12-01T10:00:00.000Z', ...extra }) });
const LIBRE = { soldOut: false, activeTier: { id: 'tier_2', name: 'Early Bird' } };
const COMPLET = { soldOut: true, activeTier: null };
const DISPO = { pt27_welcome_party: LIBRE, pt27_closing_night: COMPLET };
const dispo = async id => DISPO[id] || null;
const liens = async () => new Map([['pt27_welcome_party', '/portimao#soiree-welcome-party']]);
const noms = async () => new Map([['pt27_welcome_party', 'Welcome Party']]);
const base = () => fausseBase({ app_settings: [
  ligne('pt27_welcome_party', 'ana@x.co'),
  ligne('pt27_welcome_party', 'bob@x.co', { alerte: '2026-12-10T10:00:00.000Z' }),
  ligne('pt27_closing_night', 'cat@x.co'),
  { key: 'site:liste:notif:paris:abc', value: JSON.stringify({ email: 'dan@x.co', liste: 'notif:paris' }) },
] }, { reel: true });
const valeur = (b, debut) => JSON.parse(b.tables.app_settings.find(l => l.key.startsWith(debut)).value);

test('place revenue : e-mail aux seuls inscrits pas encore prévenus de cette soirée, puis marqués', async () => {
  const b = base(), mails = [];
  const r = await traiterAttente(b, { charger: async () => true, envoyer: async m => { mails.push(m); }, dispo, liens, noms, maintenant: new Date('2026-12-16T12:00:00Z') });
  assert.deepEqual(mails.map(m => m.to), ['ana@x.co']);
  assert.match(mails[0].subject, /Welcome Party/);
  assert.ok(mails[0].html.includes('https://makenaevents.com/portimao#soiree-welcome-party'));
  assert.equal(mails[0].cle, 'attente-pt27_welcome_party-ana');
  assert.equal(valeur(b, 'site:liste:attente:pt27_welcome_party:ana').alerte, '2026-12-16T12:00:00.000Z');
  assert.equal(valeur(b, 'site:liste:attente:pt27_welcome_party:ana').email, 'ana@x.co', 'inscription gardée');
  assert.equal(valeur(b, 'site:liste:attente:pt27_closing_night').alerte, undefined, 'soirée encore complète : rien');
  assert.equal(r.envoyes, 1);
  await traiterAttente(b, { charger: async () => true, envoyer: async m => { mails.push(m); }, dispo, liens, noms });
  assert.equal(mails.length, 1, 'jamais deux fois');
});

test('envoi raté : pas marqué, repart au passage suivant ; soirée inconnue ou passée : rien', async () => {
  const b = base();
  const r = await traiterAttente(b, { charger: async () => true, envoyer: async () => { throw new Error('Resend 500'); }, dispo, liens, noms });
  assert.equal(r.erreurs, 1);
  assert.equal(valeur(b, 'site:liste:attente:pt27_welcome_party:ana').alerte, undefined);
  const mails = [];
  await traiterAttente(b, { charger: async () => true, envoyer: async m => { mails.push(m); }, dispo: async () => null, liens, noms });
  assert.equal(mails.length, 0);
});

test('sans lien de page : le lien mène à l’accueil des billets', async () => {
  const b = base(), mails = [];
  await traiterAttente(b, { charger: async () => true, envoyer: async m => { mails.push(m); }, dispo, liens: async () => new Map(), noms });
  assert.ok(mails[0].html.includes('href="https://makenaevents.com/"'));
});

test('e-mail modifiable dans Réglages › E-mails, fonction planifiée chaque heure, admin voit qui a été prévenu', async () => {
  assert.ok(emails.DEFAUTS_EMAILS.attente && emails.DEFAUTS_EMAILS.attente.sujet.includes('{event}'));
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  assert.ok(REGLAGES.emails.schema.some(c => c.cle === 'attente'));
  assert.match(readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8'), /\[functions\."attente-alerte"\]\s+schedule = "\d+ \* \* \* \*"/);
  const { regrouper } = require('../netlify/functions/admin-listes.js');
  const l = regrouper([ligne('pt27_welcome_party', 'bob@x.co', { alerte: '2026-12-10T10:00:00.000Z' })]);
  assert.equal(l[0].inscrits[0].alerte, '2026-12-10T10:00:00.000Z');
});

test('lien de chaque soirée : programme publié de la destination, ancre #soiree-<id>', async () => {
  const { liensSoirees } = await import('../netlify/functions/lib/site/contenu.mjs');
  const portimao = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
  const liensP = await liensSoirees(async k => (k === 'site:page:en:portimao' ? JSON.stringify(portimao) : null));
  const ev = portimao.evenements.find(e => e.billet_id === 'pt27_sunday_funday');
  assert.match(liensP.get('pt27_sunday_funday'), new RegExp(`^/[\\w/-]*#soiree-${ev.id}$`));
  const { liensSoirees: liensCjs } = require('../netlify/functions/lib/noms-soirees.js');
  assert.ok((await liensCjs({ lire: async () => { throw new Error('panne'); } })) instanceof Map, 'base en panne : jamais d’erreur');
});

test('soirée déjà passée (date du catalogue) : jamais d’alerte, même si des places restent', async () => {
  const b = fausseBase({ app_settings: [ligne('welcome_party', 'eve@x.co')] }, { reel: true }), mails = [];
  const r = await traiterAttente(b, { charger: async () => true, envoyer: async m => { mails.push(m); }, dispo: async () => LIBRE, liens, noms, maintenant: new Date('2026-12-16T12:00:00Z') });
  assert.equal(mails.length, 0);
  assert.equal(r.envoyes, 0);
});

test('soirée finie dans la nuit : plus d’alerte dès sa fin, même si la vente ferme plus tard', async () => {
  const essai = async quand => {
    const b = fausseBase({ app_settings: [ligne('pt27_welcome_party', 'eve@x.co')] }, { reel: true }), mails = [];
    await traiterAttente(b, { charger: async () => true, envoyer: async m => { mails.push(m); }, dispo, liens, noms, maintenant: new Date(quand) });
    return mails.length;
  };
  assert.equal(await essai('2027-06-05T18:00:00Z'), 1, 'avant la fin : la place sert encore');
  assert.equal(await essai('2027-06-06T12:00:00Z'), 0);
});
