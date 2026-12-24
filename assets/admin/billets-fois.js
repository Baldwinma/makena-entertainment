// Billets et prix : bloc « Paiement en plusieurs fois » du panneau d'un billet (maquette validée) et aperçu
// « Ce que voit l'acheteur ». Les règles vivent dans le réglage paiement_fois (admin-site, propriétaire) ;
// le serveur revérifie tout et calcule l'échéancier réel au paiement.
import { t, etendre, langue } from './i18n.js';
import { el } from './dom.js';
import { apercuFois } from './billets-fois-calc.js';
import { montrer } from './ouverture.js';

etendre({
  fp_titre: ['Paiement en plusieurs fois', 'Pay in installments'],
  fp_aide: ['L’acheteur paie un acompte, puis sa carte est débitée automatiquement à chaque échéance.', 'The buyer pays a deposit, then their card is charged automatically on each due date.'],
  fp_propose: ['Proposé', 'Offered'],
  fp_fois: ['Nombre de paiements', 'Number of payments'], fp_n_fois: ['{n} fois', '{n} payments'],
  fp_acompte: ['Acompte', 'Deposit'], fp_unite: ['Unité de l’acompte', 'Deposit unit'],
  fp_rythme: ['Rythme des échéances', 'Payment schedule'], fp_mois: ['Chaque mois', 'Every month'], fp_2sem: ['Toutes les 2 sem.', 'Every 2 weeks'],
  fp_derniere: ['Dernière échéance', 'Last payment'], fp_jours: ['jours avant la soirée', 'days before the event'],
  fp_echec: ['Si un paiement échoue', 'If a payment fails'], fp_relances_0: ['Annulation, sans nouvel essai', 'Cancel, no retry'],
  fp_relances_1: ['1 relance, puis annulation', '1 retry, then cancel'], fp_relances_n: ['{n} relances, puis annulation', '{n} retries, then cancel'],
  fp_min: ['Proposé à partir de', 'Offered from'], fp_par_commande: ['par commande', 'per order'],
  fp_emails: ['E-mails envoyés à l’acheteur', 'Emails sent to the buyer'],
  fp_e_confirmation: ['Confirmation et échéancier', 'Confirmation and schedule'], fp_e_rappel: ['Rappel 3 jours avant chaque échéance', 'Reminder 3 days before each payment'],
  fp_e_recu: ['Reçu après chaque paiement', 'Receipt after each payment'], fp_e_echec: ['Paiement refusé + changer de carte', 'Payment declined + change card'],
  fp_textes: ['Modifier les textes des e-mails', 'Edit the email texts'],
  fp_aussi: ['Appliquer aussi à', 'Also apply to'], fp_aussi_aide: ['Même réglage sur d’autres billets en une fois (ex. les pass).', 'Same setting on other tickets at once (e.g. the passes).'],
  fp_choisir: ['Choisir des billets', 'Pick tickets'], fp_choisis: ['{n} choisis', '{n} picked'],
  fp_enregistrer: ['Enregistrer', 'Save'], fp_ok: ['Paiement en plusieurs fois enregistré pour {x}.', 'Installments saved for {x}.'],
  fp_err_acompte: ['Acompte entre 0,01 et le prix du billet.', 'Deposit between 0.01 and the ticket price.'],
  fp_err_pct: ['Acompte entre 1 et 90 %.', 'Deposit between 1 and 90%.'], fp_err_jours: ['Nombre de jours entre 0 et 365.', 'Days between 0 and 365.'],
  fp_err_min: ['Montant de 0 ou plus.', 'Amount of 0 or more.'], fp_conflit: ['Réglage modifié ailleurs : rechargez la page.', 'Changed elsewhere: reload the page.'],
  fp_apercu: ['Ce que voit l’acheteur', 'What the buyer sees'], fp_apercu_rel: ['Release en cours · {p}', 'Current release · {p}'],
  fp_aujourdhui: ['Aujourd’hui', 'Today'], fp_paiement_n: ['{n}ᵉ paiement', 'Payment {n}'],
  fp_pas_propose: ['Pas proposé aujourd’hui : montant sous le minimum, ou plus assez de temps avant la soirée.', 'Not offered today: amount under the minimum, or not enough time before the event.'],
  fp_eteint: ['Activez « Proposé » pour voir l’échéancier.', 'Turn on “Offered” to see the schedule.'],
  fp_pastille: ['Paiement {n}×', 'Pay in {n}'],
});

export const DEFAUT = { actif: true, fois: 3, acompte_type: 'montant', acompte: 50, rythme: 'mois', jours_avant: 30, relances: 3, min: 100, emails: { confirmation: true, rappel: true, recu: true, echec: true } };

const MOIS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Premier jour d'une date du catalogue (« June 5 - June 13, 2027 ») en AAAA-MM-JJ ; '' si illisible. */
export function premierJour(texte) {
  const s = String(texte || '');
  const iso = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(s);
  if (iso) return iso[0];
  const m = /([A-Za-z]{3,})\.?\s+(\d{1,2})\b/.exec(s);
  const an = [...s.matchAll(/\b(20\d\d)\b/g)].pop()?.[1];
  const mois = m ? MOIS.indexOf(m[1].slice(0, 3).toLowerCase()) : -1;
  return mois < 0 || !an ? '' : `${an}-${String(mois + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

const loc = () => (langue === 'en' ? 'en-US' : 'fr-FR');
const argent = (c, devise) => new Intl.NumberFormat(loc(), { style: 'currency', currency: String(devise || 'usd').toUpperCase() }).format(c / 100);
const symbole = devise => new Intl.NumberFormat(loc(), { style: 'currency', currency: String(devise || 'usd').toUpperCase() }).formatToParts(0).find(p => p.type === 'currency')?.value || '$';
const jourTexte = d => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));

/** Pastille de la liste des billets (« Paiement 3× ») ; null si le billet n'a pas de règle active. */
export function pastilleFois(regle) {
  return regle?.actif ? el('span', { class: 'mka-fp-pastille', 'data-fp-pastille': regle.fois, texte: t('fp_pastille', { n: regle.fois }) }) : null;
}

/**
 * ticket : billet ouvert ; regles : règles enregistrées ; tickets : tous les billets (« Appliquer aussi à ») ;
 * prix : prix de la release en cours (centimes) ; enregistrer(regles) : envoie le document ; fini() : rouvre l'écran.
 */
export function blocFois({ ticket, regles = [], tickets = [], prix = null, enregistrer, annoncer, fini, aujourdhui = new Date().toISOString().slice(0, 10) }) {
  const existante = regles.find(r => r.billet === ticket.id);
  const r = structuredClone({ ...DEFAUT, actif: false, ...existante, billet: ticket.id, emails: { ...DEFAUT.emails, ...existante?.emails } });
  const id = s => `fp-${s}-${String(ticket.id).replace(/[^a-z0-9_-]/gi, '')}`;
  const devise = ticket.currency;

  const radio = (nom, v, texte, coche) => el('label', { class: 'mka-cp-choix' }, el('input', { type: 'radio', name: id(nom), value: v, checked: coche }), el('span', { texte }));
  const groupe = (nom, legende, choix, actuel) => el('fieldset', { class: 'mka-fp-champ', 'data-fp': nom }, el('legend', { texte: legende }),
    el('div', { class: 'mka-cp-choix-ligne' }, ...choix.map(([v, texte]) => radio(nom, v, texte, String(actuel) === String(v)))));
  const erreur = nom => el('p', { class: 'mka-err', id: id(nom) + '-err', role: 'alert' });
  const nombre = (nom, valeur, attrs = {}) => el('input', { id: id(nom), type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: valeur, 'aria-describedby': id(nom) + '-err', 'data-fp-champ': nom, ...attrs });

  const actif = el('input', { type: 'checkbox', role: 'switch', id: id('actif'), checked: r.actif, 'data-fp-actif': true });
  const fois = groupe('fois', t('fp_fois'), [2, 3, 4, 5].map(n => [n, t('fp_n_fois', { n })]), r.fois);
  const acompte = nombre('acompte', r.acompte);
  const unite = el('div', { class: 'mka-cp-choix-ligne', role: 'radiogroup', 'aria-label': t('fp_unite') }, radio('unite', 'montant', symbole(devise), r.acompte_type !== 'pourcentage'), radio('unite', 'pourcentage', '%', r.acompte_type === 'pourcentage'));
  const rythme = groupe('rythme', t('fp_rythme'), [['mois', t('fp_mois')], ['deux_semaines', t('fp_2sem')]], r.rythme);
  const jours = nombre('jours', r.jours_avant, { step: 1, inputmode: 'numeric', max: 365 });
  const relances = el('select', { id: id('relances'), 'data-fp-champ': 'relances' }, ...[0, 1, 2, 3, 4, 5].map(n => el('option', { value: n, selected: n === r.relances, texte: n === 0 ? t('fp_relances_0') : t(n === 1 ? 'fp_relances_1' : 'fp_relances_n', { n }) })));
  const min = nombre('min', r.min);
  const cases = ['confirmation', 'rappel', 'recu', 'echec'].map(k => el('label', { class: 'mka-case' }, el('input', { type: 'checkbox', role: 'switch', 'data-fp-email': k, checked: r.emails[k] }), el('span', { texte: t('fp_e_' + k) })));

  const champ = (nom, libelle, ...contenu) => el('div', { class: 'mka-champ mka-fp-champ' }, el('label', { for: id(nom), texte: libelle }), ...contenu, erreur(nom));
  const reglages = el('div', { class: 'mka-fp-grille', 'data-fp-reglages': true },
    fois,
    el('div', { class: 'mka-champ mka-fp-champ' }, el('label', { for: id('acompte'), texte: t('fp_acompte') }), el('div', { class: 'mka-fp-ligne' }, acompte, unite), erreur('acompte')),
    rythme,
    champ('jours', t('fp_derniere'), el('div', { class: 'mka-fp-ligne' }, jours, el('span', { class: 'mka-meta', texte: t('fp_jours') }))),
    champ('relances', t('fp_echec'), relances),
    champ('min', t('fp_min'), el('div', { class: 'mka-fp-ligne' }, min, el('span', { class: 'mka-meta', texte: `${symbole(devise)} · ${t('fp_par_commande')}` }))),
    el('fieldset', { class: 'mka-fp-emails' }, el('legend', { texte: t('fp_emails') }), el('div', { class: 'mka-fp-cases' }, ...cases),
      el('a', { href: '#/reglages/emails', class: 'mka-fp-lien', 'data-fp-textes': true, texte: t('fp_textes') + ' ›' })));

  /* Appliquer aussi à : autres billets, cochés pour recevoir la même règle */
  const autres = tickets.filter(x => x.id !== ticket.id);
  const choisis = new Set();
  const compte = el('span', { class: 'mka-meta' });
  const majCompte = () => { compte.textContent = choisis.size ? t('fp_choisis', { n: choisis.size }) : ''; };
  const aussi = autres.length ? el('details', { class: 'mka-fp-aussi', 'data-fp-aussi': true },
    el('summary', {}, el('span', { class: 'mka-fp-aussi-titre', texte: t('fp_aussi') }), compte, el('span', { class: 'mka-bt mka-bt--petit', 'aria-hidden': 'true', texte: t('fp_choisir') })),
    el('p', { class: 'mka-aide', texte: t('fp_aussi_aide') }),
    el('div', { class: 'mka-fp-aussi-liste' }, ...autres.map(x => el('label', { class: 'mka-case' },
      el('input', { type: 'checkbox', 'data-fp-aussi-billet': x.id, onchange: e => { if (e.target.checked) choisis.add(x.id); else choisis.delete(x.id); majCompte(); } }),
      el('span', { texte: x.name }))))) : null;

  const lire = () => ({
    billet: ticket.id, actif: actif.checked,
    fois: Number(fois.querySelector('input:checked')?.value || 3),
    acompte_type: unite.querySelector('input:checked')?.value === 'pourcentage' ? 'pourcentage' : 'montant',
    acompte: Number(acompte.value), rythme: rythme.querySelector('input:checked')?.value || 'mois',
    jours_avant: Number(jours.value), relances: Number(relances.value), min: min.value === '' ? 0 : Number(min.value),
    emails: Object.fromEntries(cases.map(c => { const i = c.querySelector('input'); return [i.dataset.fpEmail, i.checked]; })),
  });

  /* aperçu acheteur */
  const apercu = el('div', { class: 'mka-fp-apercu', 'data-fp-apercu': true, 'aria-live': 'polite' });
  const date = premierJour(ticket.date);
  function majApercu() {
    const v = lire();
    const plan = v.actif && prix ? apercuFois({ regle: v, prix, date, aujourdhui }) : null;
    const tete = [el('h3', { texte: t('fp_apercu') }), prix ? el('p', { class: 'mka-meta', texte: t('fp_apercu_rel', { p: argent(prix, devise) }) }) : null];
    if (!plan) { apercu.replaceChildren(...tete, el('p', { class: 'mka-aide', texte: v.actif ? t('fp_pas_propose') : t('fp_eteint') })); return; }
    const ligne = (i, quand, quoi, m) => el('li', { class: 'mka-fp-ech' }, el('span', { class: 'mka-fp-rond', 'data-premier': i === 1 ? '' : null, texte: String(i) }),
      el('span', { class: 'mka-fp-ech-txt' }, el('span', { texte: quand }), el('span', { class: 'mka-meta', texte: quoi })), el('b', { texte: argent(m, devise) }));
    apercu.replaceChildren(...tete, el('div', { class: 'mka-fp-carte', lang: 'en' },
      el('div', { class: 'mka-fp-option' }, el('span', { texte: 'Pay in full' }), el('b', { texte: argent(prix, devise) })),
      el('div', { class: 'mka-fp-option', 'data-choisie': '' }, el('span', { texte: `Pay in ${plan.fois}` }), el('span', { texte: `${argent(plan.acompte, devise)} today` })),
      el('ol', { class: 'mka-fp-echs', lang: langue === 'en' ? 'en' : 'fr' }, ligne(1, t('fp_aujourdhui'), t('fp_acompte'), plan.acompte),
        ...plan.echeances.map((e, i) => ligne(i + 2, jourTexte(e.date), t('fp_paiement_n', { n: i + 2 }), e.montant)))));
  }
  const majEtat = () => { montrer(reglages, actif.checked); majApercu(); };

  const enr = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-fp-enregistrer': true, texte: t('fp_enregistrer') });
  const verifier = v => {
    const fautes = [];
    if (v.actif) {
      if (v.acompte_type === 'pourcentage' ? !(v.acompte >= 1 && v.acompte <= 90) : !(v.acompte > 0 && (!prix || v.acompte * 100 < prix))) fautes.push(['acompte', v.acompte_type === 'pourcentage' ? 'fp_err_pct' : 'fp_err_acompte']);
      if (!(Number.isInteger(v.jours_avant) && v.jours_avant >= 0 && v.jours_avant <= 365)) fautes.push(['jours', 'fp_err_jours']);
      if (!(v.min >= 0)) fautes.push(['min', 'fp_err_min']);
    }
    bloc.querySelectorAll('.mka-err').forEach(p => { p.textContent = ''; });
    bloc.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
    for (const [nom, cle] of fautes) { bloc.querySelector('#' + id(nom) + '-err').textContent = t(cle); bloc.querySelector('#' + id(nom)).setAttribute('aria-invalid', 'true'); }
    if (fautes.length) bloc.querySelector('#' + id(fautes[0][0])).focus();
    return !fautes.length;
  };
  enr.addEventListener('click', async () => {
    const v = lire();
    if (!verifier(v)) return;
    const cibles = new Set([ticket.id, ...choisis]);
    const suivantes = [...regles.filter(x => !cibles.has(x.billet)), ...[...cibles].map(b => ({ ...v, billet: b }))];
    enr.disabled = true;
    try {
      await enregistrer(suivantes);
      annoncer(t('fp_ok', { x: ticket.name }), { ton: 'ok' });
      fini?.();
    } catch (e) {
      if (e?.statut === 401) return;
      annoncer(e?.statut === 409 ? t('fp_conflit') : t('err_reseau'), { ton: 'erreur' });
    } finally { enr.disabled = false; }
  });

  const bloc = el('section', { class: 'mka-fp', 'data-fp-bloc': ticket.id, 'aria-labelledby': id('titre') },
    el('div', { class: 'mka-fp-reglage' },
      el('div', { class: 'mka-fp-tete' }, el('h3', { id: id('titre'), texte: t('fp_titre') }),
        el('label', { class: 'mka-fp-interrupteur', for: id('actif') }, el('span', { texte: t('fp_propose') }), actif)),
      el('p', { class: 'mka-aide', texte: t('fp_aide') }),
      reglages, aussi, el('div', { class: 'mka-actions mka-fp-actions' }, enr)),
    apercu);
  bloc.addEventListener('input', majApercu);
  bloc.addEventListener('change', e => { if (e.target === actif) majEtat(); else majApercu(); });
  /* erreur effacée dès que le champ est corrigé */
  bloc.addEventListener('input', e => { const err = e.target.id && bloc.querySelector('#' + e.target.id + '-err'); if (err) err.textContent = ''; e.target.removeAttribute?.('aria-invalid'); });
  majEtat();
  return bloc;
}
