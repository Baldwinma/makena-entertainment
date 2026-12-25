// Ventes → Listes : inscrits des listes courtes du site (Get notified avec l'e-mail seul, listes d'attente des soirées complètes).
// Lit admin-listes ; chaque liste se déplie (e-mails, plus récents d'abord), se copie ou s'exporte en CSV.
import { t, etendre } from './i18n.js';
import { el, remplir, telechargerCsv, squelette } from './dom.js';

etendre({
  ls_titre: ['Listes', 'Lists'],
  ls_intro: ['Inscrits de la page Sign up, de Get notified (e-mail seul) et des listes d’attente des soirées complètes.', 'Sign up page, Get notified (email only) and waitlist sign-ups for sold-out parties.'],
  ls_notif: ['Get notified', 'Get notified'], ls_attente: ['Liste d’attente', 'Waitlist'], ls_membres: ['Page Sign up', 'Sign up page'],
  ls_n: ['{n} inscrits', '{n} sign-ups'], ls_1: ['1 inscrit', '1 sign-up'],
  ls_prevenu: ['prévenu le {d}', 'alerted {d}'],
  ls_copier: ['Copier les e-mails', 'Copy emails'], ls_copie: ['E-mails copiés', 'Emails copied'], ls_csv: ['Exporter CSV', 'Export CSV'],
  ls_vide: ['Aucun inscrit pour l’instant. Les e-mails laissés sur le site apparaîtront ici.', 'No sign-ups yet. Emails left on the site will show here.'],
});

const date = s => { const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };

/* ce que les inscrits veulent, du plus demandé au moins demandé ; rien si personne n'a choisi */
function gouts(inscrits) {
  const n = new Map();
  for (const i of inscrits) for (const c of i.choix || []) n.set(c, (n.get(c) || 0) + 1);
  return n.size ? el('p', { class: 'mka-sous', 'data-ls-gouts': true, texte: [...n].sort((a, b) => b[1] - a[1]).map(([c, x]) => `${c} : ${x}`).join(' · ') }) : null;
}

function bloc(l, { annoncer }) {
  const n = l.inscrits.length;
  const emails = l.inscrits.map(i => i.email);
  const membres = l.type === 'membres';
  const copier = el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('ls_copier'), onclick: async () => {
    try { await navigator.clipboard.writeText(emails.join(', ')); annoncer(t('ls_copie'), { ton: 'ok' }); } catch { /* presse-papiers refusé : le CSV reste possible */ }
  } });
  const csv = el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-ls-csv': true, texte: t('ls_csv'),
    onclick: () => telechargerCsv(`liste-${l.liste.replace(/[^a-z0-9_-]+/gi, '-')}.csv`, membres
      ? [['first_name', 'last_name', 'email', 'phone', 'date'], ...l.inscrits.map(i => [i.prenom || '', i.nom || '', i.email, i.tel || '', i.t])]
      : l.type === 'notif' ? [['email', 'first_name', 'phone', 'choices', 'date', 'alerted'], ...l.inscrits.map(i => [i.email, i.prenom || '', i.tel || '', (i.choix || []).join(', '), i.t, i.alerte || ''])]
      : [['email', 'date', 'alerted'], ...l.inscrits.map(i => [i.email, i.t, i.alerte || ''])]) });
  return el('details', { class: 'mka-ls', 'data-ls-liste': l.liste },
    el('summary', { class: 'mka-ls-tete' },
      el('span', { class: 'mka-ls-type', texte: t(l.type === 'attente' ? 'ls_attente' : membres ? 'ls_membres' : 'ls_notif') }),
      el('b', { class: 'mka-ls-nom', texte: l.nom }),
      el('span', { class: 'mka-ls-n', texte: n === 1 ? t('ls_1') : t('ls_n', { n }) })),
    gouts(l.inscrits),
    el('div', { class: 'mka-ls-actions' }, copier, csv),
    el('ul', { class: 'mka-ls-emails' }, ...l.inscrits.map(i => el('li', {}, el('span', { texte: membres ? `${i.prenom || ''} ${i.nom || ''} · ${i.email}${i.tel ? ' · ' + i.tel : ''}`.trim() : [i.email, i.prenom, i.tel, (i.choix || []).join(', ')].filter(Boolean).join(' · ') }), el('small', { texte: i.alerte ? `${date(i.t)} · ${t('ls_prevenu', { d: date(i.alerte) })}` : date(i.t) })))));
}

export async function afficherListes(zone, { fonction, annoncer, signaler }) {
  const recharger = () => afficherListes(zone, { fonction, annoncer, signaler });
  zone.setAttribute('aria-busy', 'true');
  remplir(zone, el('h2', { texte: t('ls_titre') }), squelette(t('chargement'), 'court'));
  let r;
  try { r = await fonction('admin-listes'); } catch (e) { zone.removeAttribute('aria-busy'); return signaler(e, recharger); }
  zone.removeAttribute('aria-busy');
  const listes = r.listes || [];
  remplir(zone, el('h2', { texte: t('ls_titre') }), el('p', { class: 'mka-sous', texte: t('ls_intro') }),
    el('div', { class: 'mka-cadre mka-ls-cadre' }, ...(listes.length ? listes.map(l => bloc(l, { annoncer })) : [el('p', { class: 'mka-vide', texte: t('ls_vide') })])));
}
