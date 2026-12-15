// Échappement HTML des valeurs insérées dans les e-mails (une seule copie pour toutes les fonctions).
const TABLE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Valeur → texte sûr dans du HTML ; null/undefined → '' ; 0 reste « 0 ». */
const echapper = v => String(v ?? '').replace(/[&<>"']/g, c => TABLE[c]);

module.exports = { echapper };
