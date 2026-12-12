// Faits du haut de page (date, durée ou horaire, lieu) : une pastille avec icône chacun, à part de la description.
import { echappe as e } from '../echappe.mjs';

const svg = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONE = {
  date: svg('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  duree: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  lieu: svg('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>'),
};

/** [[clé d'icône, texte déjà échappé ou brut]] → liste ; les faits vides sont ignorés. */
export const faits = l => {
  const li = l.filter(([, t]) => t).map(([k, t]) => `<li>${ICONE[k] || ''}<span>${e(t)}</span></li>`);
  return li.length ? `<ul class="fs-faits">${li.join('')}</ul>` : '';
};
