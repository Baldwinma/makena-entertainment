// Bloqueurs de publicité (Samsung Internet, Brave, extensions) : leurs listes cachent tout ce qui s'appelle « ad-… » (« ad » = publicité).
// L'Admin portait ces noms : sa zone principale #ad-main disparaissait, écran noir. Ses noms commencent maintenant par « mka- ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

const dossier = new URL('../assets/admin/', import.meta.url);
const fichiers = [new URL('../admin/index.html', import.meta.url), ...readdirSync(dossier).filter(f => /\.(js|css)$/.test(f)).map(f => new URL(f, dossier))];
/* règles d'EasyList qui touchaient l'Admin */
const REGLES = ['#ad-case', '#ad-code', '#ad-main', '#ad-section', '.ad-bt', '.ad-code', '.ad-main', '.ad-note', '.ad-on', '.ad-rail', '.ad-section', '.ad-table'];

test('Admin : aucun nom de classe ou d’identifiant qui ressemble à une publicité', () => {
  for (const f of fichiers) {
    const trouves = readFileSync(f, 'utf8').match(/(?<![\w-])ads?-[\w$]+|[.#]ads?(?![\w-])|class="ads?["\s]/g) || [];
    assert.deepEqual([...new Set(trouves)], [], f.pathname.split('/').pop());
  }
});

test('Admin : tout reste visible avec un bloqueur de publicité', async () => {
  const srv = await serveur(), b = await chromium.launch();
  try {
    const p = await ouvrirAdmin(b, srv, { largeur: 390 });
    await p.addStyleTag({ content: REGLES.join(',') + '{display:none!important}' });
    for (const ecran of ['pages', 'ventes', 'reglages']) {
      await p.evaluate(h => { location.hash = '#/' + h; }, ecran);
      await p.waitForFunction(() => { const r = document.querySelector('main').getBoundingClientRect(); return r.height > 200 && r.width > 200; }, null, { timeout: 5000 });
    }
  } finally { await b.close(); srv.close?.(); }
});
