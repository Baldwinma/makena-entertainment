// Navigation de l'admin : tiroir à gauche sur ordinateur (se replie en rail d'icônes), onglets en bas sur mobile
// (4 écrans + « Plus » qui ouvre une feuille avec le reste, la langue et la déconnexion).
const SVG = 'http://www.w3.org/2000/svg';
const TRACES = {
  pages: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  billets: 'M3 8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3zM14 6v12',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10',
  ventes: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  voyages: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
  ambassadeurs: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-3.9 3.1-7 7-7s7 3.1 7 7M17 3.5a4 4 0 0 1 0 7M22 21c0-3-1.8-5.5-4.5-6.5',
  codes: 'M3 12V4h8l10 10-8 8zM7.5 8h.01M9 15l6-6',
  avis: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  reglages: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 4v6M10 14v6',
  comptes: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-8 8-8s8 3.6 8 8',
  images: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5a1.5 1.5 0 1 0 0-.01',
  plus: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  replier: 'M4 4h16v16H4zM9 4v16M15 9l-3 3 3 3',
  sortir: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  cadenas: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 15v2',
  lune: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  soleil: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  fermer: 'M6 6l12 12M18 6 6 18',
  actualiser: 'M20 11a8 8 0 1 0-2.3 6M20 5v6h-6',
  cloche: 'M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 7H4c0-.5 2-2 2-7zM10 20.5h4',
  corbeille: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5', coche: 'M5 12.5l4.5 4.5L19 7.5', nonlu: 'M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10z',
  message: 'M3 6h18v13H3zM3 7l9 7 9-7', carte: 'M3 6h18v13H3zM3 10.5h18M7 15h4', alerte: 'M12 4l9 16H3zM12 10v4M12 17h.01', retour: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12H9',
};
/* Fond de l'icône (forme pleine, teintée) : visible sur l'onglet actif seulement. */
const FONDS = {
  pages: 'M7 3h7l5 5v13H7z',
  billets: 'M3 8a2 2 0 0 0 0 4a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3z',
  scan: 'M6.5 6.5h11v11h-11z',
  ventes: 'M2.5 10h3v10h-3zM8.5 4h3v16h-3zM14.5 13h3v7h-3z',
  voyages: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  ambassadeurs: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-3.9 3.1-7 7-7s7 3.1 7 7z',
  codes: 'M3 12V4h8l10 10-8 8z',
  avis: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  reglages: 'M13.5 4.5h5v5h-5zM7.5 14.5h5v5h-5z',
  comptes: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z',
  images: 'M4 5h16v14H4z',
  plus: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
};
export function icone(nom) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'mka-ico');
  if (FONDS[nom]) { const f = document.createElementNS(SVG, 'path'); f.setAttribute('class', 'mka-ico-fond'); f.setAttribute('d', FONDS[nom]); s.append(f); }
  /* pathLength = 1 : le tracé peut se redessiner (onglet qui devient actif) quelle que soit sa longueur */
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('class', 'mka-ico-trait'); p.setAttribute('pathLength', '1'); p.setAttribute('d', TRACES[nom] || ''); s.append(p);
  return s;
}
