// Chargé dans l'aperçu en direct (iframe isolée) : reprend la position de lecture du rendu précédent
// et la renvoie à l'admin quand on fait défiler.
(function () {
  var m = document.querySelector('meta[name="mk-defile"]');
  var y = m ? Number(m.getAttribute('content')) || 0 : 0;
  function aller() { if (y > 0) window.scrollTo(0, y); }
  if (document.readyState === 'complete') aller(); else window.addEventListener('load', aller);
  aller();
  var t = null;
  window.addEventListener('scroll', function () {
    clearTimeout(t);
    t = setTimeout(function () { parent.postMessage({ mkDefile: window.scrollY }, '*'); }, 120);
  }, { passive: true });
})();
