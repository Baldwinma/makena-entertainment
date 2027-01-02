// Une photo envoyée dans l'admin est une adresse Supabase complète : elle ne doit pas être préfixée par le domaine du site.
import './horloge.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rendrePage } from '../netlify/functions/lib/site/rendu.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';

const SUPA = 'https://abc.supabase.co';
const PHOTO = SUPA + '/storage/v1/object/public/site/images/x.webp';
let ancien;
before(() => { ancien = process.env.SUPABASE_URL; process.env.SUPABASE_URL = SUPA; });
after(() => { if (ancien === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = ancien; });

const commun = () => completer(MODELES.commun.schema, DEFAUTS.commun);
const og = html => html.match(/property="og:image" content="([^"]+)"/)[1];
const ldImages = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => JSON.stringify(JSON.parse(m[1])).match(/"image":(\[[^\]]*\]|"[^"]*")/g) || []);

for (const [id, modele, champ] of [['dc-welcome-party', 'evenement', 'photo'], ['dc', 'festival', 'photo_haut']]) {
  test(`${modele} : une photo Supabase reste une adresse valide (partage et Google)`, () => {
    const d = completer(MODELES[modele].schema, { ...DEFAUTS[id], [champ]: PHOTO, image_partage: '' });
    const html = rendrePage({ id, modele, chemin: '/x' }, d, { commun: commun() });
    assert.equal(og(html), PHOTO);
    const imgs = ldImages(html);
    assert.ok(imgs.length, 'des images JSON-LD');
    for (const i of imgs) assert.ok(!i.includes('makenaevents.comhttp'), i);
  });
}

test('accueil : une photo Supabase dans les soirées à venir reste valide dans le JSON-LD', () => {
  const d = completer(MODELES.accueil.schema, DEFAUTS.accueil);
  const html = rendrePage({ id: 'accueil', modele: 'accueil', chemin: '/' }, JSON.parse(JSON.stringify(d).replaceAll('/images/accueil/', PHOTO.replace('x.webp', ''))), { commun: commun() });
  assert.ok(!html.includes('makenaevents.comhttp'));
});

test('logo de marque Supabase : JSON-LD Organization valide', () => {
  const c = commun(); c.marque.logo = PHOTO;
  const html = rendrePage({ id: 'accueil', modele: 'accueil', chemin: '/' }, completer(MODELES.accueil.schema, DEFAUTS.accueil), { commun: c });
  assert.ok(!html.includes('makenaevents.comhttp'));
});

test('une image locale reste préfixée par le domaine', () => {
  const d = completer(MODELES.evenement.schema, { ...DEFAUTS['dc-welcome-party'], photo: '/images/accueil/boat.webp' });
  const html = rendrePage({ id: 'e', modele: 'evenement', chemin: '/x' }, d, { commun: commun() });
  assert.equal(og(html), 'https://makenaevents.com/images/accueil/boat.webp');
});
