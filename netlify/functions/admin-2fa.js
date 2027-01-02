// Double vérification : chaque compte l'active ou la coupe lui-même (AU8a) ; un propriétaire peut la réinitialiser
// pour un autre compte (téléphone perdu). GET → { actif } ; POST { action: preparer | activer | secours | desactiver | reinitialiser }.
const QRCode = require('qrcode');
const { requireAdmin, aLeDroit } = require('./lib/admin-auth');
const comptes = require('./lib/comptes');
const df = require('./lib/deux-facteurs');
const { limiteEchecs, REPONSE_429 } = require('./lib/limite');

const essais = limiteEchecs('admin-2fa', 10); /* codes faux : un jeton volé ne permet pas de deviner */

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async function(event) {
    const admin = requireAdmin(event);
    let valable = false;
    try { valable = !!admin && await comptes.jetonToujoursValable(admin); } catch (e) { return json(503, { error: 'Try again.' }); }
    if (!valable) return json(401, { error: 'Unauthorized' });
    const nom = admin.username;
    try {
        if (event.httpMethod === 'GET') { const r = await df.lire(nom); return json(200, { actif: !!r, secours: r ? r.secours.length : 0 }); }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }

        const codeFaux = () => { essais.echec(event); return json(400, { erreur: 'code' }); };
        if (['activer', 'desactiver', 'secours'].includes(b.action) && essais.bloque(event)) return REPONSE_429;
        /* déjà active : la remplacer demande d'abord un code (Couper), sinon une session laissée ouverte suffirait */
        if (['preparer', 'activer'].includes(b.action) && await df.lire(nom)) return json(409, { erreur: 'deja' });

        if (b.action === 'preparer') {
            const secret = df.nouveauSecret();
            const uri = df.uri(nom, secret);
            return json(200, { secret, uri, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }), attente: df.attente(nom, secret) });
        }
        if (b.action === 'activer') {
            const secret = df.lireAttente(nom, b.attente);
            if (!secret) return json(400, { erreur: 'expire' });
            const v = df.verifier(secret, b.code);
            if (!v.ok) return codeFaux();
            const secours = df.nouveauxSecours();
            await df.ecrire(nom, secret, v.pas, secours.map(df.empreinteSecours));
            return json(200, { actif: true, secours });
        }
        if (b.action === 'desactiver') {
            const r = await df.lire(nom);
            if (!r) return json(200, { actif: false });
            if (!(await df.controlerConnexion(nom, r, b.code))) return codeFaux();
            await df.effacer(nom);
            return json(200, { actif: false });
        }
        if (b.action === 'secours') {
            const r = await df.lire(nom);
            if (!r) return json(400, { erreur: 'inactif' });
            if (!(await df.controlerConnexion(nom, r, b.code))) return codeFaux();
            const frais = await df.lire(nom);
            const secours = df.nouveauxSecours();
            await df.ecrire(nom, frais.secret, frais.dernier, secours.map(df.empreinteSecours));
            return json(200, { actif: true, secours });
        }
        if (b.action === 'reinitialiser') {
            if (!(await aLeDroit(admin, 'comptes'))) return json(403, { error: 'Forbidden' });
            if (!comptes.FORMAT_NOM.test(String(b.nom || ''))) return json(400, { erreur: 'nom' });
            /* sa propre double vérification se coupe avec un code : une session volée ne suffit pas */
            if (comptes.memeNom(b.nom, nom)) return json(400, { erreur: 'soi_2fa' });
            await df.effacer(b.nom);
            return json(200, { ok: true });
        }
        return json(400, { error: 'Unknown action.' });
    } catch (e) {
        console.error('admin-2fa :', e.message);
        return json(503, { error: 'Try again.' });
    }
};
