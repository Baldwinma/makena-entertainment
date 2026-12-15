// Billets et prix : aperçu de l'échéancier d'un billet seul (« Ce que voit l'acheteur »). Même calcul que le serveur
// (netlify/functions/lib/paiement-fois.js, planCommande), vérifié par tests/paiement-fois.test.mjs. Testable sous node.

const JOUR_MS = 86400000;
const versDate = s => new Date(String(s).slice(0, 10) + 'T00:00:00Z');
const texteDate = d => d.toISOString().slice(0, 10);

export function ajouterPeriode(date, rythme, n) {
  const d = versDate(date);
  if (rythme === 'deux_semaines') return texteDate(new Date(d.getTime() + n * 14 * JOUR_MS));
  const cible = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const dernier = new Date(Date.UTC(cible.getUTCFullYear(), cible.getUTCMonth() + 1, 0)).getUTCDate();
  cible.setUTCDate(Math.min(d.getUTCDate(), dernier));
  return texteDate(cible);
}

/** { fois, acompte, echeances: [{ date, montant }] } pour un billet à prix (centimes) ; null si pas proposé. */
export function apercuFois({ regle: r, prix, date, aujourdhui }) {
  if (!r || r.actif === false || !(prix > 0) || !date) return null;
  if (prix < (Number(r.min) || 0) * 100) return null;
  const acompte = r.acompte_type === 'pourcentage' ? Math.round(prix * Number(r.acompte) / 100) : Math.round(Number(r.acompte) * 100);
  if (!(acompte > 0) || acompte >= prix) return null;
  const limite = texteDate(new Date(versDate(date).getTime() - (Number(r.jours_avant) || 0) * JOUR_MS));
  const jour = String(aujourdhui).slice(0, 10);
  let fois = Math.min(5, Math.max(2, Math.round(Number(r.fois) || 3)));
  while (fois >= 2 && ajouterPeriode(jour, r.rythme, fois - 1) > limite) fois--;
  if (fois < 2) return null;
  const reste = prix - acompte;
  const n = fois - 1;
  const part = Math.floor(reste / n);
  return { fois, acompte, echeances: Array.from({ length: n }, (_, i) => ({ date: ajouterPeriode(jour, r.rythme, i + 1), montant: i === n - 1 ? reste - part * (n - 1) : part })) };
}
