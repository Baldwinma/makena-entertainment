const { envoyerParLots, adresseValide, idEnvoi } = require('./lib/envoi-lots');
const { requireRole } = require('./lib/admin-auth');
/* chargé à l'usage : les tests injectent leur base et n'ont pas le client Supabase */
const getSupabase = () => require('./lib/supabase').getSupabase();

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

const mails = require('./lib/emails-site');
const gab = require('./lib/gabarit-mail');
const { ensembleDesinscrits, cle, lien, entetes } = require('./lib/desinscription');
const { toutesLignes } = require('./lib/lignes');
const { sejoursPublies } = require('./lib/noms-soirees');
const { TRIP_CONFIGS, chargerSejours, sejourTermine } = require('./lib/trips');

/** Lien de l'annonce : adresse du site (/page) complétée, ou lien https tel quel. */
function lienAnnonce(lien, siteUrl) {
    const l = String(lien || '').trim();
    if (/^https:\/\//i.test(l)) return l;
    if (l.startsWith('/')) return siteUrl + l;
    return '';
}

/** E-mail d'annonce : textes de Réglages › E-mails › Annonce ; mise en page commune (lib/gabarit-mail). */
function buildEmail(firstName, siteUrl, desinscription) {
    const a = mails.emails().annonce;
    const v = { name: firstName };
    const h = t => mails.html(t, v, 'color:inherit');
    const bouton = (texte, lien) => {
        const href = lienAnnonce(lien, siteUrl);
        return texte && href ? gab.rangee(gab.bouton(href, h(texte))) : '';
    };
    const second = (texte, lien) => {
        const href = lienAnnonce(lien, siteUrl);
        return texte && href ? gab.rangee(`<p style="margin:0;text-align:center"><a href="${mails.echapper(href)}" style="color:${gab.C.encre};font-size:16px;font-weight:700">${h(texte)}</a></p>`) : '';
    };
    const programme = (a.programme || []).map(p => `<p style="margin:14px 0 0;font-size:16px;line-height:1.4"><strong>${h(p.jour)} · ${h(p.titre)}</strong><br><span style="font-size:15px;color:${gab.C.clair}">${h(p.texte)}</span></p>`).join('');
    const prix = (a.prix || []).map(p => [h(p.nom) + (p.note ? `<br><strong style="color:${gab.C.orange}">${h(p.note)}</strong>` : ''), h(p.prix)]);
    const inclus = String(a.inclus || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(item => `<p style="margin:8px 0 0;font-size:16px;line-height:1.4">✓ ${h(item)}</p>`).join('');
    return gab.page({ titre: h(a.titre), etiquette: h(a.etiquette || ''), rangees: [
        gab.texte(h(a.intro)),
        bouton(a.bouton, a.lien),
        programme && gab.rangee(gab.carte(gab.surtitre(h(a.programme_titre)) + programme)),
        prix.length ? gab.tableau(h(a.prix_titre), prix) : '',
        prix.length && a.prix_note ? gab.petit(h(a.prix_note)) : '',
        inclus && gab.rangee(gab.carte(gab.surtitre(h(a.inclus_titre)) + inclus)),
        bouton(a.bouton, a.lien),
        second(a.second_bouton, a.second_lien),
        second(a.whatsapp_bouton, a.whatsapp),
    ], pied: `${h(mails.emails().pied)}<br>${h(a.pied)}<br><a href="${mails.echapper(desinscription)}" style="color:inherit">Unsubscribe</a>` });
}

/** Inscrits par le billet Get notified d'un séjour (« notif:<séjour> »), au format de trip_interests. Lève si la lecture échoue. */
async function inscritsBillet(supabase, lireSejours) {
    const PREFIXE = 'site:liste:notif:';
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key'));
    if (!lignes.length) return [];
    const sejours = await lireSejours();
    return lignes.flatMap(l => {
        const slug = String(l.key).slice(PREFIXE.length).split(':')[0];
        if (!sejours.has(slug)) return [];
        try { const v = JSON.parse(l.value); return v && v.email ? [{ id: l.key, first_name: v.prenom || null, last_name: null, email: v.email, phone: v.tel || null, country: null, guests: null, submitted_at: v.t }] : []; } catch { return []; }
    });
}
const recentsDabord = (a, b) => String(b.submitted_at || '').localeCompare(String(a.submitted_at || ''));

/** Requête → réponse. deps (tests) : env, charger(), requireRole, getSupabase, envoyer = envoyerParLots, lireDesinscrits = ensembleDesinscrits. */
async function traiter(event, {
    env = process.env, requireRole: exigerRole = requireRole, getSupabase: base = getSupabase,
    envoyer = envoyerParLots, lireDesinscrits = ensembleDesinscrits, lireSejours = sejoursPublies,
    charger = async () => { await mails.chargerEmails(); await chargerSejours(); }
} = {}) {
    const admin = await exigerRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    const supabase = base();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    // GET — return interest list
    if (event.httpMethod === 'GET') {
        const { data, error } = await supabase
            .from('trip_interests')
            .select('id, first_name, last_name, email, phone, country, guests, submitted_at')
            .order('submitted_at', { ascending: false });

        if (error) return json(500, { error: 'Unable to load interest list.' });
        let billets;
        try { billets = await inscritsBillet(supabase, lireSejours); } catch (e) { console.error('admin-trip-blast, inscrits :', e.message); return json(500, { error: 'Unable to load interest list.' }); }
        return json(200, { contacts: [...(data || []), ...billets].sort(recentsDabord) });
    }

    // POST — send blast
    if (event.httpMethod === 'POST') {
        if (!env.RESEND_API_KEY)    return json(500, { error: 'RESEND_API_KEY not set.' });
        if (!env.TICKET_FROM_EMAIL) return json(500, { error: 'TICKET_FROM_EMAIL not set.' });

        const siteUrl = (env.SITE_URL || 'https://makenaevents.com').replace(/\/$/, '');

        // If specific emails are provided in the body, only send to those
        let targetEmails = null;
        let essai = null, envoi = null;
        try {
            const body = event.body ? JSON.parse(event.body) : {};
            if (Array.isArray(body.emails) && body.emails.length > 0) {
                targetEmails = body.emails.map(e => e.toLowerCase().trim());
            }
            if (typeof body.test === 'string') essai = body.test.trim();
            envoi = idEnvoi(body.envoi);
        } catch (_) {
            /* requête illisible : jamais d'envoi à toute la liste par défaut */
            return json(400, { error: 'Invalid request body.' });
        }
        if (essai !== null && !adresseValide(essai)) return json(400, { error: 'Invalid test email address.' });
        /* e-mail marketing : jamais sans lien de désinscription */
        if (!lien('probe@makena.test', env)) return json(424, { error: 'unsubscribe_not_configured' });

        const { data: formulaire, error } = await supabase
            .from('trip_interests')
            .select('first_name, last_name, email, submitted_at')
            .order('submitted_at', { ascending: false });

        if (error) return json(500, { error: 'Unable to load contacts.' });
        let allContacts;
        try { allContacts = [...(formulaire || []), ...await inscritsBillet(supabase, lireSejours)].sort(recentsDabord); } catch (e) { console.error('admin-trip-blast, inscrits :', e.message); return json(500, { error: 'Unable to load contacts.' }); }
        if (allContacts.length === 0) return json(200, { sent: 0, message: 'No contacts found.' });

        let contacts;
        if (essai !== null) {
            /* essai : un seul e-mail à l'adresse donnée, rédigé comme pour le premier contact */
            contacts = [{ first_name: allContacts[0]?.first_name || null, last_name: null, email: essai }];
        } else if (targetEmails) {
            // Match from DB where possible, fall back to bare email for any not in the list
            const dbMap = {};
            allContacts.forEach(c => { dbMap[c.email.toLowerCase().trim()] = c; });
            contacts = targetEmails.map(e => dbMap[e.toLowerCase().trim()] || { first_name: null, last_name: null, email: e });
        } else {
            /* une personne inscrite plusieurs fois ne reçoit qu'un e-mail (le plus récent d'abord) */
            const vus = new Set();
            contacts = allContacts.filter(c => { const k = String(c.email || '').toLowerCase().trim(); if (!k || vus.has(k)) return false; vus.add(k); return true; });
        }

        await charger();
        /* Annonce jamais réécrite depuis Punta Cana 2026, séjour fini : on n'annonce pas à toute la liste un séjour terminé. */
        if (essai === null && mails.emails().annonce.sujet === mails.DEFAUTS_EMAILS.annonce.sujet && sejourTermine(TRIP_CONFIGS.PC2026)) {
            return json(409, { error: 'The announcement still describes Punta Cana 2026, which has ended. Update it in Settings › Emails › Announcement before sending.' });
        }
        /* jamais à un désinscrit : lecture impossible = aucun envoi */
        let desinscrits;
        try { desinscrits = await lireDesinscrits(); } catch (e) { console.error('admin-trip-blast, désinscrits :', e.message); return json(500, { error: 'unsubscribe_read' }); }
        const destinataires = contacts.filter(c => !desinscrits.has(cle(c.email)));
        const excluded = contacts.length - destinataires.length;
        if (!destinataires.length) return json(200, { sent: 0, failed: [], total: 0, excluded });

        const results = await envoyer(destinataires.map(contact => {
            const firstName = contact.first_name || 'Hey';
            return {
                from: env.TICKET_FROM_EMAIL,
                to: contact.email,
                subject: (essai !== null ? '[TEST] ' : '') + mails.texte(mails.emails().annonce.sujet, { name: firstName }),
                html: buildEmail(contact.first_name || 'there', siteUrl, lien(contact.email, env)),
                headers: entetes(contact.email, env)
            };
        }), { idempotence: essai === null && (envoi || true) });

        const sent = results.filter(r => r.ok).length;
        const failed = results.filter(r => !r.ok);
        return json(200, { sent, failed, total: destinataires.length, excluded, ...(essai !== null ? { test: true } : {}) });
    }

    return json(405, { error: 'Method not allowed' });
}

exports.traiter = traiter;
exports.handler = event => traiter(event);
