// Écriture des pages et des fiches de soirée par les agents IA de Makena Business (fonction agent-ecriture).
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { traiterAgent } from '../netlify/functions/lib/site/agent.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

const JETON = 'j'.repeat(32);
const ENV = { SITE_AGENT_WRITE_TOKEN: JETON };
const PID = 'a1b2c3d4-0000-4000-8000-000000000001';

/** Base app_settings en mémoire, écriture conditionnelle comme baseSupabase. */
function fausseBase(initial = {}) {
  const lignes = new Map(Object.entries(initial).map(([k, v]) => [k, { key: k, value: JSON.stringify(v), updated_at: 't0', updated_by: 'humain' }]));
  let n = 0;
  return {
    lignes,
    async lire(k) { return lignes.get(k) || null; },
    async lister(p) { return [...lignes.values()].filter(l => l.key.startsWith(p)).map(({ key, updated_at, updated_by }) => ({ key, updated_at, updated_by })); },
    async ecrire(k, valeur, { version, qui }) {
      const l = lignes.get(k);
      if (version ? !l || l.updated_at !== version : !!l) return { conflit: l || null };
      const updated_at = 't' + (++n);
      lignes.set(k, { key: k, value: valeur, updated_at, updated_by: qui });
      return { version: updated_at };
    },
    async supprimer(k) { lignes.delete(k); },
  };
}

const requete = (corps, { methode = 'POST', jeton = JETON, url = 'https://x/.netlify/functions/agent-ecriture' } = {}) =>
  new Request(url, { method: methode, headers: { 'x-agent-token': jeton, 'content-type': 'application/json' }, body: methode === 'POST' ? JSON.stringify(corps) : undefined });
const appeler = async (corps, deps, o) => { const r = await traiterAgent(requete(corps, o), deps); return { statut: r.status, corps: await r.json() }; };
const deps = base => ({ env: ENV, base, purger: async () => true });

test('jeton absent ou faux : refusé', async () => {
  const base = fausseBase();
  assert.equal((await appeler({}, { ...deps(base), env: {} })).statut, 424, 'configuration absente : erreur définitive, pas de nouvel essai');
  assert.equal((await appeler({}, deps(base), { jeton: 'faux' })).statut, 401);
});

test('fiche de soirée : un prix dans les champs est refusé (400 champ_interdit)', async () => {
  const base = fausseBase();
  for (const champ of ['prix', 'paliers', 'capacite', 'date', 'lieu', 'prix_des', 'nom']) {
    const r = await appeler({ proposal_id: PID, cible: 'evenement', id: 'dc-welcome-party', champs: { description: 'Nouveau texte.', [champ]: 'x' } }, deps(base));
    assert.equal(r.statut, 400, champ);
    assert.equal(r.corps.erreur, 'champ_interdit');
  }
  assert.equal(base.lignes.size, 0, 'rien n’est écrit');
});

test('fiche de soirée : description et titre publiés, le reste de la fiche inchangé, historique gardé', async () => {
  const base = fausseBase();
  const r = await appeler({ proposal_id: PID, cible: 'evenement', id: 'dc-welcome-party', langue: 'en', champs: { description: 'Une nuit à part.', titre_affiche: 'Night one, again.' } }, deps(base));
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const publie = JSON.parse(base.lignes.get('site:page:en:dc-welcome-party').value);
  assert.equal(publie.texte, 'Une nuit à part.');
  assert.equal(publie.titre_section, 'Night one, again.');
  assert.equal(publie.prix_des, DEFAUTS['dc-welcome-party'].prix_des);
  assert.equal(publie.date, DEFAUTS['dc-welcome-party'].date);
  assert.equal(base.lignes.get('site:page:en:dc-welcome-party').updated_by, 'agent');
  const histo = JSON.parse(base.lignes.get('site:historique:en:dc-welcome-party').value);
  assert.equal(histo.length, 1, 'la version d’avant est gardée pour un retour en arrière');
});

test('page : version périmée → 409, rien n’est publié', async () => {
  const base = fausseBase({ 'site:page:en:privacy': { ...DEFAUTS.privacy, intro: 'Avant.' } });
  const r = await appeler({ proposal_id: PID, cible: 'page', id: 'privacy', langue: 'en', version: 'ancienne', contenu: { ...DEFAUTS.privacy, intro: 'Après.' } }, deps(base));
  assert.equal(r.statut, 409);
  assert.equal(JSON.parse(base.lignes.get('site:page:en:privacy').value).intro, 'Avant.');
});

test('page : publiée directement avec la bonne version', async () => {
  const base = fausseBase({ 'site:page:en:privacy': DEFAUTS.privacy });
  const r = await appeler({ proposal_id: PID, cible: 'page', id: 'privacy', langue: 'en', version: 't0', contenu: { ...DEFAUTS.privacy, intro: 'Après.' } }, deps(base));
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(JSON.parse(base.lignes.get('site:page:en:privacy').value).intro, 'Après.');
});

test('page : un brouillon humain en cours n’est jamais écrasé (409)', async () => {
  const base = fausseBase({ 'site:brouillon:en:privacy': { ...DEFAUTS.privacy, intro: 'Brouillon de Pat.' } });
  const r = await appeler({ proposal_id: PID, cible: 'page', id: 'privacy', langue: 'en', version: null, contenu: { ...DEFAUTS.privacy, intro: 'Après.' } }, deps(base));
  assert.equal(r.statut, 409);
  assert.equal(r.corps.erreur, 'brouillon_en_cours');
  assert.ok(base.lignes.has('site:brouillon:en:privacy'));
});

test('page : changer un prix, une date ou un statut par le contenu complet est refusé', async () => {
  const base = fausseBase();
  const contenu = JSON.parse(JSON.stringify(DEFAUTS.portimao));
  contenu.statut = contenu.statut === 'en_vente' ? 'passe' : 'en_vente';
  const r = await appeler({ proposal_id: PID, cible: 'page', id: 'portimao', langue: 'en', version: null, contenu }, deps(base));
  assert.equal(r.statut, 400);
  assert.equal(r.corps.erreur, 'champ_interdit');
  const soiree = await appeler({ proposal_id: PID, cible: 'page', id: 'dc-welcome-party', langue: 'en', version: null, contenu: DEFAUTS['dc-welcome-party'] }, deps(base));
  assert.equal(soiree.statut, 400, 'une soirée passe par cible evenement');
});

test('même proposal_id deux fois → une seule version', async () => {
  const base = fausseBase();
  const corps = { proposal_id: PID, cible: 'evenement', id: 'dc-welcome-party', champs: { description: 'Une nuit à part.' } };
  assert.equal((await appeler(corps, deps(base))).statut, 200);
  const deuxieme = await appeler({ ...corps, champs: { description: 'Encore.' } }, deps(base));
  assert.equal(deuxieme.statut, 200);
  assert.equal(deuxieme.corps.already, true);
  assert.equal(JSON.parse(base.lignes.get('site:page:en:dc-welcome-party').value).texte, 'Une nuit à part.');
  assert.equal(JSON.parse(base.lignes.get('site:historique:en:dc-welcome-party').value).length, 1);
});

test('page inexistante → 404 ; requête mal formée → 400', async () => {
  const base = fausseBase();
  assert.equal((await appeler({ proposal_id: PID, cible: 'page', id: 'nexiste-pas', langue: 'en', contenu: {} }, deps(base))).statut, 404);
  assert.equal((await appeler({ proposal_id: PID, cible: 'evenement', id: 'nexiste-pas', champs: { description: 'x' } }, deps(base))).statut, 404);
  assert.equal((await appeler({ proposal_id: 'pas un id', cible: 'page', id: 'privacy' }, deps(base))).statut, 400);
  assert.equal((await appeler({ proposal_id: PID, cible: 'autre', id: 'privacy' }, deps(base))).statut, 400);
  assert.equal((await appeler({ proposal_id: PID, cible: 'evenement', id: 'dc-welcome-party', champs: { description: 42 } }, deps(base))).statut, 400);
});

test('GET ?pages=1 : pages publiées avec leurs textes et leur version', async () => {
  const base = fausseBase({ 'site:page:en:privacy': { ...DEFAUTS.privacy, intro: 'En ligne.' } });
  const r = await traiterAgent(requete(null, { methode: 'GET', url: 'https://x/.netlify/functions/agent-ecriture?pages=1' }), deps(base));
  assert.equal(r.status, 200);
  const { pages } = await r.json();
  const p = pages.find(x => x.id === 'privacy' && x.langue === 'en');
  assert.equal(p.version, 't0');
  assert.equal(p.textes.intro, 'En ligne.');
  assert.ok(pages.some(x => x.id === 'dc-welcome-party'));
  assert.ok(pages.every(x => !('prix_des' in x.textes) || typeof x.textes.prix_des === 'string'));
});

test('revue 1 : une page en brouillon ou archivée ne passe jamais en ligne par un agent', async () => {
  for (const statut of ['brouillon', 'archive']) {
    const { lireIndex } = await import('../netlify/functions/lib/site/contenu.mjs');
    const index = (await lireIndex(async () => null)).map(p => p.id === 'dc-welcome-party' ? { ...p, statut } : p);
    const base = fausseBase({ 'site:index': index });
    const r = await appeler({ proposal_id: PID, cible: 'evenement', id: 'dc-welcome-party', champs: { description: 'Une nuit à part.' } }, deps(base));
    assert.equal(r.statut, 409, statut);
    assert.equal(r.corps.erreur, 'non_publie');
    assert.equal(JSON.parse(base.lignes.get('site:index').value).find(p => p.id === 'dc-welcome-party').statut, statut);
    assert.ok(!base.lignes.has('site:page:en:dc-welcome-party'));
  }
});

test('revue 5 : un brouillon humain ouvert entre la lecture et l’écriture n’est pas effacé', async () => {
  const base = fausseBase();
  const lire = base.lire;
  let vu = 0;
  base.lire = async k => {
    if (k === 'site:brouillon:en:privacy' && vu++ === 0) {
      const r = await lire(k);
      base.lignes.set(k, { key: k, value: JSON.stringify({ ...DEFAUTS.privacy, intro: 'Brouillon de Pat.' }), updated_at: 'tb', updated_by: 'pat' });
      return r;
    }
    return lire(k);
  };
  const r = await appeler({ proposal_id: PID, cible: 'page', id: 'privacy', langue: 'en', version: null, contenu: { intro: 'Après.' } }, deps(base));
  assert.equal(r.statut, 409);
  assert.ok(base.lignes.has('site:brouillon:en:privacy'), 'le brouillon de Pat est toujours là');
  assert.ok(!base.lignes.has('site:page:en:privacy'));
});
