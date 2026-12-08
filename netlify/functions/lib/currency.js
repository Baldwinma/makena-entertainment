// Supported currencies (add more here when ready)
const SUPPORTED = ['USD', 'EUR', 'GBP', 'CAD', 'CHF'];

// Hardcoded fallbacks used if the live rate API is unreachable
const FALLBACK = { USD: 1, EUR: 0.92, GBP: 0.79, CAD: 1.36, CHF: 0.89 };

// Module-level cache — survives across warm Lambda invocations (~1 hr TTL)
let _cache = { rates: null, ts: 0 };

async function fetchRates() {
    if (_cache.rates && Date.now() - _cache.ts < 3_600_000) return _cache.rates;
    try {
        const res = await fetch('https://open.er-api.com/v6/latest/USD');
        const data = await res.json();
        if (data?.result === 'success' && data.rates) {
            _cache = { rates: data.rates, ts: Date.now() };
            return data.rates;
        }
    } catch {}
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
