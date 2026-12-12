const { delai, DELAI_TAUX_MS } = require('./delais');
// Supported currencies (add more here when ready)
const SUPPORTED = ['USD', 'EUR', 'GBP', 'CAD', 'CHF'];

// Hardcoded fallbacks used if the live rate API is unreachable
const FALLBACK = { USD: 1, EUR: 0.92, GBP: 0.79, CAD: 1.36, CHF: 0.89 };

// Module-level cache — survives across warm Lambda invocations (~1 hr TTL)
let _cache = { rates: null, ts: 0 };

/** Un taux en ligne n'est gardé que s'il reste entre la moitié et le double du taux de secours : sinon un prix serait faux. */
function tauxSurs(rates) {
    const surs = {};
    for (const devise of SUPPORTED) {
        const t = Number(rates[devise]), repli = FALLBACK[devise];
        const bon = Number.isFinite(t) && t >= repli / 2 && t <= repli * 2;
        if (!bon) console.error('currency: live rate ignored for', devise, rates[devise]);
        surs[devise] = bon ? t : repli;
    }
    return surs;
}

async function fetchRates() {
    if (_cache.rates && Date.now() - _cache.ts < 3_600_000) return _cache.rates;
    try {
        const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: delai(DELAI_TAUX_MS) });
        const data = await res.json();
        if (data?.result === 'success' && data.rates) {
            const rates = tauxSurs(data.rates);
            _cache = { rates, ts: Date.now() };
            return rates;
        }
    } catch (e) {
        console.error('currency: live rates unavailable, fallback rates used:', e && e.message);
    }
    return FALLBACK;
}

function sanitize(raw) {
    const c = (raw || 'USD').toUpperCase().trim();
    return SUPPORTED.includes(c) ? c : 'USD';
}

// Convert USD cents to target-currency cents
function convertCents(usdCents, currency, rates) {
    if (currency === 'USD') return usdCents;
    const rate = (rates || FALLBACK)[currency];
    return rate ? Math.round(usdCents * rate) : usdCents;
}

// Stripe processing-fee gross-up per currency
// Stripe's flat fee varies slightly: USD $0.30, EUR €0.25, GBP £0.20, others $0.30
const FLAT = { USD: 30, EUR: 25, GBP: 20, CAD: 30, CHF: 30 };

function processingFee(principalCents, currency) {
    const flat = FLAT[currency] || 30;
    return Math.ceil((principalCents + flat) / (1 - 0.029)) - principalCents;
}

module.exports = { SUPPORTED, FALLBACK, fetchRates, sanitize, convertCents, processingFee };
