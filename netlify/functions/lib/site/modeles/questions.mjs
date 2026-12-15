// Bloc « Questions » commun à tout le site : une discussion (les questions sont des boutons, la réponse arrive en bulle).
// Sans script : une liste repliable classique. `questions` : [{ q, r, lien? }] ; `lien` déjà sûr : { href, texte }.
import { echappe as e } from '../echappe.mjs';
import { tt } from '../textes.mjs';

const FLECHE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function discussion(questions, accueil, classe = '') {
  const mot = accueil || tt('partage.discussion');
  const liste = questions.map(q => `<details><summary>${e(q.q)}</summary><p>${e(q.r)}${q.lien && q.lien.href ? ` <a href="${q.lien.href}">${e(q.lien.texte)}</a>` : ''}</p></details>`).join('');
  return `<div class="mk-chat${classe ? ' ' + classe : ''}" data-mk-chat><div class="mk-chat-m" role="log" aria-live="polite">${mot ? `<div class="mk-bub b">${e(mot)}</div>` : ''}</div><div class="mk-chat-qa">${liste}</div><div class="mk-chat-l" hidden><div class="mk-chat-q" tabindex="0" role="group" aria-label="${e(tt('partage.questions'))}"></div><span class="mk-chat-dn" aria-hidden="true" hidden>${FLECHE}</span></div></div>`;
}
