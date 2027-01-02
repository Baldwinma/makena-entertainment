// Ventes (dashboard) : calculs purs des visuels.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodePrecedente, serieJour, ouvertures, remplissage, anneaux, choisirEdition, rythme, chaleur, codesPromo, paiementsRestants, statutDe, scanDe, filtrerCommandes } from '../assets/admin/ventes-dash-calc.js';

const evs = [
  { id: 'w', nom: 'Welcome', date: '2027-06-05', annee: '2027', destination: 'pt', type: 'soiree', prix: [{ nom: 'Early', montant: 3000, capacite: 10 }, { nom: 'Second', montant: 4000, capacite: 20 }, { nom: 'Final', montant: 5000, capacite: 20 }] },
  { id: 'p', nom: '3X', date: '2027-06-04', annee: '2027', destination: 'pt', type: 'pass', prix: [{ nom: 'Early', montant: 9000, capacite: null }] },
  { id: 'w26', nom: 'Welcome 26', date: '2026-06-05', annee: '2026', destination: 'pt', type: 'soiree', prix: [] },
  { id: 'dc', nom: 'DC Night', date: '2027-07-01', annee: '2027', destination: 'dc', type: 'soiree', prix: [] },
];
const dests = [{ id: 'pt', nom: 'Portimão' }, { id: 'dc', nom: 'D.C.' }];
const cmd = (id, evenement, date, quantite, montant, x = {}) => ({ id, evenement, date, quantite, reelle: quantite, montant, devise: 'eur', releases: [], scannes: 0, annules: 0, rembourse: 0, type: evs.find(e => e.id === evenement)?.type || 'soiree', ...x });

test('période précédente : même durée juste avant ; vide sans dates', () => {
  assert.deepEqual(periodePrecedente('2026-12-01', '2026-12-10'), { du: '2026-11-21', au: '2026-11-30' });
  assert.equal(periodePrecedente('', ''), null);
});

test('série par jour : valeurs sommées, regroupées pour tenir en 60 points au plus', () => {
  const l = [{ date: '2026-12-01T10:00:00Z', v: 2 }, { date: '2026-12-01T12:00:00Z', v: 3 }, { date: '2026-12-03', v: 1 }];
  assert.deepEqual(serieJour(l, '2026-12-01', '2026-12-03', x => x.v), [5, 0, 1]);
  assert.equal(serieJour(l, '2026-01-01', '2026-12-31', x => x.v).length <= 60, true);
  assert.equal(serieJour(l, '2026-01-01', '2026-12-31', x => x.v).reduce((a, b) => a + b, 0), 6);
});

test('ouvertures des releases : première vente de chaque release, dans l\'ordre', () => {
  const l = [cmd('a', 'w', '2027-01-05', 1, 1, { releases: [{ nom: 'Second', n: 1 }] }), cmd('b', 'w', '2027-01-01', 1, 1, { releases: [{ nom: 'Early', n: 1 }] }), cmd('c', 'w', '2027-01-09', 1, 1, { releases: [{ nom: 'Early', n: 1 }] })];
  assert.deepEqual(ouvertures(l), [{ jour: '2027-01-01', nom: 'Early' }, { jour: '2027-01-05', nom: 'Second' }]);
});

test('remplissage : vendus par release, état, rempli, rythme de la release en cours', () => {
  const l = [
    cmd('a', 'w', '2027-01-01', 10, 30000, { releases: [{ nom: 'Early', n: 10 }] }),
    cmd('b', 'w', '2027-03-08', 4, 16000, { releases: [{ nom: 'Second', n: 4 }] }),
    cmd('c', 'w', '2027-03-10', 3, 12000, { releases: [{ nom: 'Second', n: 3 }] }),
  ];
  const [w] = remplissage(evs.filter(e => e.id === 'w'), l, { auj: '2027-03-10' });
  assert.equal(w.vendus, 17);
  assert.equal(w.capacite, 50);
  assert.equal(w.rempli, 0.34);
  assert.equal(w.encaisse, 58000);
  assert.deepEqual(w.releases.map(r => [r.nom, r.vendus, r.capacite, r.etat]), [['Early', 10, 10, 'epuisee'], ['Second', 7, 20, 'en_vente'], ['Final', 0, 20, 'a_venir']]);
  assert.equal(w.enCours.nom, 'Second');
  assert.equal(w.enCours.parJour, 1, '7 billets sur les 7 derniers jours');
  assert.equal(w.enCours.joursRestants, 13);
});

test('remplissage : events sans vente et passés exclus ; à venir gardés ; capacité inconnue = null', () => {
  const l = [cmd('a', 'p', '2027-01-01', 2, 18000, { releases: [{ nom: 'Early', n: 2 }] })];
  const r = remplissage(evs, l, { auj: '2027-03-10' });
  assert.deepEqual(r.map(x => x.id), ['p', 'w', 'dc'], 'date croissante ; w26 passé sans vente exclu');
  assert.equal(r[0].capacite, null);
  assert.equal(r[0].rempli, null);
});

test('anneaux : destination > type > billet, valeurs décroissantes, voyages à part', () => {
  const l = [cmd('a', 'w', '2027-01-01', 1, 300), cmd('b', 'p', '2027-01-01', 1, 900), cmd('c', 'dc', '2027-01-01', 1, 100), { id: 'v', type: 'voyage', soiree: 'Afriskii', montant: 500, date: '2027-01-01', devise: 'eur' }];
  const a = anneaux(l, evs, dests);
  assert.equal(a.valeur, 1800);
  assert.deepEqual(a.enfants.map(d => [d.nom, d.valeur]), [['Portimão', 1200], ['Group trips', 500], ['D.C.', 100]]);
  assert.deepEqual(a.enfants[0].enfants.map(t => [t.id, t.valeur]), [['pass', 900], ['soiree', 300]]);
  assert.deepEqual(a.enfants[0].enfants[0].enfants.map(b => [b.id, b.nom, b.valeur]), [['p', '3X', 900]]);
});

test('édition comparée : destination filtrée, sinon celle qui vend le plus dans l\'année la plus récente', () => {
  const l = [cmd('a', 'dc', '2027-01-01', 1, 1), cmd('b', 'w', '2027-01-01', 5, 1)];
  assert.deepEqual(choisirEdition(evs, l, {}), { destination: 'pt', annee: '2027' });
  assert.deepEqual(choisirEdition(evs, l, { destination: 'dc' }), { destination: 'dc', annee: '2027' });
  assert.equal(choisirEdition(evs, [], {}), null);
});

test('rythme : cumul par J-x, édition précédente au même J, écart et prévision', () => {
  const l = [
    cmd('a', 'w', '2027-06-01', 2, 1), cmd('b', 'w', '2027-06-03', 2, 1),
    cmd('c', 'w26', '2026-06-01', 1, 1), cmd('d', 'w26', '2026-06-06', 3, 1),
  ];
  const r = rythme(evs, l, { destination: 'pt', annee: '2027', auj: '2027-06-03' });
  assert.equal(r.reference, '2027-06-04', 'premier jour de l\'édition (pass compris)');
  assert.equal(r.jAujourdhui, 1);
  assert.deepEqual(r.actuelle.points, [{ j: 3, cumul: 2 }, { j: 2, cumul: 2 }, { j: 1, cumul: 4 }]);
  assert.equal(r.precedente.annee, '2026');
  assert.deepEqual(r.precedente.points.at(-1), { j: 0, cumul: 4 }, 'vente après le 1er jour comptée à J0');
  assert.equal(r.precedenteAuJour, 1);
  assert.equal(r.ecart, 300);
  assert.equal(r.capacite, null, 'un billet sans capacité : total inconnu');
  assert.equal(r.prevision, 4 + Math.round(4 / 14 * 1));
});

test('rythme : sans édition précédente, precedente null et écart null', () => {
  const r = rythme(evs, [cmd('c', 'dc', '2027-06-20', 2, 1)], { destination: 'dc', annee: '2027', auj: '2027-06-25' });
  assert.equal(r.precedente, null);
  assert.equal(r.ecart, null);
});

test('chaleur : jours lundi d\'abord × 24 heures, dans le fuseau demandé', () => {
  const l = [{ date: '2026-12-14T21:30:00Z' }, { date: '2026-12-14T21:59:00Z' }, { date: '2026-12-20T00:10:00Z' }];
  const c = chaleur(l, { fuseau: 'UTC' });
  assert.equal(c.grille.length, 7);
  assert.equal(c.grille[0].length, 24);
  assert.equal(c.grille[0][21], 2, 'lundi 21 h');
  assert.equal(c.grille[6][0], 1, 'dimanche 0 h');
  assert.equal(c.max, 2);
  assert.equal(chaleur(l, { fuseau: 'Europe/Lisbon' }).grille[0][21], 2);
});

test('codes promo : classement par encaissé, part pass/soirées, état et plafond des codes de l\'admin', () => {
  const codes = [{ code: 'ANA', ambassadeur: 'Ana', source: 'ambassadeur' }, { code: 'NOEL', source: 'admin', type: 'pourcentage', valeur: 10, max: 2, fin: '2027-12-31', actif: true }, { code: 'OLD', source: 'admin', type: 'montant', valeur: 5, max: null, fin: '2026-01-01', actif: true }];
  const l = [cmd('a', 'w', '2027-01-01', 1, 3000, { code: 'ANA', remise: 300 }), cmd('b', 'p', '2027-01-01', 2, 9000, { code: 'NOEL', remise: 900 }), cmd('c', 'w', '2027-01-02', 1, 2000, { code: 'NOEL', remise: 200 })];
  const r = codesPromo(l, codes, { auj: '2027-03-01' });
  assert.deepEqual(r.lignes.map(x => [x.code, x.commandes, x.encaisse, x.etat]), [['NOEL', 2, 11000, 'epuise'], ['ANA', 1, 3000, null], ['OLD', 0, 0, 'expire']]);
  assert.deepEqual(r.lignes[0].parType, { pass: 9000, soiree: 2000 });
  assert.deepEqual(r.parType, { pass: 9000, soiree: 5000 });
  assert.equal(r.total, 14000);
});

test('statut et scan d\'une commande', () => {
  assert.equal(statutDe(cmd('a', 'w', '', 2, 1)), 'paye');
  assert.equal(statutDe(cmd('a', 'w', '', 2, 1, { annules: 1 })), 'partiel');
  assert.equal(statutDe(cmd('a', 'w', '', 2, 1, { annules: 2 })), 'rembourse');
  assert.equal(statutDe({ type: 'voyage', reste: 100 }), 'acompte');
  const fois = (etat, payes, x = {}) => cmd('a', 'w', '', 2, 1, { fois: { etat, payes, fois: 3 }, ...x });
  assert.deepEqual(['cours', 'refuse', 'solde', 'echoue'].map(e => statutDe(fois(e, 1))), ['fois', 'refus', 'paye', 'echec']);
  assert.deepEqual([statutDe(fois('cours', 1, { annules: 1 })), statutDe(fois('cours', 1, { annules: 2 }))], ['fois', 'rembourse'], 'encore dû : jamais « payée »');
  assert.deepEqual([fois('cours', 1), fois('refuse', 2), fois('solde', 3), fois('annule', 1), cmd('a', 'w', '', 1, 1)].map(paiementsRestants), [2, 1, 0, 0, 0]);
  assert.deepEqual(scanDe(cmd('a', 'w', '', 2, 1, { releases: [{ nom: 'E', n: 3 }], scannes: 1 })), { faits: 1, total: 3, etat: 'partiel' });
  assert.equal(scanDe(cmd('a', 'w', '', 1, 1, { scannes: 1 })).etat, 'tous');
  assert.equal(scanDe(cmd('a', 'w', '', 1, 1)).etat, 'aucun');
});

test('filtrer et trier les commandes : release, code, statut, scan, tri', () => {
  const l = [
    cmd('a', 'w', '2027-01-01', 1, 3000, { nom: 'Zoé', releases: [{ nom: 'Early', n: 1 }], code: 'ANA', scannes: 1 }),
    cmd('b', 'w', '2027-01-03', 2, 8000, { nom: 'Ali', releases: [{ nom: 'Second', n: 2 }], annules: 2 }),
    cmd('c', 'p', '2027-01-02', 1, 9000, { nom: 'Bea', releases: [{ nom: 'Early', n: 1 }] }),
  ];
  assert.deepEqual(filtrerCommandes(l, { release: 'Early' }).map(c => c.id), ['c', 'a'], 'récentes d\'abord par défaut');
  assert.deepEqual(filtrerCommandes(l, { code: 'ANA' }).map(c => c.id), ['a']);
  assert.deepEqual(filtrerCommandes(l, { code: 'sans' }).map(c => c.id), ['b', 'c']);
  assert.deepEqual(filtrerCommandes(l, { statut: 'rembourse' }).map(c => c.id), ['b']);
  assert.deepEqual(filtrerCommandes(l, { scan: 'tous' }).map(c => c.id), ['a']);
  assert.deepEqual(filtrerCommandes(l, { tri: 'montant', sens: 'desc' }).map(c => c.id), ['c', 'b', 'a']);
  assert.deepEqual(filtrerCommandes(l, { tri: 'nom', sens: 'asc' }).map(c => c.id), ['b', 'c', 'a']);
});

test('scanDe : un voyage n’a pas de billet à scanner, le filtre scan l’écarte', async () => {
  const { scanDe, filtrerCommandes } = await import('../assets/admin/ventes-dash-calc.js');
  const v = { id: 'v', type: 'voyage', quantite: 3 };
  assert.equal(scanDe(v).etat, null);
  const l = [v, { id: 'c', type: 'soiree', quantite: 1, releases: [{ nom: 'A', n: 1 }], scannes: 0 }];
  assert.deepEqual(filtrerCommandes(l, { scan: 'aucun' }).map(c => c.id), ['c']);
});

test('remplissage : un billet remboursé libère sa place (comme à la vente)', () => {
  const ev = [{ id: 'w', nom: 'W', date: '2027-06-05', type: 'soiree', destination: 'p', prix: [{ nom: 'Early', montant: 2000, capacite: 4 }, { nom: 'Final', montant: 3000, capacite: 6 }] }];
  const c = (id, plus) => ({ id, date: '2027-03-09T10:00:00Z', evenement: 'w', quantite: 2, reelle: 2, montant: 4000, releases: [{ nom: 'Early', n: 2 }], ...plus });
  const [w] = remplissage(ev, [c('a'), c('b', { annules: 2, releases: [{ nom: 'Early', n: 2, rendus: 2 }] }), c('d', { annules: 1, releases: [] })], { auj: '2027-03-10' });
  assert.deepEqual([w.vendus, w.releases[0].vendus, w.releases[0].etat], [3, 2, 'en_vente']);
});
