/**
 * Adresse publique du site pour les liens de paiement, de billets et d'e-mails.
 * SITE_URL d'abord, puis URL (fournie par Netlify : l'adresse principale du site).
 * Sur un aperçu Netlify (deploy-preview, branch-deploy), l'adresse de l'aperçu (DEPLOY_PRIME_URL, donnée par Netlify)
 * passe avant : URL y vaut le site principal, qui peut encore être l'ancien site (liens d'e-mail en 404).
 * L'en-tête Host, choisi par le client, ne sert qu'en local quand aucune des deux n'existe.
 * Netlify ne donne pas toujours DEPLOY_PRIME_URL aux fonctions : l'Admin de l'aperçu note alors sa propre adresse
 * (noterApercu), pour que l'e-mail montré et l'essai prennent leurs images et leurs liens sur l'aperçu.
 */
let apercuVu = '';
/** Retient l'adresse de l'aperçu si la requête y arrive ; tout autre hôte est ignoré. */
function noterApercu(event, env = process.env) {
    const host = String((event && event.headers && event.headers.host) || '').toLowerCase(), m = host.match(/^deploy-preview-\d+--([a-z0-9-]+)\.netlify\.app$/);
    apercuVu = m && (!env.SITE_NAME || env.SITE_NAME === m[1]) ? `https://${host}` : '';
}

function getBaseUrl(event, env = process.env) {
    if (event) noterApercu(event, env);
    const apercu = env.CONTEXT && env.CONTEXT !== 'production' && /^https:\/\//.test(env.DEPLOY_PRIME_URL || '') ? env.DEPLOY_PRIME_URL : apercuVu;
    const fixe = apercu || env.SITE_URL || env.URL;
    if (fixe) return String(fixe).replace(/\/$/, '');
    const headers = (event && event.headers) || {};
    const host = headers.host;
    if (!host) return '';
    const proto = String(headers['x-forwarded-proto'] || 'https').split(',')[0].trim() === 'http' && /^localhost(:|$)|^127\./.test(host) ? 'http' : 'https';
    return `${proto}://${host}`;
}

module.exports = { getBaseUrl, noterApercu };
