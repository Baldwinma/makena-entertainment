// Billetterie : changer plusieurs billets en une fois (prix, places, lieu). Chaque prix est montré avant et après,
// en direct ; rien ne part avant la confirmation. Les envois passent un par un par les fonctions existantes.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { argent, nombre } from './ventes-pieces.js';
import { echanger } from './mouvement.js';
import { ouvrirPanneau, fermerPanneau, occuperPanneau } from './ventes-panneau.js';
import { champ, compteur, confirmer, pied, segments } from './billets-pieces.js';
import { calculerMasse } from './billets-calc.js';

etendre({
  bm_titre: ['Modifier en une fois', 'Change in one go'], bm_choisis: ['{n} billets choisis', '{n} tickets selected'], bm_choisi_1: ['1 billet choisi', '1 ticket selected'],
  bm_quoi: ['Que changer', 'What to change'], bm_prix: ['Prix', 'Price'], bm_places: ['Places', 'Spots'], bm_lieu: ['Lieu', 'Venue'],
  bm_phases: ['Phases concernées', 'Phases affected'], bm_ouvertes: ['Toutes les phases pas encore épuisées', 'Every phase not sold out yet'], bm_toutes: ['Toutes les phases, même épuisées', 'Every phase, even sold out'],
  bm_comment: ['Comment', 'How'], bm_plus: ['Ajouter', 'Add'], bm_pct: ['En %', 'By %'], bm_fixer: ['Fixer à', 'Set to'],
  bm_v_montant: ['Montant (négatif pour baisser)', 'Amount (negative to lower)'], bm_v_pct: ['Pourcentage (négatif pour baisser)', 'Percentage (negative to lower)'], bm_v_places: ['Places (négatif pour baisser)', 'Spots (negative to lower)'], bm_v_prix: ['Nouveau prix', 'New price'], bm_v_nplaces: ['Nombre de places (vide : sans limite)', 'Number of spots (empty: no limit)'],
  bm_valeur: ['valeur', 'value'], bm_nlieu: ['Nouveau lieu', 'New venue'], bm_lieu_aide: ['Vide : le lieu d’origine de chaque billet.', 'Empty: each ticket’s original venue.'],
  bm_avant: ['Avant, après', 'Before, after'], bm_rien: ['Rien ne change pour l’instant.', 'Nothing changes yet.'], bm_err: ['Entrez un nombre.', 'Enter a number.'], bm_reste: ['et {n} autres', 'and {n} more'], bm_libre: ['sans limite', 'no limit'],
  bm_b_prix: ['Changer {n} prix', 'Change {n} prices'], bm_b_prix_1: ['Changer 1 prix', 'Change 1 price'], bm_b_places: ['Changer les places de {n} phases', 'Change spots in {n} phases'], bm_b_places_1: ['Changer les places d’1 phase', 'Change spots in 1 phase'], bm_b_lieu: ['Changer le lieu de {n} billets', 'Change the venue of {n} tickets'], bm_b_lieu_1: ['Changer le lieu d’1 billet', 'Change the venue of 1 ticket'],
  bm_conf: ['{x}. Le site change tout de suite pour les prochains achats.', '{x}. The site changes right away for the next purchases.'], bm_et: ['{x} et {n} autres', '{x} and {n} more'],
  bm_envoi: ['Envoi {i} sur {n}…', 'Sending {i} of {n}…'], bm_fait: ['{n} changements enregistrés.', '{n} changes saved.'], bm_fait_1: ['1 changement enregistré.', '1 change saved.'], bm_echecs: ['{n} changements enregistrés, {e} refusés. Il reste ceux affichés ici.', '{n} changes saved, {e} refused. The ones shown here are left.'],
});

const MONTRES = 8;

export function ouvrirMasse(ctx, billets) {
  const m = { quoi: 'prix', mode: 'plus', phase: '', valeur: '5', lieu: '' }, noms = [...new Set(billets.flatMap(b => b.phases.map(p => p.nom)))].sort();
  let plan = [], envoi = false, reste = false, bilan = ''; /* reste : il ne reste à envoyer que les changements refusés, aux valeurs déjà calculées */
  const reglages = el('div', { class: 'bl-fiche-v' }), liste = el('div', { 'data-ba-resume': true, 'aria-live': 'polite' });
  const bouton = el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-ba-appliquer': true, onclick: appliquer });
  const nomBouton = n => t(`bm_b_${m.quoi}${n === 1 ? '_1' : ''}`, { n: nombre(n) });
  const val = (b, x) => (m.quoi === 'prix' ? argent(x, b.devise) : x == null ? t('bm_libre') : nombre(x));

  function montrerPlan() {
    remplir(liste, bilan ? el('p', { class: 'mka-err', texte: bilan }) : null, el('h3', { texte: t('bm_avant') }), el('div', { class: 'bl-avap' }, ...plan.slice(0, MONTRES).map(o => el('div', {}, el('span', {}, o.billet.nom, o.phase ? el('small', { texte: o.phase.nom }) : null),
      o.lieu ? null : el('s', { texte: val(o.billet, o.avant) }), el('b', { texte: o.lieu ? o.lieu.location : val(o.billet, o.apres) })))),
    plan.length > MONTRES ? el('p', { class: 'vz-s', texte: t('bm_reste', { n: nombre(plan.length - MONTRES) }) }) : null);
    bouton.disabled = false; bouton.textContent = nomBouton(plan.length);
  }
  function calculer() {
    if (reste) return montrerPlan();
    if (m.quoi === 'lieu') { plan = billets.map(b => ({ billet: b, lieu: { ticketId: b.id, location: m.lieu.trim() } })); remplir(liste); } else {
      const l = calculerMasse(billets, m); plan = l || [];
      remplir(liste, el('h3', { texte: t('bm_avant') }), !plan.length ? el('p', { class: 'vz-s', role: l ? null : 'alert', texte: t(l ? 'bm_rien' : 'bm_err') }) : el('div', { class: 'bl-avap' }, ...plan.slice(0, MONTRES).map(o => el('div', { 'data-sens': (o.apres ?? Infinity) > (o.avant ?? Infinity) ? 'monte' : 'descend' },
        el('span', {}, o.billet.nom, el('small', { texte: o.phase.nom })), el('s', { texte: val(o.billet, o.avant) }), el('b', { texte: val(o.billet, o.apres) })))),
      plan.length > MONTRES ? el('p', { class: 'vz-s', texte: t('bm_reste', { n: nombre(plan.length - MONTRES) }) }) : null);
    }
    bouton.disabled = !plan.length; bouton.textContent = nomBouton(plan.length);
  }
  function champs(sens = 0) {
    if (m.quoi === 'lieu') {
      const i = el('input', { id: 'ba-valeur', class: 'bl-f', autocomplete: 'off', value: m.lieu }); i.addEventListener('input', () => { m.lieu = i.value; calculer(); });
      echanger(reglages, sens, champ(t('bm_nlieu'), i, el('p', { class: 'vz-s', texte: t('bm_lieu_aide') })));
    } else {
      const s = el('select', { id: 'ba-palier', class: 'bl-f' }, el('option', { value: '', texte: t('bm_ouvertes') }), el('option', { value: '*', texte: t('bm_toutes') }), ...noms.map(n => el('option', { value: n, texte: n, selected: n === m.phase })));
      s.value = m.phase; s.addEventListener('change', () => { m.phase = s.value; calculer(); });
      const lib = m.mode === 'pct' ? 'bm_v_pct' : m.mode === 'fixer' ? (m.quoi === 'prix' ? 'bm_v_prix' : 'bm_v_nplaces') : m.quoi === 'prix' ? 'bm_v_montant' : 'bm_v_places';
      const c = compteur({ id: 'ba-valeur', valeur: m.valeur, pas: m.mode === 'pct' ? 5 : m.quoi === 'places' ? 10 : 1, min: m.mode === 'fixer' ? 0 : m.mode === 'pct' ? -100 : -Infinity, nom: t('bm_valeur'), attrs: m.quoi === 'places' && m.mode === 'fixer' ? { placeholder: t('bm_libre') } : {}, surSaisie: v => { m.valeur = v; calculer(); } });
      /* clavier du téléphone : sans touche « − » en mode décimal, les boutons − et + restent là */
      echanger(reglages, sens, champ(t('bm_phases'), s),
        el('div', { class: 'bl-ch' }, el('span', { class: 'bl-lib', texte: t('bm_comment') }), segments({ liste: [['plus', t('bm_plus')], ['pct', t('bm_pct')], ['fixer', t('bm_fixer')]], actif: m.mode, nom: t('bm_comment'), attr: 'data-ba-mode', surChoix: v => { m.mode = v; m.valeur = v === 'fixer' ? '' : v === 'pct' ? '10' : m.quoi === 'places' ? '20' : '5'; if (v === 'fixer' && m.quoi === 'prix') m.valeur = '20'; champs(); reglages.querySelector(`[data-ba-mode="${v}"]`)?.focus({ preventScroll: true }); } })), champ(t(lib), c));
    }
    calculer();
  }
  async function appliquer() {
    if (!plan.length || envoi) return;
    const l = plan, vus = [...new Set(l.map(x => x.billet.nom))], x = vus.length > 3 ? t('bm_et', { x: vus.slice(0, 3).join(', '), n: vus.length - 3 }) : vus.join(', ');
    if (!await confirmer({ titre: nomBouton(l.length) + ' ?', texte: t('bm_conf', { x }), action: nomBouton(l.length) })) return;
    let ok = 0, coupee = false; const refuses = []; envoi = true; choixQuoi.inert = reglages.inert = true; occuperPanneau(true); bouton.disabled = true;
    for (const [i, o] of l.entries()) {
      if (coupee) { refuses.push(o); continue; } /* session coupée : le reste attend la reconnexion */
      bouton.textContent = t('bm_envoi', { i: i + 1, n: l.length });
      try { await (o.lieu ? ctx.enregistrerLieu(o.lieu) : ctx.config(o.corps)); ok++; } catch (e) { coupee = e?.statut === 401; if (!coupee) console.error('changement en masse', o.billet.id, e?.statut); refuses.push(o); }
    }
    const ko = refuses.length; envoi = false; choixQuoi.inert = reglages.inert = false; occuperPanneau(false);
    if (coupee && !ok && !reste) return calculer();
    /* refaire « +5 € » sur tout l'ajouterait deux fois : seuls les refusés restent, avec leur valeur d'arrivée */
    if (ko && (ok || reste)) {
      plan = refuses; reste = true; bilan = t('bm_echecs', { n: ok, e: ko }); choixQuoi.hidden = reglages.hidden = true; montrerPlan(); ctx.finChoix();
      if (coupee) return;
      await ctx.recharger();
    }
    else if (ok) { fermerPanneau(); ctx.finChoix(); await ctx.recharger(); } else calculer();
    ctx.annoncer(ko ? t('bm_echecs', { n: ok, e: ko }) : t(ok === 1 ? 'bm_fait_1' : 'bm_fait', { n: ok }), { ton: ko ? 'erreur' : 'ok' });
  }
  const choixQuoi = segments({ liste: ['prix', 'places', 'lieu'].map(v => [v, t('bm_' + v)]), actif: 'prix', nom: t('bm_quoi'), attr: 'data-ba-quoi', surChoix: v => { const r = ['prix', 'places', 'lieu'], sens = Math.sign(r.indexOf(v) - r.indexOf(m.quoi)); m.quoi = v; m.mode = 'plus'; m.valeur = v === 'places' ? '20' : '5'; champs(sens); } });
  const ouvrir = () => ouvrirPanneau({ titre: t('bm_titre'), sous: t(billets.length === 1 ? 'bm_choisi_1' : 'bm_choisis', { n: nombre(billets.length) }), cle: 'masse', surFermeture: () => {
    if (!ctx.actif()) return;
    if (envoi) { ouvrir(); return occuperPanneau(true); } /* fermeture forcée pendant l'envoi */
    if (reste) ctx.recharger(); /* la liste dessous montre ce qui est passé */
  } }, choixQuoi, reglages, liste, pied(bouton));
  ouvrir(); champs();
}
