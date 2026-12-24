import { createHash } from 'node:crypto';
// Politique de sécurité du contenu (CSP) : stricte sur /admin (aucun script inline), socle sûr sur les pages du site.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import page from '../netlify/functions/page.mjs';
import { INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { serveur, chromium, RACINE } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

/** En-têtes de `_headers` pour un chemin donné (blocs dont le motif correspond, dans l'ordre). */
function entetes(chemin) {
  const h = {}; let actif = false;
  for (const l of readFileSync(join(RACINE, '_headers'), 'utf8').split('\n')) {
    if (!l.trim() || l.trim().startsWith('#')) continue;
    if (!/^\s/.test(l)) { const m = l.trim(); actif = m === chemin || (m.endsWith('/*') && chemin.startsWith(m.slice(0, -1))); continue; }
    if (actif) { const i = l.indexOf(':'); h[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
  }
  return h;
}
const CSP_ADMIN = entetes('/admin')['content-security-policy'];

test('/admin : CSP stricte, sans script inline ni eval, cadre interdit', () => {
  assert.ok(CSP_ADMIN, 'CSP présente sur /admin');
  assert.equal(entetes('/admin/x')['content-security-policy'], CSP_ADMIN, 'même CSP sur /admin/*');
  const d = Object.fromEntries(CSP_ADMIN.split(';').map(x => x.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(d['default-src'], ["'self'"]);
  assert.ok(!d['script-src'].includes("'unsafe-inline'") && !d['script-src'].includes("'unsafe-eval'"));
  assert.deepEqual(d['frame-ancestors'], ["'none'"]);
  assert.deepEqual(d['object-src'], ["'none'"]);
  assert.deepEqual(d['base-uri'], ["'self'"]);
});

test('pages du site : socle CSP sur chaque réponse, aucun script inline exécutable', async () => {
  for (const { chemin } of INDEX) {
    const r = await page(new Request('https://makenaevents.com' + chemin), {}, async () => null);
    const csp = r.headers.get('content-security-policy') || '';
    for (const x of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"]) assert.ok(csp.includes(x), `${chemin} : ${x}`);
    const html = await r.text();
    /* seul script inline permis : celui du thème, autorisé par son empreinte exacte dans la CSP */
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/(?:ld\+)?json)[^>]*>([^<]*)<\/script>/g)];
    for (const m of inline) assert.ok(csp.includes(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`), `${chemin} : script inline sans empreinte`);
    assert.ok(inline.length <= 1, `${chemin} : un seul script inline`);
    assert.doesNotMatch(csp, /unsafe-inline/);
  }
  const s = entetes('/n-importe');
  assert.match(s['content-security-policy'] || '', /frame-ancestors 'none'/);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('/admin sous CSP : écrans et aperçu sans violation', async () => {
  const json = c => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(c) });
  /* /admin repart vers /admin/ (appli installable) : les deux adresses reçoivent la CSP */
  const avecCsp = async r => { const rep = await r.fetch(); r.fulfill({ response: rep, headers: { ...rep.headers(), 'content-security-policy': CSP_ADMIN } }); };
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/admin': avecCsp,
    '**/admin/': avecCsp,
    '**/.netlify/functions/admin-ticket-config': json({ tickets: [] }),
    '**/.netlify/functions/admin-settings': json({ settings: [] }),
    '**/.netlify/functions/admin-event-content': json({ events: [] }),
    '**/.netlify/functions/admin-events': json({ events: [], attendees: [], recentScans: [] }),
    '**/.netlify/functions/admin-trip-bookings': json({ bookings: [] }),
    '**/.netlify/functions/admin-send-reminder': json({ bookings: [] }),
    '**/.netlify/functions/admin-trip-blast': json({ contacts: [] }),
    '**/.netlify/functions/admin-ambassadors*': json({ ambassadors: [] }),
  } });
  /* le service worker de l'admin charge la page lui-même : seule une route du contexte le voit */
  await p.context().route('**/admin/', avecCsp);
  const violations = [];
  p.on('console', m => { if (/Content Security Policy/i.test(m.text())) violations.push(m.text()); });
  await p.reload();
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  assert.equal(await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__inline = 1'; document.body.append(s); return window.__inline; }), undefined, 'la CSP bloque le script inline');
  violations.length = 0;
  for (const h of ['#/billets', '#/scan', '#/ventes', '#/voyages', '#/ambassadeurs', '#/comptes', '#/']) {
    await p.evaluate(x => { location.hash = x; }, h);
    await p.waitForTimeout(400);
  }
  await p.click('[data-ad-ligne="accueil"] a');
  await p.click('[data-pg-fiche="accueil"] [data-pg-editer]');
  await p.click('[data-direct-agrandir]');
  await p.waitForSelector('[data-ad-direct="grand"] iframe');
  await p.keyboard.press('Escape');
  await p.evaluate(() => { location.hash = '#/page/commun'; });
  await p.click('[data-ad-action="apercu"]');
  await p.waitForSelector('.mka-apercu-cadre');
  await p.waitForTimeout(800);
  assert.deepEqual(violations, []);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('cache navigateur : polices, CSS/JS du site et images gardés ; admin jamais figé', () => {
  for (const c of ['/assets/socle/socle.css', '/assets/socle/polices/x.woff2', '/assets/accueil/accueil.js', '/assets/festival/festival.css', '/assets/site/a.js']) {
    assert.match(entetes(c)['cache-control'] || '', /public, max-age=\d+, (stale-while-revalidate=\d+|immutable)/, c);
  }
  assert.match(entetes('/images/accueil/boat.webp')['cache-control'] || '', /max-age=604800/);
  assert.doesNotMatch(entetes('/assets/admin/admin.js')['cache-control'] || '', /max-age=[1-9]/, 'admin : modules toujours frais');
});
