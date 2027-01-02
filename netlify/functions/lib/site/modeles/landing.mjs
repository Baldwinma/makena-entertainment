// Landing d'une soirée (maquette LE1), servie quand l'interrupteur « Page ouverte (landing) » est allumé dans l'admin.
// Billet en haut, releases avec quantité et Checkout direct, Who is Makena (chiffres de l'accueil), The vibe (photos de
// la destination), Know before you go, Make it a week (autres soirées en vente), Coming with friends, bande du bas.
// Chaque bloc a son interrupteur ; une donnée liée absente retire seulement son bloc. Jamais de quantités restantes.
import { echappe as e, lienSur, imageSure, videoMuette } from '../echappe.mjs';
import { tt, th } from '../textes.mjs';
import { horaire, heure, jour, JOURS, MOIS } from '../format.mjs';
import fins from '../../fin-releases.js';
import { tailles } from '../tailles.mjs';
import { phraseFomo } from './fomo.mjs';

const montant = (a, c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: (c || 'eur').toUpperCase(), maximumFractionDigits: a % 100 ? 2 : 0 }).format(a / 100);
const court = n => String(n || '').replace(/ Release$/, '');
const dateCourte = iso => { const t = jour(iso); return `${JOURS[t.js]} ${MOIS[t.m - 1]} ${t.j}`; };
const SV = p => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  id: SV('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2"/><path d="M14 10h4M14 14h3"/>'),
  heure: SV('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  lieu: SV('<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  tenue: SV('<path d="M8 3l-4 4 3 3v11h10V10l3-3-4-4-2 2h-4z"/>'),
  mail: SV('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
  musique: SV('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  partage: SV('<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
  groupe: SV('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 6 1.8 6 5"/>'),
  cadenas: SV('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  bas: SV('<path d="M12 5v14M6 13l6 6 6-6"/>'),
};
const on = (d, k) => d[k] !== false;
/** bloc de section : titre sur une ligne, sous-titre facultatif */
const bloc = (id, titre, sous, corps, cls = '') => `<section class="ld-s${cls}" id="${id}"><h2 class="ld-h2">${titre}</h2>${sous ? `<p class="ld-sub">${sous}</p>` : ''}${corps}</section>`;

/** Stepper : − / sortie / + (la même forme dans la release et dans la bande du bas). */
const stepper = nom => `<span class="ev-stp"><button class="ev-mi" type="button" aria-label="${e(tt('evenement.moins', { name: nom }))}" disabled>−</button><output aria-live="polite">0</output><button class="ev-pl" type="button" aria-label="${e(tt('evenement.plus', { name: nom }))}">+</button></span>`;

/** « Secure payment · Apple Pay · Google Pay · Tickets by email » : cadenas devant le 1er morceau, enveloppe devant le dernier, sur 2 lignes au besoin (LE1). */
function confiance() {
  const m = th('evenement.ld_confiance').split(/\s+·\s+/);
  if (m.length < 3) return `<span>${IC.cadenas}${m.join(' · ')}</span>`;
  return `<span>${IC.cadenas}${m[0]}</span><span>${m.slice(1, -1).join(' · ')}</span><span>${IC.mail}${m[m.length - 1]}</span>`;
}

/** Largeur affichée de la grande photo : la même pour l'image et son préchargement. */
export const TAILLES_HAUT = '(min-width: 1100px) 1000px, 100vw';
function haut(d, b, vente, attr) {
  const cur = b ? b.currency || 'eur' : 'eur';
  const annee = String(d.date || '').slice(0, 4);
  const f = [[tt('evenement.ld_date'), dateCourte(d.date)], [tt('evenement.ld_portes'), d.debut ? heure(d.debut) : ''], [tt('evenement.ld_ville'), d.ville], [tt('evenement.ld_entree'), d.age_affiche ? `${d.age_min}+` : '']]
    .filter(([, v]) => v).map(([k, v]) => `<div><small>${e(k)}</small>${e(v)}</div>`).join('');
  const src = imageSure(d.photo) || '/images/accueil/boat.webp', fomo = phraseFomo(d), finie = d.statut === 'passe';
  const prix = finie ? `<p class="ld-fini">${th('evenement.r_termine')}</p>`
    : b ? `<p class="ld-from"><small>${th('evenement.ld_des')}</small><b class="ev-tp">${e(montant(b.amount, cur))}</b><span class="ld-fee">${th('evenement.ld_frais')}</span></p>` : '';
  return `<section class="ld-hero" id="top"><div class="ld-tk">
 <div class="ld-ph"><img src="${e(src)}"${tailles(src, TAILLES_HAUT)} alt="${e(d.photo_alt)}" width="900" height="300" fetchpriority="high" decoding="async"></div>
 <div class="ld-in"><div class="ld-a"><p class="ld-k">${e(tt('evenement.ld_kicker', { city: d.ville, year: annee }))}</p><h1>${e(d.nom)}</h1><p class="ld-hk">${e(d.accroche)}</p></div>
 <div class="ld-cut" aria-hidden="true"></div>
 <div class="ld-f">${f}</div>
 <div class="ld-c">${fomo ? `<p class="ld-fomo"><i aria-hidden="true"></i><span>${e(fomo)}</span></p>` : ''}${prix}
  <a class="mk-btn ld-cta" href="${vente ? '#tickets' : e(d._notif || lienSur(d.inscription) || '/sign-up')}"${attr && !vente ? ` ${attr}` : ''} data-mk-ev="${vente ? 'event_tickets' : 'event_notify'}" data-s="${e(d.slug)}">${vente ? `${th('evenement.billets')}${IC.bas}` : th('partage.inscrire')}</a>
  ${finie ? '' : `<p class="ld-trust">${confiance()}</p>`}</div>
 </div></div></section>`;
}

/** Releases verticales ; la release ouverte porte la quantité et le Checkout (vente) ; en annonce, prix seuls. */
function releases(d, b, vente) {
  if (!b) return '';
  const cur = b.currency || 'eur', nom = d.billet_nom || tt('evenement.entree');
  const tiers = Array.isArray(b.tiers) && b.tiers.length ? b.tiers : [{ id: 'base', name: nom, amount: b.amount }];
  const i0 = Math.max(0, tiers.findIndex(t => t.amount === b.amount));
  const achat = vente ? `<div class="ld-buy">${stepper(nom)}<button class="mk-btn ld-go ev-co" type="button" data-mk-ev="event_checkout" data-s="${e(d.slug)}" disabled>${th('evenement.payer')}</button></div>` : '';
  const li = tiers.map((t, k) => {
    const etat = k === i0 ? 'now' : k < i0 ? 'done' : '';
    const etiq = k === i0 ? (vente ? 'evenement.ld_ouvert' : 'evenement.r_ouv') : k < i0 ? 'evenement.r_fini' : k === tiers.length - 1 ? 'evenement.r_der' : 'evenement.r_suite';
    return `<li data-t="${e(t.id)}"${etat ? ` class="${etat}"` : ''}><div class="ld-l"><small><span>${String(k + 1).padStart(2, '0')}</span> · <span class="ld-et">${th(etiq)}</span></small><b>${e(court(t.name))}</b></div><b class="ld-p">${e(montant(t.amount, cur))}</b>${k === i0 ? achat : ''}</li>`;
  }).join('');
  const attrs = vente ? ` data-ticket-id="${e(d.billet_id)}" data-quand="${e(d.date ? dateCourte(d.date) : '')}" data-nom="${e(b.name)}" data-prix="${e(b.amount)}" data-devise="${e(cur)}" data-max="10"` : '';
  return bloc('tickets', th('evenement.ld_releases'), vente ? th('evenement.ld_choisir') : th('festival.pas_encore'),
    `<div class="ev-tt ld-tt"${attrs}><ol class="ev-rl ld-rl" aria-label="${e(tt('evenement.releases'))}">${li}</ol>${vente ? `<p class="ld-note"><span class="ld-fee">${th('evenement.ld_frais')}</span> · ${th('evenement.ld_billets_texte')}</p>` : ''}</div>`, ' ld-rel');
}

/** « 20 » + « K+ » → « 20,000+ » ; sinon nombre + suffixe. */
const grand = r => (/^K/i.test(r.suffixe || '') ? `${(Number(r.nombre) * 1000).toLocaleString('en-US')}${String(r.suffixe).slice(1)}` : `${r.nombre}${r.suffixe || ''}`);
const chiffre = r => (r && r.nombre != null && r.nombre !== '' ? `${r.nombre}${r.suffixe || ''}` : '');

function qui(d) {
  const r = d._records;
  if (!on(d, 'ld_qui') || !r || !r.invites || r.invites.nombre == null) return '';
  const depuis = ((r.destinations || {}).lieux || [])[0]?.texte;
  const tuiles = [[chiffre(r.evenements), tt('evenement.ld_evenements')], [chiffre(r.destinations), tt('evenement.ld_villes')], [chiffre(r.voyages), tt('evenement.ld_voyages')],
    [String(d.date || '').slice(0, 4), tt('evenement.ld_encore', { city: d.ville })]].filter(([v]) => v);
  return `<section class="ld-s" id="qui"><div class="ld-qui"><p class="ld-k">${th('evenement.ld_qui')}</p>
 <p class="ld-big">${th('evenement.ld_qui_titre', { n: grand(r.invites) })}</p>
 ${depuis ? `<p class="ld-lead">${th('evenement.ld_qui_texte', { from: depuis, city: d.ville })}</p>` : ''}
 <div class="ld-st">${tuiles.map(([v, l]) => `<div><b>${e(v)}</b><span>${e(l)}</span></div>`).join('')}</div></div></section>`;
}

/** La description de la soirée, en entier : le même texte que dans The Programme (qui en montre le début). */
function soiree(d) {
  const par = String(d.texte || '').trim().split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
  if (!par.length) return '';
  return bloc('soiree', d.titre_section ? e(d.titre_section) : th('evenement.ld_soiree'), '', `<div class="ld-desc">${par.map(x => `<p>${e(x)}</p>`).join('')}</div>`);
}

function vibe(d) {
  const ph = (d.galerie || []).map(g => ({ src: imageSure(g.photo), alt: g.alt || '', video: g.video || '' })).filter(g => g.src);
  if (!on(d, 'ld_vibe') || ph.length < 2) return '';
  const m = Math.ceil(ph.length / 2), cols = [ph.slice(0, m), ph.slice(m)];
  /* une photo (affiche) et, si la galerie en a une, sa vidéo courte et muette par-dessus, lue seulement à l'écran (socle.js) */
  const item = (g, cache) => `<figure class="ld-vm"${cache ? ' aria-hidden="true"' : ''}><img src="${e(g.src)}"${tailles(g.src, '(min-width: 900px) 400px, 50vw')} alt="${cache ? '' : e(g.alt)}" width="300" height="400" loading="lazy" decoding="async">${videoMuette(g.video, g.src, cache ? '' : g.alt)}</figure>`;
  /* chaque colonne est doublée (et complétée jusqu'à 6 médias) : le défilement boucle sans fin, même avec peu de photos,
     y compris en bandes horizontales sur PC ; les copies sont cachées aux lecteurs d'écran */
  const plein = (c, cache) => { let r = c.map(g => item(g, cache)).join(''), n = c.length; while (n < 6) { r += c.map(g => item(g, 1)).join(''); n += c.length; } return r; };
  return bloc('vibe', th('evenement.ld_vibe'), th('evenement.ld_vibe_texte'),
    `<div class="ld-vd">${cols.map((c, k) => `<div class="ld-col${k ? ' up' : ''}"><div>${plein(c)}${plein(c, 1)}</div></div>`).join('')}</div>`);
}

function infos(d) {
  if (!on(d, 'ld_infos')) return '';
  const lieu = [d.lieu, d.ville].filter(Boolean).join(', ');
  const ou = d.adresse ? `<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(d.adresse)}" rel="noopener" target="_blank">${e(lieu || d.adresse)} ↗</a>` : e(lieu);
  const l = [['id', th('evenement.ld_entree'), d.age_affiche ? th('evenement.age_texte', { age: d.age_min }) : ''], ['heure', th('evenement.ld_portes'), e(horaire(d))], ['lieu', th('evenement.ld_ou'), ou],
    d.affiche && d.affiche.length ? ['musique', th('evenement.programme'), e(d.affiche.map(a => a.nom).join(' · '))] : null,
    d.tenue ? ['tenue', th('partage.tenue'), e(d.tenue)] : null, ['mail', th('evenement.ld_billets'), th('evenement.ld_billets_texte')]].filter(x => x && x[2]);
  // maquette C : deux colonnes ; le line-up (long) et un élément resté seul prennent toute la largeur
  const cl = []; let g = true;
  l.forEach(([i], k) => {
    if (i === 'musique') { if (!g) cl[k - 1] = 'w'; cl.push('w'); g = true; return; }
    cl.push(g ? 'g' : 'd'); g = !g;
  });
  if (!g) cl[cl.length - 1] = 'w';
  return bloc('infos', th('evenement.ld_infos'), '', `<ul class="ld-kl">${l.map(([i, k, v], n) => `<li class="ld-k${cl[n]}"><span class="ld-ic">${IC[i]}</span><span><small>${k}</small><b>${v}</b></span></li>`).join('')}</ul>`);
}

function semaine(d) {
  if (!on(d, 'ld_semaine') || d._dest_statut !== 'en_vente') return '';
  const auj = new Date().toISOString().slice(0, 10);
  const autres = (d._programme || []).filter(x => x && x.billet_id && x.billet_id !== d.billet_id && (x.date || '') >= auj && !x.billets)
    .map(x => ({ x, b: fins.billetCourant(x.billet_id) })).filter(o => o.b).slice(0, 14);
  if (!autres.length) return '';
  const fin = d.festival && lienSur(d.festival.lien) ? `<p class="ld-wkf"><a href="${e(lienSur(d.festival.lien).split('#')[0])}#programme">${th('evenement.ld_programme')} →</a></p>` : '';
  return bloc('semaine', th('evenement.ld_semaine'), th('evenement.ld_semaine_texte'), `<ul class="ld-wk">${autres.map(({ x, b }) => {
    const src = imageSure(x.photo) || '/images/accueil/boat.webp', prix = montant(b.amount, b.currency);
    return `<li data-ticket-id="${e(x.billet_id)}" data-quand="${e(dateCourte(x.date))}" data-nom="${e(b.name)}" data-prix="${e(b.amount)}" data-devise="${e(b.currency || 'eur')}"><img src="${e(src)}"${tailles(src, '(min-width: 900px) 300px, 80vw')} alt="" width="600" height="200" loading="lazy" decoding="async"><div class="ld-w"><div><h3>${e(x.nom)}</h3><p>${e(dateCourte(x.date))}${x.debut ? ' · ' + e(heure(x.debut)) : ''}</p></div><button class="ld-add" type="button" data-ajoute="${e(tt('evenement.ld_ajoute'))}">${th('evenement.ld_ajout', { price: prix })}</button></div></li>`;
  }).join('')}</ul>${fin}`);
}

function amis(d, vente) {
  if (!on(d, 'ld_amis')) return '';
  const ens = vente ? `<a class="ld-sec" href="/groupe?nouveau=${e(encodeURIComponent(d.billet_id))}&amp;n=2" data-mk-ev="event_group" data-s="${e(d.slug)}">${IC.groupe}${th('evenement.ld_ensemble')}</a>` : '';
  return `<section class="ld-s" id="amis"><div class="ld-crew"><span class="ld-ic">${IC.groupe}</span><span class="ld-t"><b>${th('evenement.ld_amis')}</b><span>${th('evenement.ld_amis_texte')}</span></span></div>
 <div class="ld-amis${ens ? '' : ' un'}"><button class="ld-sec ld-share" type="button" data-copie="${e(tt('evenement.ld_copie'))}">${IC.partage}${th('evenement.ld_envoyer')}</button>${ens}</div></section>`;
}

/** Corps de la landing et sa bande du bas. b = billet du catalogue (ou null), vente = achat sur la page. */
export function landing(d, { vente, attr = '' }) {
  const b = d.billet_id ? fins.billetCourant(d.billet_id) || null : null;
  /* soirée finie : ni releases, ni semaine, ni invitation d'amis ; le souvenir et « Get notified » restent */
  const aVenir = d.statut === 'passe' ? [qui(d), infos(d)] : [releases(d, b, vente), qui(d), infos(d), semaine(d), amis(d, vente)];
  const corps = `<article class="ld">${[haut(d, b, vente, attr), soiree(d), vibe(d), ...aVenir].filter(Boolean).join('\n')}</article>`;
  const cur = b ? b.currency || 'eur' : 'eur', nom = d.billet_nom || tt('evenement.entree');
  const barre = vente
    ? `<div class="mk-sb ld-sb"><ul class="ld-sbl" hidden></ul>${on(d, 'ld_offre') ? `<div class="ld-of" hidden><p></p><button class="ld-ofb" type="button" data-mk-ev="event_switch" data-s="${e(d.slug)}"></button></div>` : ''}<span class="mk-sb-l"><span class="mk-mono ld-sbn"><span class="ld-sbr">${e(court((b.tiers || []).find(t => t.amount === b.amount)?.name || nom))} · <span class="ev-tp">${e(montant(b.amount, cur))}</span></span><span class="ld-sbc"></span></span><b class="ld-sbt"><span class="ld-sbv">${th('evenement.ld_des')} ${e(montant(b.amount, cur))}</span> <span class="ld-fee">${th('evenement.ld_frais')}</span></b></span>${stepper(nom)}<button class="mk-btn ld-go" type="button" disabled>${th('evenement.payer')}</button></div>`
    : `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(dateCourte(d.date))}</span><b>${e(d.nom)}</b></span><a class="mk-btn mk-btn--org" href="${e(d._notif || lienSur(d.inscription) || '/sign-up')}"${attr ? ` ${attr}` : ''} data-mk-ev="event_notify" data-s="${e(d.slug)}">${th('partage.inscrire')}</a></div>`;
  return { corps, barre };
}
