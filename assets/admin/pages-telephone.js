// La page telle qu'elle est (brouillon compris) dans un cadre de téléphone : rendue à 390 px de large, réduite pour tenir.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';

etendre({
  pg_tel_titre: ['Aperçu de {x} sur téléphone', 'Phone preview of {x}'],
  pg_tel_rien: ["Cette partie est sur toutes les pages : ouvrez-en une pour la voir.", 'This part is on every page: open one to see it.'],
  pg_tel_err: ['Aperçu indisponible pour le moment.', 'Preview unavailable for now.'],
});
const LARGEUR = 390;

export function telephone(jeton) {
  const ecran = el('div', { class: 'pg-tel-e' });
  const cadre = el('div', { class: 'pg-tel', 'data-pg-tel': true }, ecran);
  let numero = 0;
  const ajuster = () => {
    const f = ecran.querySelector('iframe');
    if (!f) return;
    const k = Math.min(1, (ecran.clientWidth || LARGEUR) / LARGEUR);
    f.style.width = LARGEUR + 'px'; f.style.height = Math.round((ecran.clientHeight || 560) / k) + 'px'; f.style.transform = `scale(${k})`;
  };
  new ResizeObserver(ajuster).observe(ecran);
  const message = x => { cadre.classList.add('pg-tel--vide'); remplir(ecran, el('p', { texte: x })); };
  async function montrer(page) {
    const n = ++numero;
    cadre.classList.remove('pg-tel--vide');
    if (!page.chemin || page.id === 'commun') return message(t('pg_tel_rien'));
    const f = el('iframe', { title: t('pg_tel_titre', { x: page.titre }), sandbox: 'allow-scripts', tabindex: '-1' });
    f.addEventListener('load', () => { if (f.srcdoc) f.classList.add('pg-tel-la'); });
    remplir(ecran, f); ajuster();
    try {
      const r = await fetch(page.chemin + '?apercu=1', { headers: { Authorization: `Bearer ${jeton()}` } });
      if (!r.ok) throw new Error(String(r.status));
      const html = await r.text();
      if (n === numero) f.srcdoc = html;
    } catch { if (n === numero) message(t('pg_tel_err')); }
  }
  return { element: cadre, montrer };
}
