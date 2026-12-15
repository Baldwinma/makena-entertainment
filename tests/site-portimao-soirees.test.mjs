import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { rendu, RACINE } from './aide.mjs';
import page from '../netlify/functions/page.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const sans = async () => null;
const ANCIENNES = {
  '/wet-dreams-pool-party-portimao': '/events/portimao-wet-dreams',
  '/french-connection-portimao': '/events/portimao-french-connection',
  '/festival-kick-off-portimao': '/events/portimao-festival-kick-off',
  '/makena-boat-party-portimao': '/events/portimao-makena-boat-party',
  '/all-white-party-portimao': '/events/portimao-all-white-party',
  '/rep-your-flag-portimao': '/events/portimao-sexiest-pre-game',
  '/afro-beats-vs-amapiano-portimao': '/events/portimao-afro-beats-vs-amapiano',
  '/rnb-old-school-day-party-portimao': '/events/portimao-rnb-old-school',
  '/caribbean-energy-portimao': '/events/portimao-soca-reggaeton-kompa',
  '/where-tall-people-meet-portimao': '/events/portimao-where-tall-people-meet',
  '/red-flag-party-portimao': '/events/portimao-red-flag-party',
  '/all-orange-day-party-portimao': '/events/portimao-all-orange-day-party',
  '/makena-closing-party-portimao': '/events/portimao-makena-closing-party'.replace('makena-', ''),
  '/makena-all-packages-portimao': '/afronation',
  '/dc-packages': '/afro-plus-dc',
};

test('anciennes pages Portimão et packages 2026 : 301 vers la nouvelle adresse', async () => {
  for (const [ancien, neuf] of Object.entries(ANCIENNES)) {
    for (const a of [ancien, ancien + '.html']) {
      const r = await page(new Request('https://makenaevents.com' + a), {}, sans);
      assert.equal(r.status, 301, a);
      assert.equal(r.headers.get('location'), neuf, a);
    }
  }
  for (const f of ['event-detail.html', 'dc-packages.html', 'makena-all-packages-portimao.html']) assert.ok(!existsSync(join(RACINE, f)), f);
});

for (const neuf of Object.values(ANCIENNES).filter(c => c.startsWith('/events/'))) {
  test(`${neuf} : soirée passée, affiche présente, renvoi vers l'édition 2027`, async () => {
    const h = await rendu(neuf);
    assert.ok(h, 'rendue');
    const d = DEFAUTS[`page:${neuf.slice(8)}`] || Object.values(DEFAUTS).find(x => x && x.slug === neuf.slice(8));
    assert.ok(d, 'données');
    assert.ok(existsSync(join(RACINE, d.photo)), d.photo);
    assert.match(h, /This party is over/);
    assert.match(h, /href="\/afronation"/);
  });
}
