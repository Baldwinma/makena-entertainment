/* Mesure d'audience PostHog, sans cookies (identifiant calculé par le serveur de PostHog, jamais stocké chez le visiteur).
   Chargée après la page, quand le navigateur est libre : elle ne ralentit ni ne casse jamais rien.
   window.mkMesure(nom, props) : un événement du tunnel ; gardé en file tant que PostHog n'a pas démarré. */
(() => {
 const s = document.currentScript, cle = s && s.dataset.cle, lib = s && s.dataset.lib;
 const file = [];
 window.mkMesure = (nom, props) => { if (typeof nom === 'string' && file.length < 50) file.push([nom, props || {}]); };
 if (!cle || !lib) return;
 const demarrer = () => {
  const sc = document.createElement('script');
  sc.src = lib; sc.async = true;
  sc.onload = () => {
   const ph = window.posthog;
   if (!ph || typeof ph.init !== 'function') return;
   try {
    ph.init(cle, {
     api_host: 'https://eu.i.posthog.com', ui_host: 'https://eu.posthog.com',
     cookieless_mode: 'always', person_profiles: 'identified_only',
     autocapture: false, capture_pageview: true, capture_pageleave: true,
     disable_session_recording: true, disable_surveys: true, advanced_disable_flags: true, disable_external_dependency_loading: true
    });
   } catch (e) { return; /* la mesure ne casse jamais la page */ }
   window.mkMesure = (nom, props) => { try { if (typeof nom === 'string') ph.capture(nom, props || {}); } catch (e) { /* idem */ } };
   file.splice(0).forEach(([n, p]) => window.mkMesure(n, p));
  };
  document.head.appendChild(sc);
 };
 const plusTard = () => ('requestIdleCallback' in window ? requestIdleCallback(demarrer, { timeout: 3000 }) : setTimeout(demarrer, 1500));
 if (document.readyState === 'complete') plusTard(); else addEventListener('load', plusTard, { once: true });
})();
