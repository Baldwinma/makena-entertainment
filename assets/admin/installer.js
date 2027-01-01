// Admin installable : appli à part du site sur le téléphone (manifeste et service worker limités à /admin/).
// Android et Chrome : bouton « Installer l'appli » qui ouvre l'invite du navigateur.
// iPhone : pas d'invite possible, le bouton déplie la marche à suivre (Partager, puis Sur l'écran d'accueil).
let invite = null;

const installee = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/* Safari iOS n'a ni invite ni moyen de la détecter : seul le navigateur dit qu'on est sur iPhone ou iPad. */
const surIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 'installee' | 'invite' (Android, Chrome) | 'ios' | 'aucun' */
export function etatInstallation() {
  if (installee()) return 'installee';
  if (invite) return 'invite';
  return surIOS() ? 'ios' : 'aucun';
}

function maj() {
  const cache = !['invite', 'ios'].includes(etatInstallation());
  document.querySelectorAll('[data-ad-installer]').forEach(b => { b.hidden = cache; });
}

/** Service worker de l'admin prêt à servir, ou null (navigateur qui n'en veut pas). Sert aux notifications push. */
export async function enregistrementSW() {
  try {
    const r = (await navigator.serviceWorker.getRegistration('/admin/')) || await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' });
    const w = r.active ? null : r.installing || r.waiting;
    if (w) await new Promise(ok => { const voir = () => { if (w.state === 'activated' || w.state === 'redundant') ok(); }; w.addEventListener('statechange', voir); voir(); });
    return r.active ? r : null;
  } catch { return null; }
}

/** À appeler une fois, avant le premier affichage. Renvoie false quand la page repart vers /admin/ (ne rien afficher). */
export function demarrerInstallation() {
  /* l'appli installée vit sous /admin/ : l'onglet ouvert sur /admin y repart, sinon le service worker
     ne couvre pas la page et le navigateur ne propose pas l'installation */
  /* garde : si l'hébergeur renvoie /admin/ vers /admin, on ne repart qu'une fois (jamais de boucle) */
  const DEJA = 'mk-admin-vers-slash';
  if (location.pathname === '/admin') {
    let deja = null;
    try { deja = sessionStorage.getItem(DEJA); sessionStorage.setItem(DEJA, '1'); } catch { deja = '1'; /* stockage bloqué : rester ici */ }
    if (!deja) { location.replace('/admin/' + location.search + location.hash); return false; }
  } else {
    try { sessionStorage.removeItem(DEJA); } catch { /* rien */ }
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; maj(); });
  window.addEventListener('appinstalled', () => { invite = null; maj(); });
  let sw = null;
  try { sw = navigator.serviceWorker || null; } catch { sw = null; /* cadre isolé (aperçu) : pas de service worker */ }
  if (sw) {
    sw.register('/admin/sw.js', { scope: '/admin/' })
      .catch(e => console.warn('Admin : installation hors ligne indisponible', e)); /* l'admin marche sans */
  }
  return true;
}

/** Bloc « Installer l'appli » (caché quand l'installation est impossible ou déjà faite). */
export function blocInstaller(el, t) {
  const aide = el('p', { class: 'mka-installer-aide', 'data-ad-installer-aide': true, hidden: true, texte: t('installer_ios') });
  const bt = el('button', { type: 'button', class: 'mka-bt mka-installer-bt', 'aria-expanded': surIOS() ? 'false' : null, texte: t('installer'), onclick: async () => {
    if (invite) {
      const e = invite; invite = null;
      await e.prompt();
      await e.userChoice;
      maj();
      return;
    }
    aide.hidden = !aide.hidden;
    bt.setAttribute('aria-expanded', String(!aide.hidden));
  } });
  const bloc = el('div', { class: 'mka-installer', 'data-ad-installer': true }, bt, aide);
  bloc.hidden = !['invite', 'ios'].includes(etatInstallation());
  return bloc;
}
