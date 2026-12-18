/**
 * Adresse publique du site pour les liens de paiement, de billets et d'e-mails.
 * SITE_URL d'abord, puis URL (fournie par Netlify : l'adresse principale du site).
 * Sur un aperçu Netlify (deploy-preview, branch-deploy), l'adresse de l'aperçu (DEPLOY_PRIME_URL, donnée par Netlify)
 * passe avant : URL y vaut le site principal, qui peut encore être l'ancien site (liens d'e-mail en 404).
 * L'en-tête Host, choisi par le client, ne sert qu'en local quand aucune des deux n'existe.
 */
function getBaseUrl(event, env = process.env) {
    const apercu = env.CONTEXT && env.CONTEXT !== 'production' && /^https:\/\//.test(env.DEPLOY_PRIME_URL || '') ? env.DEPLOY_PRIME_URL : '';
    const fixe = apercu || env.SITE_URL || env.URL;
    if (fixe) return String(fixe).replace(/\/$/, '');
    const headers = (event && event.headers) || {};
    const host = headers.host;
    if (!host) return '';
    const proto = String(headers['x-forwarded-proto'] || 'https').split(',')[0].trim() === 'http' && /^localhost(:|$)|^127\./.test(host) ? 'http' : 'https';
    return `${proto}://${host}`;
}

module.exports = { getBaseUrl };
