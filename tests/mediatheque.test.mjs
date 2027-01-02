// Médiathèque unique : une photo ou vidéo envoyée une fois (jamais en double dans le stockage), décrite une fois
// dans Commun → Médiathèque, puis réutilisée par étiquette dans les galeries (accueil, festivals, trips).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { etendreGaleries } from '../netlify/functions/lib/site/mediatheque.mjs';
import { traiterImages } from '../netlify/functions/lib/site/images.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const JETON = createAdminToken('lea');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(32)]);
const MED = [
  { photo: 'images/accueil/boat.webp', alt: 'Boat party', video: '', etiquettes: 'portimao, bateau' },
  { photo: 'images/accueil/wet.webp', alt: 'Pool party', video: 'https://sb.test/storage/v1/object/public/site/envois/p.mp4', etiquettes: 'Punta-Cana' },
  { photo: 'images/accueil/white.webp', alt: 'All white', video: '', etiquettes: 'portimao' },
];

test('admin : médiathèque dans Commun et étiquette sur chaque galerie (accueil, festival, trip)', () => {
  const m = MODELES.commun.schema.find(c => c.cle === 'mediatheque');
  assert.deepEqual(m?.champs.map(c => [c.cle, c.type]), [['photo', 'image'], ['alt', 'texte'], ['video', 'video'], ['etiquettes', 'texte']]);
  for (const mod of ['accueil', 'festival', 'voyage']) assert.equal(MODELES[mod].schema.find(c => c.cle === 'galerie_etiquette')?.type, 'texte', mod);
});

test('galerie : ses propres photos puis celles de la médiathèque qui portent l’étiquette (sans casse, sans doublon)', () => {
  const d = { titre: 'x', galerie: [{ photo: 'images/accueil/boat.webp', alt: 'Boat party' }], galerie_etiquette: 'Portimao' };
  const r = etendreGaleries(d, MED);
  assert.deepEqual(r.galerie.map(g => g.alt), ['Boat party', 'All white']);
  assert.equal(d.galerie.length, 1, 'contenu d’origine intact');
  assert.deepEqual(etendreGaleries({ galerie: [], galerie_etiquette: 'punta-cana' }, MED).galerie, [{ photo: 'images/accueil/wet.webp', alt: 'Pool party', video: MED[1].video }]);
  const sans = { galerie: [], galerie_etiquette: '' };
  assert.equal(etendreGaleries(sans, MED), sans);
});

test('envoi : un fichier déjà dans la médiathèque n’est pas stocké une deuxième fois', async () => {
  const appels = [];
  const f = async (url, o = {}) => {
    appels.push({ url, methode: o.method, corps: o.body });
    if (url.includes('/object/list/')) { const q = JSON.parse(o.body).search; return new Response(JSON.stringify([{ name: `2026-11-ancien-${q}.webp` }])); }
    return new Response('{}');
  };
  const req = () => new Request('https://x/a', { method: 'POST', body: WEBP, headers: { authorization: 'Bearer ' + JETON, 'content-type': 'image/webp', 'x-nom': 'Nouveau nom' } });
  const r = await traiterImages(req(), { env: ENV, f });
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.deja, true);
  assert.match(d.url, /\/object\/public\/site\/envois\/2026-11-ancien-[0-9a-f]{10}\.webp$/);
  assert.equal(appels.filter(a => a.methode === 'POST' && !a.url.includes('/list/')).length, 0, 'aucun envoi');
});
