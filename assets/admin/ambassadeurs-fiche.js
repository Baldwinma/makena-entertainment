// Ambassadeurs : fiche d'une personne dans le panneau (candidature, code, notes, ventes, vente hors ligne, décisions).
import { t, etendre, cite } from './i18n.js';
import { el, dollars } from './dom.js';
import { jour, nombre, rang } from './ventes-pieces.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { compter } from './mouvement.js';
import { nomDe, billetsDe } from './ambassadeurs-course.js';

etendre({
  am_code: ['Code promo', 'Discount code'], am_code_aide: ['Vide : le code est fait avec le prénom. Approuver crée le code dans Stripe (remise de Réglages › Ambassadeurs) et envoie l’e-mail de bienvenue.', 'Empty: the code is made from the first name. Approving creates the code in Stripe (discount from Settings › Ambassadors) and sends the welcome email.'],
  am_notes: ['Notes, visibles seulement ici', 'Notes, only visible here'], am_enr_notes: ['Enregistrer les notes', 'Save notes'], am_enregistrer: ['Enregistrer', 'Save'],
  am_approuver: ['Approuver', 'Approve'], am_quand_meme: ['Approuver quand même', 'Approve anyway'], am_refuser: ['Refuser', 'Reject'], am_retirer: ['Retirer', 'Remove'],
  am_err_code: ['Code refusé : 3 à 30 lettres, chiffres, « - » ou « _ ».', 'Code refused: 3 to 30 letters, digits, “-” or “_”.'],
  am_confirmer_refus: ['Refuser la candidature de {n} ?', 'Reject {n}’s application?'], am_confirmer_retrait: ['Retirer {n} ? Son code {c} ne marchera plus. Ses ventes restent comptées.', 'Remove {n}? Their code {c} will stop working. Their sales stay counted.'],
  am_confirmer_code: ['Remplacer {a} par {c} pour {n} ? L’ancien code ne marchera plus.', 'Replace {a} with {c} for {n}? The old code will stop working.'],
  am_rendu: ['remboursé {m}', 'refunded {m}'], am_ventes: ['Ses ventes', 'Their sales'], am_ventes_vide: ['Aucune vente pour l’instant.', 'No sales yet.'], am_n_billets: ['{n} billets', '{n} tickets'], am_n_billet: ['1 billet', '1 ticket'],
  am_t_billets: ['billets', 'tickets'], am_t_billets_1: ['billet', 'ticket'], am_t_ventes: ['de ventes', 'in sales'], am_t_com: ['gagnés', 'earned'], am_t_com_p: ['gagnés, {p} %', 'earned, {p}%'],
  am_encore: ['Encore {n} billets avant la commission Elite.', '{n} more tickets to the Elite commission.'], am_encore_1: ['Encore 1 billet avant la commission Elite.', '1 more ticket to the Elite commission.'],
  am_vente: ['Ajouter une vente hors ligne', 'Add an offline sale'], am_soiree: ['Soirée', 'Event'], am_nb: ['Billets', 'Tickets'], am_montant: ['Montant payé ($)', 'Amount paid ($)'], am_ajouter: ['Ajouter la vente', 'Add sale'],
  am_err_vente: ['Indiquez la soirée, au moins 1 billet et un montant.', 'Enter the event, at least 1 ticket and an amount.'],
  am_insta: ['Instagram', 'Instagram'], am_email: ['E-mail', 'Email'], am_ville: ['Ville', 'City'], am_pourquoi: ['Pourquoi', 'Why'], am_connu: ['Nous a connus par', 'Heard about us via'], am_parrain: ['Code de parrainage', 'Referral code'], am_niveau: ['Niveau', 'Tier'],
  am_le: ['Candidature du {d}', 'Applied on {d}'],
});

export const FORMAT_CODE = /^[A-Z0-9_-]{3,30}$/i;
/** Refus ou retrait : question qui nomme la personne (et le code qui s'arrête). */
export const confirmerRefus = a => window.confirm(a.status === 'approved' ? t('am_confirmer_retrait', { n: nomDe(a), c: a.discount_code || '—' }) : t('am_confirmer_refus', { n: nomDe(a) }));

/**
 * agir : { approuver(a, code, notes), refuser(a, notes), notes(a, notes), vendre(a, vente) } → promesse ; rejetée, son message s'affiche ici.
 * Le nœud ouvert se rouvre tel quel (mêmes saisies) quand une vente vient d'être ajoutée : `saisie` garde code et notes.
 */
export function ouvrirFiche(a, { agir, regle, saisie = {} }) {
  const ok = a.status === 'approved', attente = a.status === 'pending';
  const err = el('p', { class: 'mka-err', role: 'alert', 'data-am-err': true });
  const boutons = [];
  const lancer = faire => async () => {
    err.textContent = ''; boutons.forEach(b => { b.disabled = true; });
    try { await faire(); } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); err.scrollIntoView({ block: 'nearest' }); } finally { boutons.forEach(b => { b.disabled = false; }); }
  };
  const bouton = (texte, attr, classe, faire) => { const b = el('button', { type: 'button', class: 'vz-bt ' + classe, [attr]: true, texte, onclick: lancer(faire) }); boutons.push(b); return b; };
  const champ = (nom, libelle, noeud, aide) => { noeud.id = 'am-' + nom; if (aide) noeud.setAttribute('aria-describedby', 'am-' + nom + '-aide'); return el('div', { class: 'mka-champ' }, el('label', { for: noeud.id, texte: libelle }), noeud, aide ? el('p', { class: 'vz-s', id: 'am-' + nom + '-aide', texte: aide }) : null); };

  const code = el('input', { name: 'code', value: saisie.code ?? (a.discount_code || ''), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 30 });
  const notes = el('textarea', { name: 'notes', rows: 3, texte: saisie.notes ?? (a.notes || '') });
  const val = x => x.value.trim();
  const codeBon = vide => { if ((vide && !val(code)) || FORMAT_CODE.test(val(code))) return true; err.textContent = t('am_err_code'); code.focus(); return false; };

  const approuver = async () => { if (codeBon(true)) await agir.approuver(a, val(code), val(notes)); };
  const refuser = async () => { if (confirmerRefus(a)) await agir.refuser(a, val(notes)); };
  const enregistrer = async () => {
    const nouveau = val(code).toUpperCase(), ancien = String(a.discount_code || '').toUpperCase();
    if (nouveau === ancien) return agir.notes(a, val(notes));
    if (!codeBon(false) || (ancien && !window.confirm(t('am_confirmer_code', { a: ancien, c: nouveau, n: nomDe(a) })))) return;
    await agir.approuver(a, val(code), val(notes));
  };

  const manque = regle && a.tier !== 'elite' ? regle.seuil - billetsDe(a) : 0;
  const chiffres = ok ? el('div', {}, el('dl', { class: 'vz-trio' }, ...[['n', billetsDe(a), nombre, t('am_t_billets', { n: billetsDe(a) })], ['v', a.total_revenue_cents || 0, dollars, t('am_t_ventes')], ['c', a.commission_earned_cents || 0, dollars, regle ? t('am_t_com_p', { p: a.tier === 'elite' ? regle.elite : regle.scout }) : t('am_t_com')]]
    .map(([k, v, format, n]) => el('div', {}, el('dt', { texte: n }), compter(el('dd'), v, { format, cle: `am:f${k}${a.id}` })))), manque > 0 ? el('p', { class: 'vz-s am-manque', texte: t(manque === 1 ? 'am_encore_1' : 'am_encore', { n: nombre(manque) }) }) : null) : null;

  const ventes = a.sales || [];
  const blocVentes = ok || ventes.length ? el('div', { 'data-am-ventes': true }, el('h3', { texte: t('am_ventes') }), ventes.length ? el('ul', { class: 'am-ul', role: 'list' }, ...ventes.map(v => el('li', {}, rang({ nom: v.event_names || '—', valeur: dollars(v.amount_paid_cents),
    sous: [v.customer_name, Number(v.tickets_count) === 1 ? t('am_n_billet') : t('am_n_billets', { n: v.tickets_count ?? 0 }), v.refunded_cents ? t('am_rendu', { m: dollars(v.refunded_cents) }) : ''].filter(Boolean).join(', '), sousDroite: jour(v.purchased_at) })))) : el('p', { class: 'vz-vide', texte: t('am_ventes_vide') }), ok ? venteHorsLigne() : null) : null;

  function venteHorsLigne() {
    const soiree = el('input', { name: 'soiree', autocomplete: 'off' }), nb = el('input', { name: 'billets', type: 'number', min: 1, step: 1, value: 1, inputmode: 'numeric' }), montant = el('input', { name: 'montant', type: 'number', min: 0, step: '0.01', inputmode: 'decimal' });
    const e = el('p', { class: 'mka-err', role: 'alert' });
    return el('details', { class: 'vz-pli', 'data-am-hors-ligne': true }, el('summary', { texte: t('am_vente') }), el('div', { class: 'vz-pli-corps am-vente' }, champ('soiree', t('am_soiree'), soiree), el('div', { class: 'vz-champs' }, champ('billets', t('am_nb'), nb), champ('montant', t('am_montant'), montant)), e,
      bouton(t('am_ajouter'), 'data-am-vente', '', async () => {
        const n = Number(nb.value), m = Number(montant.value); e.textContent = '';
        if (!val(soiree) || !(n >= 1) || !(m >= 0) || montant.value === '') { e.textContent = t('am_err_vente'); return; }
        await agir.vendre(a, { eventName: val(soiree), ticketsCount: Math.round(n), amountPaidCents: Math.round(m * 100), discountCode: a.discount_code || undefined }, { code: code.value, notes: notes.value });
      })));
  }

  const insta = String(a.instagram_handle || '').replace(/^@/, '').trim();
  const info = (k, v) => (v ? el('div', { class: 'am-info' }, el('dt', { texte: t(k) }), el('dd', {}, v)) : null);
  const infos = el('dl', { class: 'am-infos' }, info('am_insta', insta && el('a', { href: 'https://www.instagram.com/' + encodeURIComponent(insta) + '/', target: '_blank', rel: 'noopener noreferrer', texte: '@' + insta })), info('am_email', a.email), info('am_connu', a.how_heard), info('am_parrain', a.referral_code), ok ? info('am_pourquoi', a.why) : null, ok ? info('am_niveau', a.tier === 'elite' ? 'Elite' : 'Scout') : null);
  const pied = ok ? [bouton(t('am_retirer'), 'data-am-refuser', 'vz-bt--mal', refuser), bouton(t('am_enregistrer'), 'data-am-enregistrer', 'vz-bt--plein', enregistrer)]
    : [attente ? bouton(t('am_refuser'), 'data-am-refuser', 'vz-bt--mal', refuser) : null, bouton(t(attente ? 'am_approuver' : 'am_quand_meme'), 'data-am-approuver', 'vz-bt--plein', approuver)];

  ouvrirPanneau({ titre: nomDe(a), sous: [a.city, a.created_at ? t('am_le', { d: jour(a.created_at) }) : ''].filter(Boolean).join(', '), cle: 'ambassadeur' },
    chiffres, !ok && a.why ? el('p', { class: 'am-mot', texte: cite(a.why) }) : null,
    champ('code', t('am_code'), code, ok ? null : t('am_code_aide')), el('div', {}, champ('notes', t('am_notes'), notes), ok ? null : bouton(t('am_enr_notes'), 'data-am-notes', 'am-bt-notes', () => agir.notes(a, val(notes)))),
    blocVentes, infos, el('div', { class: 'am-pied' }, err, el('div', { class: 'am-actes' }, ...pied.filter(Boolean))));
  document.getElementById('vz-pan').dataset.amFiche = a.id;
}
