// Fuseau du lieu d'une soirée et décalage horaire à une date donnée.

const LIEUX = [
    [/portug|portim|algarve|lisbo|carvoeiro|albufeira|\bfaro\b|\bporto\b/i, 'Europe/Lisbon'],
    [/paris|france|marseille|\blyon\b|\bnice\b|cannes/i, 'Europe/Paris'],
    [/london|londres|united kingdom|england|manchester|birmingham/i, 'Europe/London'],
    [/spain|espa[nñ]a|ibiza|barcelona|madrid|marbella/i, 'Europe/Madrid'],
    [/belgi|brussels|bruxelles/i, 'Europe/Brussels'],
    [/netherlands|amsterdam|rotterdam/i, 'Europe/Amsterdam'],
    [/germany|berlin|hamburg|frankfurt/i, 'Europe/Berlin'],
    [/ghana|accra/i, 'Africa/Accra']
];

/** Fuseau du lieu de la soirée ; lieu inconnu ou vide : côte Est des États-Unis. */
function fuseauDuLieu(lieu) {
    const l = LIEUX.find(([mots]) => mots.test(lieu || ''));
    return l ? l[1] : 'America/New_York';
}

// Returns UTC offset in minutes for the given time zone at the given date
function getEasternOffsetMinutes(date, fuseau = 'America/New_York') {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: fuseau,
        timeZoneName: 'shortOffset'
    }).formatToParts(date);
    const tzPart = parts.find(p => p.type === 'timeZoneName');
    if (!tzPart) return -300;
    /* « GMT » seul : heure universelle (Lisbonne en hiver) */
    if (tzPart.value === 'GMT') return 0;
    const match = tzPart.value.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!match) return -300;
    const sign = match[1] === '+' ? 1 : -1;
    const h = parseInt(match[2], 10);
    const mins = parseInt(match[3] || '0', 10);
    return sign * (h * 60 + mins);
}

module.exports = { fuseauDuLieu, getEasternOffsetMinutes };
