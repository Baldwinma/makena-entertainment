// Le site publie la racine du dépôt (publish = "."). Tout ce qui n'est pas destiné au public doit répondre 404.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RACINE } from './aide.mjs';

const regles = readFileSync(RACINE + '_redirects', 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/));
/* première règle qui correspond (comme Netlify) ; /x/* couvre /x et tout ce qu'il contient */
const regle = chemin => regles.find(([de]) => de.endsWith('/*') ? chemin === de.slice(0, -2) || chemin.startsWith(de.slice(0, -1)) : chemin === de);
const bloque = chemin => { const r = regle(chemin); return !!r && r[1] === '/404.html' && r[2] === '404!'; };

const PRIVES = ['/makena-entertainment-main.zip', '/Makena_Punta_Cana_Playbook.pptx', '/supabase/schema.sql', '/audit/index.html', '/audit/audit.json',
  '/netlify/functions/page.mjs', '/netlify/functions/lib/trips.js', '/tests/aide.mjs', '/docs/REPRISE.md', '/outils/site/genere.mjs', '/donnees/pages/accueil.json',
  '/maquettes/accueil/index.html', '/.claude/settings.json', '/.superpowers/x', '/package.json', '/package-lock.json', '/netlify.toml', '/generate_pptx.py',
  '/google-apps-script-updated.js', '/CLAUDE.md', '/AGENTS.md', '/docs/memoire/qui.mjs', '/README.md', '/SECURITY.md', '/SEO_GOOGLE_SETUP.md', '/DISCOUNT_FORM_SETUP.md', '/.gitignore', '/.github/workflows/tests.yml', '/outils/tests/suite.mjs'];
const PUBLICS = ['/', '/assets/socle/socle.css', '/images/accueil/hero.webp', '/assets/socle/theme-init.js', '/favicon.png', '/apple-touch-icon.png', '/robots.txt', '/admin', '/admin/', '/404.html', '/portimao', '/events/portimao-welcome-party', '/sitemap.xml'];

test('fichiers du dépôt non destinés au public : 404 forcé', () => {
  assert.deepEqual(PRIVES.filter(c => !bloque(c)), []);
});

test('les fichiers publics du site restent servis', () => {
  assert.deepEqual(PUBLICS.filter(bloque), []);
});
