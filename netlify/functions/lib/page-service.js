// Petite page seule, ouverte depuis un lien d'e-mail (solde d'un séjour, carte d'un paiement en plusieurs fois) :
// un titre, une phrase, un bouton. Ni cache ni moteurs de recherche, aucun script.
const { echapper } = require('./html');

const ENTETES = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'", 'X-Content-Type-Options': 'nosniff' };
const CSS = 'body{font:17px/1.5 system-ui,sans-serif;margin:0;padding:24px;background:#0C0A08;color:#F7F1E8}main{max-width:420px;margin:10vh auto 0}h1{font-size:1.6rem;line-height:1.15;margin:0 0 12px}'
    + 'p{margin:0 0 20px;color:#D5C8B8}b{color:#F7F1E8}button{font:inherit;font-weight:700;width:100%;min-height:56px;padding:14px 22px;border:0;border-radius:999px;background:#FF7A3D;color:#1A1410;cursor:pointer}a{color:#2FD0E3}';
/** (statut, titre, corps HTML déjà échappé) → réponse. */
const page = (statusCode, titre, corps) => ({ statusCode, headers: ENTETES, body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${echapper(titre)}</title><style>${CSS}</style></head><body><main><h1>${echapper(titre)}</h1>${corps}</main></body></html>` });

module.exports = page;
