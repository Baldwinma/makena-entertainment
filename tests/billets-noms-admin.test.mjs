// Billets et prix (admin) : une soirée ou un pass renommés sur le site s'affichent sous leur nom actuel ;
// le nom du catalogue reste disponible (nomCatalogue) car il sert de clé aux commandes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { oublierCache } = require('../netlify/functions/lib/site-tickets.js');
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const fn = require('../netlify/functions/admin-ticket-config.js');

test('GET : soirée et pass au nom affiché sur le site, nom du catalogue gardé à part', async () => {
  const lire = f => JSON.parse(readFileSync(new URL(`../donnees/pages/${f}.json`, import.meta.url), 'utf8'));
  const portimao = lire('portimao'), sunday = lire('portimao-2027-sunday-funday');
  const reglages = {
    'site:page:en:portimao': { ...portimao, packages: { ...portimao.packages, liste: portimao.packages.liste.map(p => p.billet_id === 'pt27_pass_all' ? { ...p, nom: 'Royal Infinite Pass' } : p) } },
    'site:page:en:portimao-2027-sunday-funday': { ...sunday, nom: 'Old School Music Party' },
  };
  const vrai = globalThis.fetch;
  globalThis.fetch = async url => {
    const k = decodeURIComponent(String(url).split('key=eq.')[1] || '');
    return new Response(JSON.stringify(reglages[k] ? [{ value: JSON.stringify(reglages[k]) }] : []));
  };
  try {
    oublierCache();
    utiliserBase(fausseBase({ ticket_config_overrides: [], app_settings: [], event_tickets: [], event_ticket_reservations: [] }, { reel: true }));
    const r = await fn.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea', { role: 'proprietaire' }) }, body: '' });
    assert.equal(r.statusCode, 200, r.body);
    const tickets = JSON.parse(r.body).tickets;
    const s = tickets.find(t => t.id === 'pt27_sunday_funday');
    assert.equal(s.name, 'Old School Music Party');
    assert.equal(s.nomCatalogue, catalogue.getTicketDefinition('pt27_sunday_funday').name);
    assert.equal(tickets.find(t => t.id === 'pt27_pass_all').name, 'Royal Infinite Pass');
  } finally { globalThis.fetch = vrai; }
});
