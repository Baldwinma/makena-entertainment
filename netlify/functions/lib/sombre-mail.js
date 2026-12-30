// Mode noir des e-mails : quand le téléphone est en mode sombre, l'e-mail passe en foncé avec les couleurs de la marque
// (Apple Mail, iPhone, Samsung…). Les couleurs claires restent en ligne ; ici, seulement celles du mode sombre, posées par classe.
// Une messagerie qui ne lit pas ces règles (Gmail) garde l'e-mail clair ou l'assombrit à sa façon.
const REGLE = '@media (prefers-color-scheme:dark)';
const NUIT = { fond: '#0C0A08', papier: '#1A1410', encre: '#F7F1E8', doux: '#D5C8B8', trait: '#3A3029', carte: '#2A211A' };

/** À mettre dans le <head>. c : couleurs sombres (NUIT, ou celles d'un thème) ; null si l'e-mail est déjà foncé. */
function teteSombre(c) {
    const meta = '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">';
    if (!c) return meta;
    const halo = c.halo ? `background-image:radial-gradient(circle at 12% 4%,${c.halo},transparent 46%),radial-gradient(circle at 92% 62%,${c.halo},transparent 42%)!important` : '';
    return `${meta}<style>:root{color-scheme:light dark}${REGLE}{`
        + `.m-fond{background-color:${c.fond}!important;${halo}}.m-papier{background-color:${c.papier}!important}`
        + `.m-encre{color:${c.encre}!important}.m-doux{color:${c.doux}!important}`
        + `.m-trait{border-color:${c.trait}!important}.m-bord{border-color:${c.encre}!important}`
        + (c.carte ? `.m-carte{background-color:${c.carte}!important}.m-paye{color:#4FD39A!important}` : '')
        + (c.bande ? `.m-bande{background-color:${c.bande[0]}!important;background-image:linear-gradient(120deg,${c.bande[0]},${c.bande[1]})!important}.m-surbande{color:${c.surBande}!important}` : '')
        + (c.accent ? `.m-bouton{background-color:${c.accent}!important;color:${c.surAccent}!important}` : '')
        + '}</style>';
}

module.exports = { NUIT, REGLE, teteSombre };
