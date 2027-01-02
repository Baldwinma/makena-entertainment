// Centre des photos : un point « x y » (pourcentages) choisi dans l'admin, gardé à côté de la photo (« <cle>_centre »),
// appliqué partout où la photo est affichée (fond ou <img>), sur ordinateur et mobile.
import './horloge.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rendrePage } from '../netlify/functions/lib/site/rendu.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';
import { centres, styleCentres } from '../netlify/functions/lib/site/centres.mjs';

const SUPA = 'https://abc.supabase.co';
const PHOTO = SUPA + '/storage/v1/object/public/site/envois/plage.webp';
let ancien;
before(() => { ancien = process.env.SUPABASE_URL; process.env.SUPABASE_URL = SUPA; });
after(() => { if (ancien === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = ancien; });
const commun = () => completer(MODELES.commun.schema, DEFAUTS.commun);
const bloc = html => (html.match(/<style id="mk-centres">([\s\S]*?)<\/style>/) || [])[1] || '';

test('centres : relevés à toutes profondeurs, valeurs invalides ignorées', () => {
  const m = centres({ a: { photo: '/x.webp', photo_centre: '20 80' }, l: [{ image: '/y.webp', image_centre: '0 100' }, { photo: '/z.webp', photo_centre: '1 2;}' }, { photo: '/w.webp', photo_centre: '200 5' }] });
  assert.deepEqual([...m], [['/x.webp', '20% 80%'], ['/y.webp', '0% 100%']]);
});

test('style : fond (attribut ou style) et <img>, adresse protégée', () => {
  const css = styleCentres(new Map([['/a".webp', '10% 30%']]));
  assert.match(css, /\[style\*="\/a\\22 \.webp"\]/);
  assert.match(css, /img\[src="\/a\\22 \.webp"\]/);
  assert.match(css, /object-position:10% 30%/);
  assert.match(css, /background-position:10% 30%/);
  assert.equal(styleCentres(new Map()), '');
  assert.doesNotMatch(styleCentres(new Map([['/a</style>.webp', '1% 1%']])), /<\/style>/);
});

test('page destination : la photo du haut prend son centre', () => {
  const d = completer(MODELES.festival.schema, { ...DEFAUTS.dc, photo_haut: PHOTO, photo_haut_centre: '25 75' });
  const html = rendrePage({ id: 'dc', modele: 'festival', chemin: '/dc' }, d, { commun: commun() });
  const css = bloc(html);
  /* photo de l'admin : servie à la taille de l'écran, le centre la reconnaît quelle que soit la largeur */
  const servie = `/.netlify/images?url=${encodeURIComponent(PHOTO)}&w=`;
  assert.ok(html.includes(`background-image:url(${servie.replace('&', '&amp;')}1600)`));
  assert.ok(css.includes(`[style*="${servie}"]`), css);
  assert.match(css, /background-position:25% 75%\s*!important/);
});

test('sans centre : aucun bloc de style ajouté', () => {
  const d = completer(MODELES.festival.schema, DEFAUTS.dc);
  const html = rendrePage({ id: 'dc', modele: 'festival', chemin: '/dc' }, d, { commun: commun() });
  assert.equal(html.includes('mk-centres'), false);
});
