// Lecture complète d'une requête Supabase, par pages de 1000 (plafond de PostgREST) : aucun compte tronqué.
const PAGE = 1000;

/** fabrique : () => requête neuve (triée sur une colonne stable) ; rend toutes ses lignes, ou lève l'erreur de la base. */
async function toutesLignes(fabrique) {
    const lignes = [];
    for (let debut = 0; ; debut += PAGE) {
        const { data, error } = await fabrique().range(debut, debut + PAGE - 1);
        if (error) throw error;
        lignes.push(...(data || []));
        if (!data || data.length < PAGE) return lignes;
    }
}

module.exports = { toutesLignes, PAGE };
