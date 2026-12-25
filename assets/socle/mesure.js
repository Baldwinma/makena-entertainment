/* Mesure d'audience PostHog, sans cookies (identifiant calculé par le serveur de PostHog, jamais stocké chez le visiteur).
   Chargée après la page, quand le navigateur est libre : elle ne ralentit ni ne casse jamais rien.
   Le site compte aussi lui-même, sans cookies, les visites et les étapes d'achat (fonction passages, lue dans Admin › Ventes › Visiteurs).
   window.mkMesure(nom, props) : un événement du tunnel ; gardé en file tant que PostHog n'a pas démarré, relayé tout de suite à window.mkRelais. */
(() => {
 const s = document.currentScript, cle = s && s.dataset.cle, lib = s && s.dataset.lib;
 const file = [];
 /* compteur du site : sendBeacon part même si la page se ferme tout de suite ; ni aperçu, ni personne connectée à l'Admin sur cet appareil */
 const page = s && s.dataset.page;
 const ETAPES = /^(liens_\w+|add_to_cart|(group_|trip_)?checkout_start|(trip_)?purchase|signup_sent|trip_interest_sent|notif_(open|sent))$/;
 let equipe = false; try { equipe = !!localStorage.getItem('makena_admin_token'); } catch (e) { /* stockage bloqué : visiteur */ }
 const compter = o => { try { if (page && !equipe && window.top === window && navigator.sendBeacon) navigator.sendBeacon('/.netlify/functions/passages', JSON.stringify(Object.assign({ p: page }, o))); } catch (e) { /* idem */ } };
 try {
  const avant = document.referrer ? new URL(document.referrer).hostname : '';
  compter({ e: 'vue', r: avant, i: avant === location.hostname ? 1 : 0, u: (new URLSearchParams(location.search).get('utm_source') || '').slice(0, 60) });
 } catch (e) { /* idem */ }
 /* relais : le pixel Meta (meta.js) s'y inscrit et reçoit chaque étape du tunnel, avec ou sans PostHog */
 const relayer = (nom, props) => (window.mkRelais || []).forEach(f => { try { f(nom, props || {}); } catch (e) { /* un relais ne casse jamais la page */ } });
 let posthog = (nom, props) => { if (file.length < 50) file.push([nom, props || {}]); };
 window.mkMesure = (nom, props) => { if (typeof nom !== 'string') return; if (ETAPES.test(nom)) compter({ e: nom, s: String((props && (props.s || props.ticket)) || '').slice(0, 80) }); relayer(nom, props); posthog(nom, props); };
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
   posthog = (nom, props) => { try { ph.capture(nom, props || {}); } catch (e) { /* idem */ } };
   file.splice(0).forEach(([n, p]) => posthog(n, p));
  };
  document.head.appendChild(sc);
 };
 const plusTard = () => ('requestIdleCallback' in window ? requestIdleCallback(demarrer, { timeout: 3000 }) : setTimeout(demarrer, 1500));
 if (document.readyState === 'complete') plusTard(); else addEventListener('load', plusTard, { once: true });
})();
