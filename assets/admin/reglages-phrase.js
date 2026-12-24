// Réglages écrits en phrases : chaque mot souligné se change sur place. Un nombre a − et + dès qu'on le touche ;
// la valeur roule vers le haut ou vers le bas, et une pastille « avant → maintenant » permet de revenir.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { mouvementReduit } from './ventes-graphes.js';

etendre({
  ph_moins: ['Diminuer : {n}', 'Decrease: {n}'], ph_plus: ['Augmenter : {n}', 'Increase: {n}'],
  ph_bornes: ['{n} : entre {a} et {b}.', '{n}: between {a} and {b}.'],
  ph_entier: ['{n} : nombre entier.', '{n}: whole number.'],
  ph_vide: ['{n} : écrivez un nombre.', '{n}: enter a number.'],
  ph_revenir: ['{n} : remettre {v}', '{n}: put back {v}'],
});

const immobile = () => mouvementReduit() || typeof requestAnimationFrame !== 'function';
const largeur = x => Math.max(2.1, String(x).length + 1.1) + 'ch';

/** Fait rouler la valeur d'un champ de l'ancienne à la nouvelle. */
export function rouler(input, valeur) {
  const avant = Number(input.value), fin = valeur == null ? '' : String(valeur), tour = (input.phTour = (input.phTour || 0) + 1);
  const poser = v => { input.value = v; input.style.width = largeur(v); };
  if (String(input.value) === fin) return;
  poser(fin);
  if (fin === '' || !Number.isFinite(avant)) return;
  const sens = Number(fin) > avant ? 1 : -1, mot = input.parentElement;
  mot.classList.remove('mv-monte', 'mv-descend'); void mot.offsetWidth; mot.classList.add(sens > 0 ? 'mv-monte' : 'mv-descend');
  if (immobile()) return;
  input.animate?.([{ transform: `translateY(${sens * 14}px)`, opacity: .15 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
  if (Math.abs(Number(fin) - avant) < 2) return;
  let debut = null;
  const pas = m => {
    if (input.phTour !== tour || document.activeElement === input) { if (input.phTour === tour) poser(fin); return; }
    debut ??= m; const p = Math.min(1, (m - debut) / 520);
    poser(p < 1 ? Math.round(avant + (Number(fin) - avant) * (1 - (1 - p) ** 3)) : fin);
    if (p < 1) requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}

/** Mot-nombre. `nom` : nom accessible. Rend { element, poser(v), erreur() }. */
export function motNombre({ chemin, nom, valeur, min, max, entier = true, videOk = false, surChange, erreurId }) {
  const err = v => (v === '' ? (videOk ? '' : t('ph_vide', { n: nom })) : entier && !Number.isInteger(Number(v)) ? t('ph_entier', { n: nom })
    : Number(v) < min || Number(v) > max ? t('ph_bornes', { n: nom, a: min, b: max }) : '');
  const juger = () => { const e = err(input.value); if (e) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); return e; };
  const dire = () => { juger(); surChange(input.value === '' ? null : Number(input.value)); };
  const input = el('input', { type: 'number', inputmode: entier ? 'numeric' : 'decimal', step: entier ? 1 : 'any', min, max, 'data-chemin': chemin, 'aria-label': nom, 'aria-describedby': erreurId,
    value: valeur ?? '', oninput: () => { input.phTour = (input.phTour || 0) + 1; input.style.width = largeur(input.value); dire(); } });
  input.style.width = largeur(valeur ?? '');
  const bouger = d => {
    const v = Math.min(max, Math.max(min, Math.round(Number(input.value || 0)) + d));
    if (String(v) === input.value) return;
    rouler(input, v); dire();
  };
  /* le doigt garde le clavier fermé ou ouvert comme il était ; au clavier, les flèches du champ font la même chose */
  const pas = (d, signe, cle) => el('button', { type: 'button', tabindex: '-1', 'aria-label': t(cle, { n: nom }), 'data-ph-pas': d, onpointerdown: e => e.preventDefault(), onclick: () => bouger(d), texte: signe });
  const element = el('span', { class: 'ph-mot' }, input, el('span', { class: 'ph-pas' }, pas(-1, '−', 'ph_moins'), pas(1, '+', 'ph_plus')));
  return { element, input, erreur: juger, poser(v) { rouler(input, v); juger(); } };
}

/** Mot-choix : liste native, soulignée comme un mot. options : [{ v, nom }]. */
export function motChoix({ chemin, nom, valeur, options, surChange, erreurId }) {
  const s = el('select', { 'data-chemin': chemin, 'aria-label': nom, 'aria-describedby': erreurId, onchange: () => { surChange(s.value); souligner(); } }, ...options.map(o => el('option', { value: o.v, selected: o.v === valeur, texte: o.nom })));
  const souligner = () => { if (!immobile()) s.animate?.([{ opacity: .2, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220 }); };
  return { element: el('span', { class: 'ph-mot' }, s), input: s, erreur: () => '', poser(v) { if (s.value !== v) { s.value = v; souligner(); } } };
}

/** Pastilles « avant → maintenant » sous une phrase. lire() → [{ cle, nom, avant, apres, revenir }]. */
export function changements(lire) {
  const zone = el('div', { class: 'ph-avant', role: 'group' });
  const maj = () => {
    const l = lire(), deja = new Map([...zone.children].map(x => [x.dataset.phAvant, x]));
    for (const [c, x] of deja) if (!l.some(a => a.cle === c)) x.remove();
    for (const a of l) {
      let b = deja.get(a.cle);
      if (!b) {
        b = el('button', { type: 'button', 'data-ph-avant': a.cle }, el('span'), el('s'), el('b'));
        zone.append(b);
        if (!immobile()) b.animate?.([{ opacity: 0, transform: 'translateY(-10px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      b.onclick = a.revenir;
      b.setAttribute('aria-label', t('ph_revenir', { n: a.nom, v: a.avant }));
      b.children[0].textContent = a.nom; b.children[1].textContent = a.avant; b.children[2].textContent = a.apres;
    }
  };
  return { element: zone, maj };
}
