// Toutes les adresses de l'ancien site (fichiers .html de main) répondent encore : fichier, règle _redirects, ou page rendue (200/301).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import page from '../netlify/functions/page.mjs';
import { RACINE } from './aide.mjs';

const ANCIENNES = ['404', 'admin', 'afriskii-partner', 'afriskii-snow-escape', 'afriskii', 'afro-plus-dc', 'afronation-after-parties-portimao', 'afronation-after-party-portimao',
  'afronation-portimao-faq', 'afronation', 'ambassador', 'boat-parties-portimao', 'check-in', 'checkout-success', 'checkout-test', 'dc-all-white-boat-party',
  'dc-all-white-closing-party', 'dc-amapiano-vs-afrobeat', 'dc-brunch-day-party', 'dc-dancehall-soca-kompa', 'dc-group-chat-linkup', 'dc-last-last-after-party',
  'dc-packages', 'dc-rnb-day-party', 'dc-welcome-party', 'event-detail', 'fete-de-la-musique', 'index', 'jamaica', 'makena-all-packages-portimao',
  'pool-parties-portimao', 'privacy', 'punta-cana-deck', 'punta-cana-flyer', 'refunds', 'sign-up', 'terms', 'ticket', 'trip-bookings-admin', 'trips', 'welcome-party-portimao'];

const regles = readFileSync(join(RACINE, '_redirects'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/));

async function repond(chemin) {
  const r = regles.find(([de]) => de === chemin);
  if (r) return `règle ${r[2]}`;
  if (existsSync(join(RACINE, chemin.slice(1))) || existsSync(join(RACINE, chemin.slice(1) + '.html'))) return 'fichier';
  const rep = await page(new Request('https://makenaevents.com' + chemin), {}, async () => null);
  return rep.status === 200 || rep.status === 301 ? `page ${rep.status}` : null;
}

test('chaque ancienne adresse (avec et sans .html) répond par un fichier, une redirection ou une page', async () => {
  const perdues = [];
  for (const n of ANCIENNES) for (const c of n === 'index' ? ['/index.html'] : [`/${n}`, `/${n}.html`]) if (!(await repond(c))) perdues.push(c);
  assert.deepEqual(perdues, []);
});
