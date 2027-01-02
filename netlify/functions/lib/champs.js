/**
 * Longueurs maximales des champs des formulaires publics.
 * Renvoie le nom du premier champ trop long, ou null si tout tient.
 */
function champTropLong(valeurs, limites) {
    for (const [nom, max] of Object.entries(limites)) {
        if (String(valeurs[nom] ?? '').length > max) return nom;
    }
    return null;
}

/** ilike : %, _ et \ tapés sont des lettres, pas des jokers. */
const motifExact = v => String(v).replace(/[\\%_]/g, c => '\\' + c);

module.exports = { champTropLong, motifExact };
