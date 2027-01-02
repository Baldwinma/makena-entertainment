// Pat, 23/12/2026 : l'âge et la pièce d'identité ne s'affichent que dans la FAQ, sauf si la case
// « Afficher l'âge et la pièce d'identité » est cochée sur la page dans l'admin (réglage, pas de suppression dans le code).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import page from '../netlify/functions/page.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';

process.env.MK_SOIREES_OUVERTES = '1';
const MENTION = /\b(18|21)\+(?!\d)|photo ID/i;
/* mis de côté : la FAQ, et la ligne du séjour ski près du paiement (champ « mention », déjà modifiable dans l'admin) */
const visible = h => h.replace(/<details[\s\S]*?<\/details>/g, '').replace('21+ · Non-refundable deposit', '').replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ');
const cocher = c => ({ ...c, age_affiche: true, ...(Array.isArray(c.voyages) ? { voyages: c.voyages.map(v => ({ ...v, age_affiche: true })) } : {}) });
const lecteur = affiche => async cle => {
  const id = (/^site:page:en:(.+)$/.exec(cle) || [])[1];
  return affiche && id && DEFAUTS[id] ? JSON.stringify(cocher(DEFAUTS[id])) : null;
};
const rendu = async (chemin, affiche) => {
  const r = await page(new Request('https://makenaevents.com' + chemin), {}, lecteur(affiche));
  assert.equal(r.status, 200, chemin);
  return visible(await r.text());
};

for (const chemin of ['/portimao', '/events/portimao-2027-welcome-party', '/trips', '/jamaica', '/afriskii-snow-escape']) {
  test(`${chemin} : mention absente par défaut, affichée quand la case est cochée`, async () => {
    assert.doesNotMatch(await rendu(chemin, false), MENTION);
    assert.match(await rendu(chemin, true), MENTION);
  });
}

test('admin : la case existe à côté de chaque âge minimum', () => {
  const champs = l => l.flatMap(c => [c, ...champs(c.champs || [])]);
  let vus = 0;
  for (const [nom, m] of Object.entries(MODELES)) {
    const cles = champs(m.schema || []).map(c => c.cle);
    if (!cles.includes('age_min')) continue;
    vus++;
    assert.ok(cles.includes('age_affiche'), nom);
  }
  assert.equal(vus, 5);
});
