/**
 * Adresse publique du site pour les liens de paiement, de billets et d'e-mails.
 * SITE_URL d'abord, puis URL (fournie par Netlify : l'adresse principale du site).
 * L'en-tête Host, choisi par le client, ne sert qu'en local quand aucune des deux n'existe.
 */
function getBaseUrl(event, env = process.env) {
    const fixe = env.SITE_URL || env.URL;
    if (fixe) return String(fixe).replace(/\/$/, '');
    const headers = (event && event.headers) || {};
    const host = headers.host;
    if (!host) return '';
    const proto = String(headers['x-forwarded-proto'] || 'https').split(',')[0].trim() === 'http' && /^localhost(:|$)|^127\./.test(host) ? 'http' : 'https';
    return `${proto}://${host}`;
}

module.exports = { getBaseUrl };
