// Écran « Ambassadeurs » (propriétaire) : commissions gagnées, course aux billets, candidatures à approuver, refusés.
// Appelle sans la changer la fonction admin-ambassadors (GET, POST {id, action, …}) ; la ligne Elite vient de Réglages › Ambassadeurs.
import { t, etendre, nomme, cite } from './i18n.js';
import { el, dollars, remplir, squelette } from './dom.js';
import { jourMois, nombre, rang } from './ventes-pieces.js';
import { fermerPanneau } from './ventes-panneau.js';
import { mouvementReduit } from './ventes-graphes.js';
import { compter, reordonner, retirer, tete } from './mouvement.js';
import { course, nomDe, billetsDe } from './ambassadeurs-course.js';
import { ouvrirFiche, confirmerRefus } from './ambassadeurs-fiche.js';

etendre({
  am_titre: ['Ambassadeurs', 'Ambassadors'], am_gagnees: ['Commissions gagnées', 'Commissions earned'],
  am_total: ['{n} ambassadeurs, {b}, {v} de ventes.', '{n} ambassadors, {b}, {v} in sales.'], am_total_1: ['1 ambassadeur, {b}, {v} de ventes.', '1 ambassador, {b}, {v} in sales.'], am_vendus: ['{n} billets', '{n} tickets'], am_vendus_1: ['1 billet', '1 ticket'],
  am_candidatures: ['Candidatures', 'Applications'], am_cand_vide: ['Aucune candidature en attente.', 'No application waiting.'], am_refuses: ['Refusés', 'Rejected'],
  am_attente_1: ['1 candidature à lire', '1 application to read'], am_attente_n: ['{n} candidatures à lire', '{n} applications to read'],
  am_ok_code: ['Nouveau code {c} pour {n} ; l’ancien code {a} est désactivé.', 'New code {c} for {n}; the old code {a} is disabled.'],
  am_ok_code_sans: ['Nouveau code {c} pour {n}. L’ancien code {a} n’a pas pu être désactivé : désactivez-le dans Stripe.', 'New code {c} for {n}. The old code {a} could not be disabled: disable it in Stripe.'],
  am_ok_refuse_sans: ['{n} : refus enregistré. Son code {a} n’a pas pu être désactivé : désactivez-le dans Stripe.', '{n} rejected. Their code {a} could not be disabled: disable it in Stripe.'],
  am_ok_approuve: ['{n} rejoint la course : code {c} créé dans Stripe, e-mail de bienvenue envoyé.', '{n} joins the race: code {c} created in Stripe, welcome email sent.'],
  am_ok_approuve_sans: ['{n} rejoint la course : code {c} créé dans Stripe. L’e-mail de bienvenue n’est pas parti : prévenez la personne.', '{n} joins the race: code {c} created in Stripe. The welcome email was not sent: tell the person.'],
  am_ok_refuse: ['Candidature de {n} refusée.', '{n}’s application rejected.'], am_ok_retire: ['{n} n’est plus ambassadeur, son code {a} est coupé.', '{n} is no longer an ambassador, their code {a} is off.'],
  am_ok_notes: ['Notes enregistrées.', 'Notes saved.'], am_ok_vente: ['Vente ajoutée : {s}.', 'Sale added: {s}.'],
});

let demande = 0;

export async function afficherAmbassadeurs(main, ctx) {
  const n = ++demande;
  const { fonction, annoncer, signaler } = ctx;
  const perime = () => n !== demande || (ctx.actif && !ctx.actif());
  main.className = 'mka-main mka-main--ambassadeurs';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('div', { class: 'vz' }, tete(t('am_titre')), squelette(t('chargement'))));
  const lire = async () => (await fonction('admin-ambassadors')).ambassadors || [];
  let liste, regle;
  try {
    [liste, regle] = await Promise.all([lire(), fonction('admin-site', { query: '?action=reglage&nom=ambassadeurs' }).then(d => (d.contenu?.seuil_elite ? { seuil: Number(d.contenu.seuil_elite), scout: d.contenu.commission_scout, elite: d.contenu.commission_elite } : null), () => null)]);
  } catch (e) { if (perime()) return; main.removeAttribute('aria-busy'); return signaler(e, () => afficherAmbassadeurs(main, ctx)); }
  if (perime()) return;
  main.removeAttribute('aria-busy');

  const gros = el('span', { class: 'vz-gros', 'data-am-commission': true }), phrase = el('p', { class: 'am-phrase', 'data-am-phrase': true });
  const alerte = el('button', { type: 'button', class: 'am-alerte', 'data-am-attente': true, onclick: () => cands.scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' }) });
  const piste = course({ regle, ouvrir });
  const candL = el('ul', { class: 'am-ul', role: 'list' }), refusL = el('ul', { class: 'am-ul', role: 'list' });
  const bloc = (cle, titre, corps) => el('section', { class: 'vz-sec', 'data-am-bloc': cle, 'aria-labelledby': 'am-t-' + cle }, el('header', { class: 'vz-sec-t' }, el('h2', { id: 'am-t-' + cle, texte: t(titre) })), corps);
  const cands = bloc('candidatures', 'am_candidatures', candL), refus = bloc('refuses', 'am_refuses', refusL);

  const trouver = id => liste.find(a => String(a.id) === String(id));
  function ouvrir(id, saisie) { const a = trouver(id); if (a) ouvrirFiche(a, { agir, regle, saisie }); }

  const cartes = new Map(); /* candidature → sa carte, gardée d'un dessin à l'autre */
  function candidature(a) {
    const err = el('p', { class: 'mka-err', role: 'alert' });
    const bt = (texte, attr, classe, faire) => el('button', { type: 'button', class: 'vz-bt ' + classe, [attr]: a.id, texte: t(texte), 'aria-label': nomme(t(texte), nomDe(a)), onclick: async () => {
      const tous = [...li.querySelectorAll('button')]; err.textContent = ''; tous.forEach(b => { b.disabled = true; });
      try { await faire(); } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); } finally { tous.forEach(b => { b.disabled = false; }); }
    } });
    const li = el('li', { class: 'am-cand', 'data-am-cand': a.id, 'data-mv': 'c' + a.id },
      el('button', { type: 'button', class: 'am-cand-bt', 'data-amb': a.id, onclick: () => ouvrir(a.id) }, el('span', {}, el('b', { texte: nomDe(a) }), ' ', el('small', { texte: [a.city, jourMois(a.created_at)].filter(Boolean).join(', ') })), a.why ? el('span', { class: 'am-cand-p', texte: cite(a.why) }) : null),
      err, el('div', { class: 'am-actes' }, bt('am_refuser', 'data-am-refus-vite', 'vz-bt--mal', async () => { if (confirmerRefus(a)) await agir.refuser(a, a.notes || ''); }), bt('am_approuver', 'data-am-oui-vite', 'vz-bt--plein', () => agir.approuver(a, '', a.notes || ''))));
    return li;
  }
  function dessiner() {
    const par = s => liste.filter(a => a.status === s), somme = k => liste.reduce((s, a) => s + (Number(a[k]) || 0), 0), attente = par('pending'), non = par('rejected'), ok = par('approved');
    compter(gros, somme('commission_earned_cents'), { format: dollars, cle: 'am:commission' });
    phrase.textContent = t('am_total', { n: nombre(ok.length), b: t('am_vendus', { n: nombre(liste.reduce((s, a) => s + billetsDe(a), 0)) }), v: dollars(somme('total_revenue_cents')) });
    alerte.hidden = !attente.length; alerte.textContent = attente.length === 1 ? t('am_attente_1') : t('am_attente_n', { n: nombre(attente.length) });
    for (const a of attente) if (!cartes.has(a.id)) cartes.set(a.id, candidature(a));
    for (const id of cartes.keys()) if (!attente.some(a => a.id === id)) cartes.delete(id);
    reordonner(candL, () => remplir(candL, ...(attente.length ? attente.map(a => cartes.get(a.id)) : [el('li', { class: 'vz-vide', texte: t('am_cand_vide') })])));
    refus.hidden = !non.length;
    reordonner(refusL, () => remplir(refusL, ...non.map(a => el('li', { 'data-mv': 'r' + a.id }, rang({ nom: nomDe(a), valeur: '›', sous: a.city || a.email || '', faire: () => ouvrir(a.id), attrs: { 'data-amb': a.id } })))));
    piste.peindre(liste);
  }

  /** Envoie, relit la liste (les commissions se calculent au serveur), puis montre le changement à l'écran. */
  async function envoyer(a, corps, ok, { sens = 0, garder = false } = {}) {
    const r = await fonction('admin-ambassadors', { methode: 'POST', corps: { id: a.id, ...corps } }) || {};
    if (!garder) fermerPanneau();
    annoncer(ok(r), { ton: 'ok' });
    const carte = sens ? cartes.get(a.id) : null;
    const [neuve] = await Promise.all([lire().catch(e => { signaler(e, () => afficherAmbassadeurs(main, ctx)); return null; }), carte?.isConnected ? retirer(carte, sens) : null]);
    if (!neuve || perime()) return;
    liste = neuve; cartes.delete(a.id);
    dessiner();
  }
  const agir = {
    approuver: (a, code, notes) => envoyer(a, { action: 'approve', discountCode: code, notes }, r => {
      const c = r.discountCode || code.toUpperCase(), v = { n: nomDe(a), c, a: a.discount_code || '' };
      if (a.status === 'approved') return t(r.oldCodeDisabled === false ? 'am_ok_code_sans' : 'am_ok_code', v);
      return t(r.emailSent ? 'am_ok_approuve' : 'am_ok_approuve_sans', v);
    }, { sens: 1 }),
    refuser: (a, notes) => envoyer(a, { action: 'reject', notes }, r => t(r.codeDisabled === false ? 'am_ok_refuse_sans' : a.status === 'approved' && a.discount_code ? 'am_ok_retire' : 'am_ok_refuse', { n: nomDe(a), a: a.discount_code || '' }), { sens: -1 }),
    notes: (a, notes) => envoyer(a, { action: 'update_notes', notes }, () => t('am_ok_notes')),
    vendre: async (a, vente, saisie) => { await envoyer(a, { action: 'add_manual_sale', ...vente }, () => t('am_ok_vente', { s: vente.eventName }), { garder: true }); if (!perime() && document.getElementById('vz-pan')?.open) ouvrir(a.id, saisie); },
  };

  remplir(main, el('div', { class: 'vz am', 'data-am-liste': true }, tete(t('am_titre')), el('div', { class: 'am-deux' },
    el('div', {}, el('section', { class: 'am-haut', 'data-am-total': true, 'aria-label': t('am_gagnees') }, el('p', { class: 'vz-quoi', texte: t('am_gagnees') }), gros, phrase, alerte), piste.noeud), el('div', { class: 'am-cote' }, cands, refus))));
  dessiner();
}
