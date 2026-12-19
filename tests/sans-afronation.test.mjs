// « Afro Nation » peut apparaître pour le référencement (« Afro Nation week », « after parties »),
// mais aucune phrase ne doit laisser croire à un lien officiel, un partenariat ou une affiliation.
// La seule phrase d'indépendance est la réponse de la FAQ Portimão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const NOM = /afro ?nation/i;
const LIEN_OFFICIEL = /official|officiel|partner|partenaire|affiliat|sponsor|endors|presents|présente|collab/i;
const NEGATION = /\bnot\b|\bno\b|\bpas\b/i;
const ADRESSES = new Set(['lien', 'anciens', 'id', 'chemin', 'href', 'slug', 'page', 'url', 'src']);
const FAQ = 'afronation-portimao-faq.json';
const pages = () => fs.readdirSync('donnees/pages').filter(f => f.endsWith('.json'));
const lire = f => JSON.parse(fs.readFileSync(`donnees/pages/${f}`, 'utf8'));
const phrases = t => t.split(/(?<=[.!?])\s+|\n+/);

/** Toutes les chaînes visibles d'une page : [clé, texte]. */
function textes(v, cle = '', acc = []) {
  if (typeof v === 'string') { if (!ADRESSES.has(cle)) acc.push([cle, v]); }
  else if (Array.isArray(v)) v.forEach(x => textes(x, cle, acc));
  else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => textes(x, k, acc));
  return acc;
}

test('aucune phrase ne présente Makena comme officiel, partenaire ou affilié à Afro Nation', () => {
  const trouves = [];
  for (const f of pages()) for (const [cle, t] of textes(lire(f))) for (const s of phrases(t)) {
    if (!NOM.test(s) || !LIEN_OFFICIEL.test(s)) continue;
    const reponseFaq = f === FAQ && cle === 'r' && NEGATION.test(s);
    const questionFaq = f === FAQ && cle === 'q' && s === 'Is this the official Afro Nation after party?';
    if (!reponseFaq && !questionFaq) trouves.push(`${f} [${cle}] ${s}`);
  }
  assert.deepEqual(trouves, []);
});

test('la question d\'indépendance existe une seule fois, dans la FAQ Portimão', () => {
  const ou = [];
  for (const f of pages()) for (const [cle, t] of textes(lire(f))) if (cle === 'q' && /official Afro Nation/i.test(t)) ou.push(f);
  assert.deepEqual(ou, [FAQ]);
  const qr = lire(FAQ).faq.find(x => /official Afro Nation/i.test(x.q));
  assert.match(qr.r, /^No\./);
  assert.match(qr.r, /independent/);
  assert.match(qr.r, /not affiliated/);
});

test('les pages SEO de Portimão portent Afro Nation dans le titre et la description Google', () => {
  const cles = ['portimao', 'afronation-after-parties-portimao', 'afronation-after-party-portimao', 'afronation-portimao-faq',
    'pool-parties-portimao', 'boat-parties-portimao',
    ...pages().filter(f => f.startsWith('portimao-2027-') && f !== 'portimao-2027-festival-kick-off.json').map(f => f.slice(0, -5))];
  for (const c of cles) {
    const p = lire(c + '.json');
    assert.match(p.seo_titre || '', NOM, `${c} seo_titre`);
    assert.match(p.seo_description || '', NOM, `${c} seo_description`);
    assert.ok(p.seo_titre.length <= 70 && p.seo_description.length <= 170, `${c} longueur`);
  }
});

test('les soirées 2026 de Portimão portent « Afro Nation week 2026 » dans le titre Google', () => {
  const s = pages().filter(f => /^portimao-(?!2027-)/.test(f) && f !== 'portimao.json' && f !== 'portimao-festival-kick-off.json');
  assert.ok(s.length >= 10);
  for (const f of s) {
    const t = lire(f).seo_titre || '';
    assert.match(t, /Afro Nation week 2026/, f);
    assert.ok(t.length <= 70, f);
  }
  assert.doesNotMatch(lire('portimao-festival-kick-off.json').seo_titre, NOM);
});

test('la réponse « next edition » de Portimão parle d\'Afro Nation week', () => {
  assert.match(lire('portimao.json').faq.find(x => x.q === 'When is the next edition?').r, /during Afro Nation week/);
});

test('le kick-off « officiel » ne porte pas le nom Afro Nation', () => {
  const p = lire('portimao-2027-festival-kick-off.json');
  assert.deepEqual(textes(p).filter(([, t]) => NOM.test(t)), []);
});

test('billets, 404 et modèles ne montrent pas le nom Afro Nation', () => {
  for (const f of ['netlify/functions/lib/ticket-catalog.js', '404.html', 'netlify/functions/lib/site/modeles/festival.mjs', 'netlify/functions/lib/site/textes.mjs']) {
    const lignes = fs.readFileSync(f, 'utf8').split('\n').filter(l => NOM.test(l) && !/\/afronation/i.test(l));
    assert.deepEqual(lignes, [], f);
  }
});

test('les descriptions longues des soirées 2027 ont au moins cinq paragraphes', () => {
  for (const f of pages().filter(f => f.startsWith('portimao-2027-'))) {
    const p = lire(f);
    assert.ok(p.texte.split(/\n\s*\n/).length >= 5, f);
  }
});
