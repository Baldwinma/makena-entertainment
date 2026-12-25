// Fenêtre de paiement (« La liasse ») : couleurs du formulaire Stripe selon le thème du site, et réglages de l'admin.
// Stripe ne laisse régler que le fond, le bouton, l'arrondi et une police de sa liste, depuis la version d'API ci-dessous.
// S'il refuse ces couleurs, la même session est créée sans elles : l'habillage n'empêche jamais de payer.
const CLE = 'site:fenetre-paiement';
const VERSION_API = '2025-09-30.clover';
/* ni DM Sans ni Unbounded chez Stripe : Be Vietnam Pro est la plus proche de DM Sans dans sa liste */
const POLICE = 'be_vietnam_pro';
/* mêmes valeurs que --bp-f et --h-act (achat.css, socle.css) : le formulaire se fond dans le billet */
const COULEURS = { clair: { fond: '#FBF7EF', bouton: '#FF8A1F' }, sombre: { fond: '#151515', bouton: '#2FC6C0' } };
const FORMES = { light: 'clair', dark: 'sombre' };
const DEFAUTS = Object.freeze({ couleurs: true, affiches: true, liasse: true });

const normaliser = v => Object.fromEntries(Object.entries(DEFAUTS).map(([k, d]) => [k, typeof v?.[k] === 'boolean' ? v[k] : d]));

/** Réglage enregistré (texte JSON) → réglage complet ; illisible : valeurs par défaut. */
function depuisTexte(texte) {
    try { return normaliser(texte ? JSON.parse(texte) : null); } catch { return { ...DEFAUTS }; }
}

/** Réglage lu avec le client Supabase. Ne rejette jamais : une panne donne les valeurs par défaut. */
async function lire(supabase) {
    try {
        const { data, error } = await supabase.from('app_settings').select('value').eq('key', CLE).maybeSingle();
        if (error) throw error;
        return depuisTexte(data?.value);
    } catch (e) {
        console.error('fenetre-paiement : réglage non lu, valeurs par défaut', e && e.message);
        return { ...DEFAUTS };
    }
}

/** Crée la session de paiement. Rend { session, formulaire } ; formulaire : 'clair', 'sombre', ou null si Stripe garde ses couleurs. */
async function creerSession(stripe, params, { theme, reglage } = {}) {
    const demande = typeof theme === 'string' && Object.hasOwn(FORMES, theme) ? FORMES[theme] : null;
    const formulaire = demande && normaliser(reglage).couleurs === false ? 'clair' : demande;
    if (formulaire) {
        const { fond, bouton } = COULEURS[formulaire];
        try {
            const session = await stripe.checkout.sessions.create(
                { ...params, branding_settings: { background_color: fond, button_color: bouton, border_style: 'rounded', font_family: POLICE } },
                { apiVersion: VERSION_API });
            return { session, formulaire };
        } catch (e) {
            /* requête refusée : aucune session n'existe, on peut recommencer. Panne ou délai dépassé : à l'appelant de décider. */
            if (e?.type !== 'StripeInvalidRequestError') throw e;
            console.error('fenetre-paiement : couleurs refusées par Stripe, session créée sans elles', e.message);
        }
    }
    return { session: await stripe.checkout.sessions.create(params), formulaire: null };
}

module.exports = { CLE, DEFAUTS, COULEURS, VERSION_API, normaliser, depuisTexte, lire, creerSession };
