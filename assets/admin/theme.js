// Thème de l'admin choisi sur cet appareil, appliqué avant l'affichage (pas de flash sombre → clair).
try { if (localStorage.getItem('mk-admin-theme') === 'clair') document.documentElement.dataset.adTheme = 'clair'; } catch (e) { /* stockage bloqué : thème sombre */ }
// Taille de l'affichage choisie sur cet appareil (Réglages › Taille du texte) : tout l'admin suit la même échelle (textes, filtres, boutons, images),
// donc rien ne se décale. --ech rend leur vraie taille aux mesures prises sur l'écran (dvh, vw), que certains navigateurs réduisent aussi.
window.mkTaille = function (nom) {
  var h = document.documentElement, z = { moyenne: 0.93, petite: 0.86 }[nom] || 1;
  h.style.zoom = z === 1 ? '' : z; h.style.removeProperty('--ech');
  if (z === 1) delete h.dataset.adTaille; else {
    h.dataset.adTaille = nom;
    var a = document.createElement('i'), b = document.createElement('i');
    a.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:0'; b.style.cssText = 'position:fixed;left:0;right:0;top:0;height:0';
    h.append(a, b); var e = b.getBoundingClientRect().width / a.getBoundingClientRect().width; a.remove(); b.remove();
    if (e > 0 && isFinite(e)) h.style.setProperty('--ech', e.toFixed(4));
  }
  // iPhone : un champ de moins de 16 px ferait grossir la page au toucher. Le zoom à deux doigts y reste permis.
  var m = document.querySelector('meta[name=viewport]');
  if (m && window.CSS && CSS.supports('-webkit-touch-callout', 'none')) m.content = m.content.replace(/, maximum-scale=1/, '') + (z === 1 ? '' : ', maximum-scale=1');
};
try { var taille = localStorage.getItem('mk-admin-taille'); if (taille) window.mkTaille(taille); } catch (e) { /* stockage bloqué : taille d'origine */ }
// Écran demandé par l'adresse : son code et son style partent tout de suite, avec admin.js, au lieu d'attendre qu'il ait démarré.
try {
  if (localStorage.getItem('makena_admin_token')) {
    var ici = document.currentScript.src, ecran = (location.hash.match(/^#\/([a-z]+)/) || [])[1] || 'pages';
    var entree = { pages: 'pages-liste.js', page: 'pages-editeur.js', images: 'images-ecran.js', codes: 'codes-promo.js', voyages: 'ventes.js' }[ecran] || ecran + '.js';
    var modules = JSON.parse(document.getElementById('mka-modules').textContent)[entree] || [];
    var annoncer = function (rel, f) { var l = document.createElement('link'); l.rel = rel; if (rel === 'preload') l.as = 'style'; l.href = new URL(f, ici).href; document.head.append(l); };
    if (modules.length && !/^(ventes|securite)\.js$/.test(entree)) annoncer('preload', 'ecran-' + (ecran === 'page' ? 'pages' : ecran) + '.css');
    modules.forEach(function (f) { annoncer('modulepreload', f); });
  }
} catch (e) { /* pas d'avance : admin.js les demande à l'ouverture de l'écran */ }
