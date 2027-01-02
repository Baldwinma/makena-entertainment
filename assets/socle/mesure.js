/* Mesure d'audience PostHog, sans cookies (identifiant calculé par le serveur de PostHog, jamais stocké chez le visiteur).
   Chargée après la page, quand le navigateur est libre : elle ne ralentit ni ne casse jamais rien.
   Le site compte aussi lui-même, sans cookies, les visites et les étapes d'achat (fonction passages, lue dans Admin › Ventes › Visiteurs).
   window.mkMesure(nom, props) : un événement du tunnel ; gardé en file tant que PostHog n'a pas démarré, relayé tout de suite à window.mkRelais. */
(() => {
 /* Liens personnels (billet, part de groupe, commande, avis) : leur code ouvre le billet ou le groupe, il ne part jamais chez un tiers.
    La commande quitte l'adresse (gardée dans l'onglet pour recharger la page) ; sur les autres, ni Plausible, ni PostHog, ni Meta (meta.js). */
 const q = new URLSearchParams(location.search), cmd = q.get('session_id');
 if (cmd) try {
  if (location.pathname === '/checkout-success') sessionStorage.setItem('mk-commande', cmd);
  q.delete('session_id'); const reste = String(q); history.replaceState(history.state, '', location.pathname + (reste ? '?' + reste : '') + location.hash); /* retour d'un voyage réservé : le reste de l'adresse est gardé */
 } catch (e) { /* stockage bloqué : adresse gardée */ }
 window.mkPrive = /[?&](ticket|t|session_id|avis)=/.test(location.search);
 /* la page suivante ne reçoit pas l'adresse entière non plus */
 if (window.mkPrive) { const m = document.createElement('meta'); m.name = 'referrer'; m.content = 'origin'; document.head.appendChild(m); }
 const s = document.currentScript, cle = s && s.dataset.cle, lib = s && s.dataset.lib;
 /* Plausible, servi par le site */
 if (s && s.dataset.page && !window.mkPrive) { const pl = document.createElement('script'); pl.src = '/stats/js/script.js'; pl.async = true; pl.dataset.domain = 'makenaevents.com'; pl.dataset.api = '/stats/api/event'; document.head.appendChild(pl); }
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
 if (!cle || !lib || window.mkPrive) return; /* adresse avec un lien personnel (billet, groupe, avis) : rien ne part chez PostHog */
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
