// Écran « Avis » (propriétaire, AU6) : avis laissés depuis l'e-mail du lendemain. Filtre par statut,
// Publier / Masquer en un clic. Les avis publiés s'affichent sur la page destination dès 3.
import { t } from './i18n.js';
import { el, remplir } from './dom.js';

const STATUTS = ['attente', 'publie', 'masque'];
const etoiles = n => '★'.repeat(n) + '☆'.repeat(5 - n);

export async function afficherAvis(main, { fonction, annoncer, signaler, actif = () => true }) {
  const recharger = () => afficherAvis(main, { fonction, annoncer, signaler, actif });
  main.className = 'ad-main ad-main--avis';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('av_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let liste;
  try { liste = (await fonction('admin-avis')).avis || []; } catch (e) { main.removeAttribute('aria-busy'); if (actif()) signaler(e, recharger); return; }
  if (!actif()) return;
  main.removeAttribute('aria-busy');
  let filtre = liste.some(a => a.statut === 'attente') ? 'attente' : 'publie';
  const zone = el('div', { class: 'ad-av-liste', 'aria-live': 'polite' });
  const compte = s => liste.filter(a => a.statut === s).length;
  const onglets = el('div', { class: 'ad-av-filtres', role: 'group', 'aria-label': t('av_filtre') });

  async function changer(a, statut, bouton) {
    bouton.disabled = true;
    try {
      await fonction('admin-avis', { methode: 'POST', corps: { cle: a.cle, statut } });
      a.statut = statut;
      annoncer(t(statut === 'publie' ? 'av_ok_publie' : 'av_ok_masque'));
      dessiner();
    } catch (e) { bouton.disabled = false; signaler(e); }
  }

  function carte(a) {
    const actions = [];
    if (a.statut !== 'publie') { const b = el('button', { type: 'button', class: 'ad-bt ad-bt--plein', 'data-av-publier': a.cle, texte: t('av_publier') }); b.addEventListener('click', () => changer(a, 'publie', b)); actions.push(b); }
    if (a.statut !== 'masque') { const b = el('button', { type: 'button', class: 'ad-bt ad-bt--danger', 'data-av-masquer': a.cle, texte: t('av_masquer') }); b.addEventListener('click', () => changer(a, 'masque', b)); actions.push(b); }
    return el('li', { class: 'ad-av-carte', 'data-av': a.cle },
      el('div', { class: 'ad-av-haut' },
        el('span', { class: 'ad-av-et', 'aria-label': t('av_note').replace('{n}', a.note), texte: etoiles(a.note) }),
        el('span', { class: 'ad-av-soiree', texte: a.soiree || a.billet })),
      a.texte ? el('p', { class: 'ad-av-texte', texte: a.texte }) : el('p', { class: 'ad-av-texte ad-meta', texte: t('av_sans_texte') }),
      el('p', { class: 'ad-meta ad-av-qui', texte: [a.prenom || '—', a.email, String(a.date || '').slice(0, 10)].join(' · ') }),
      el('div', { class: 'ad-av-actions' }, ...actions));
  }

  function dessiner() {
    remplir(onglets, ...STATUTS.map(s => {
      const b = el('button', { type: 'button', class: 'ad-bt', 'aria-pressed': String(s === filtre), 'data-av-filtre': s, texte: `${t('av_' + s)} · ${compte(s)}` });
      b.addEventListener('click', () => { filtre = s; dessiner(); });
      return b;
    }));
    const vus = liste.filter(a => a.statut === filtre);
    remplir(zone, vus.length ? el('ul', { class: 'ad-av-ul' }, ...vus.map(carte)) : el('p', { class: 'ad-vide', texte: t(liste.length ? 'av_vide_filtre' : 'av_vide') }));
  }
  remplir(main,
    el('h1', { texte: t('av_titre') }),
    el('p', { class: 'ad-sous', texte: t('av_intro') }),
    onglets, zone);
  dessiner();
}
