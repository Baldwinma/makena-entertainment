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

/** E-mail « We're live » : textes de Réglages › E-mails › Annonce ; mise en page fixe (modèle). */
function buildEmail(firstName, siteUrl, desinscription) {
    const a = mails.emails().annonce;
    const v = { name: firstName };
    const h = t => mails.html(t, v);
    const e = mails.echapper;
    const bouton = (texte, lien, style) => {
        const href = lienAnnonce(lien, siteUrl);
        return texte && href ? `<a href="${e(href)}" style="${style}">${h(texte)}</a><br>` : '';
    };
    const programme = (a.programme || []).map(p => `
      <tr style="border-bottom:1px solid #1e1e1e">
        <td style="padding:11px 0;vertical-align:top;width:60px">
          <span style="display:inline-block;background:rgba(134,239,172,0.1);border:1px solid rgba(134,239,172,0.2);border-radius:6px;padding:3px 8px;font-size:10px;font-weight:800;color:#86EFA9;letter-spacing:0.05em">${h(p.jour)}</span>
        </td>
        <td style="padding:11px 0 11px 8px">
          <div style="color:#fff;font-size:13px;font-weight:700">${h(p.titre)}</div>
          <div style="color:rgba(255,255,255,0.4);font-size:12px;margin-top:3px">${h(p.texte)}</div>
        </td>
      </tr>`).join('');
    const prix = (a.prix || []).map(p => `
      <tr style="border-bottom:1px solid #1e1e1e">
        <td style="padding:10px 0;color:rgba(255,255,255,0.55);font-size:13px">${h(p.nom)}${p.note ? ` <span style="color:#86EFA9;font-size:11px;font-weight:700">${h(p.note)}</span>` : ''}</td>
        <td style="padding:10px 0;color:#fff;font-size:15px;font-weight:800;text-align:right">${h(p.prix)}</td>
      </tr>`).join('');
    const inclus = String(a.inclus || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(item =>
        `<div style="font-size:12px;color:rgba(255,255,255,0.65);padding:4px 0"><span style="color:#86EFA9;font-weight:700">✓</span> ${h(item)}</div>`).join('');
    const bloc = (titre, contenu) => contenu ? `
  <div style="background:#141414;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:24px;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#86EFA9;margin-bottom:16px">${h(titre)}</div>
    ${contenu}
  </div>` : '';
    const plein = 'display:inline-block;background:#86EFA9;color:#060d07;font-size:15px;font-weight:800;padding:15px 28px;border-radius:50px;text-decoration:none;margin-bottom:12px;width:80%;box-sizing:border-box';
    const contour = 'display:inline-block;background:transparent;color:#86EFA9;font-size:13px;font-weight:700;padding:12px 28px;border-radius:50px;text-decoration:none;border:1px solid rgba(134,239,172,0.3);margin-bottom:12px;width:80%;box-sizing:border-box';
    const discret = 'display:inline-block;background:transparent;color:rgba(255,255,255,0.5);font-size:13px;font-weight:600;padding:12px 28px;border-radius:50px;text-decoration:none;border:1px solid rgba(255,255,255,0.1);width:80%;box-sizing:border-box';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <style>:root { color-scheme: light dark; } body { background-color: #0a0a0a !important; color: #ffffff !important; }</style>
</head>
<body bgcolor="#0a0a0a" style="margin:0;padding:0;background:#0a0a0a;background-color:#0a0a0a;font-family:'Helvetica Neue',Arial,sans-serif">
<div style="background-color:#0a0a0a">
<div style="max-width:580px;margin:0 auto;padding:32px 16px 48px">
  <div style="text-align:center;margin-bottom:32px">
    <span style="font-size:22px;font-weight:900;color:#86EFA9;letter-spacing:-0.5px">MAKENA</span>
    <span style="font-size:22px;font-weight:300;color:#fff;letter-spacing:-0.5px"> ENTERTAINMENT</span>
  </div>
  <div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.25);border-radius:16px;padding:36px 28px;text-align:center;margin-bottom:20px">
    ${a.etiquette ? `<div style="font-size:10px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#86EFA9;margin-bottom:14px">${h(a.etiquette)}</div>` : ''}
    <h1 style="color:#fff;font-size:28px;font-weight:900;margin:0 0 12px;line-height:1.2">${h(a.titre)}</h1>
    <p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.65;margin:0 0 26px">${h(a.intro)}</p>
    ${bouton(a.bouton, a.lien, 'display:inline-block;background:#86EFA9;color:#060d07;font-size:15px;font-weight:800;padding:14px 32px;border-radius:50px;text-decoration:none')}
  </div>
  ${bloc(a.programme_titre, programme ? `<table style="width:100%;border-collapse:collapse">${programme}</table>` : '')}
  ${bloc(a.prix_titre, prix ? `<table style="width:100%;border-collapse:collapse">${prix}</table>${a.prix_note ? `<p style="font-size:11px;color:rgba(255,255,255,0.3);margin:12px 0 0;line-height:1.6">${h(a.prix_note)}</p>` : ''}` : '')}
  ${bloc(a.inclus_titre, inclus)}
  <div style="text-align:center;margin-bottom:16px">
    ${bouton(a.bouton, a.lien, plein)}
    ${bouton(a.second_bouton, a.second_lien, contour)}
    ${bouton(a.whatsapp_bouton, a.whatsapp, discret)}
  </div>
  <div style="text-align:center;color:rgba(255,255,255,0.2);font-size:11px;line-height:1.8">
    <p style="margin:0">${h(mails.emails().pied)}</p>
    <p style="margin:4px 0 0">${h(a.pied)}</p>
    <p style="margin:12px 0 0"><a href="${e(desinscription)}" style="color:rgba(255,255,255,0.35);font-size:11px">Unsubscribe</a></p>
  </div>
</div>
</div>
</body>
</html>`;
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
                html: buildEmail(firstName, siteUrl, lien(contact.email, env)),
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
