// Menu : « Trips » devient un groupe dépliable avec les voyages publiés ; plus de bandeau « Makena is events first ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

test('menu : Trips regroupe les voyages (à venir d’abord) puis « All trips »', async () => {
  const html = await rendu('/sign-up');
  const grp = [...html.matchAll(/<details class="mk-menu-grp"[^>]*><summary>[\s\S]*?<span class="mk-menu-l">([^<]+)<\/span><\/summary><div class="mk-menu-sub">([\s\S]*?)<\/div><\/details>/g)];
  const trips = grp.find(g => g[1] === 'Trips');
  assert.ok(trips, 'groupe Trips');
  const liens = [...trips[2].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(liens, ['/afriskii', '/jamaica', '/punta-cana', '/trips']);
  assert.match(trips[2], /Afriskii ski weekend[\s\S]*?Feb/);
  assert.equal(grp.filter(g => g[1] === 'Destinations').length, 1);
});

test('aucun bandeau « Makena is events first » sur le site', async () => {
  for (const c of ['/trips', '/', '/afriskii', '/jamaica']) {
    const h = await rendu(c);
    assert.doesNotMatch(h, /events first/i, c);
    assert.doesNotMatch(h, /class="vs-ev"/, c);
  }
});
