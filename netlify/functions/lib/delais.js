/** Délais maximaux des services externes : un service lent ne bloque jamais une fonction jusqu'à sa limite. */
const DELAI_EMAIL_MS = 8000;
const DELAI_TAUX_MS = 4000;

/** Signal à passer à fetch : la requête est abandonnée après `ms` millisecondes. */
const delai = (ms = DELAI_EMAIL_MS) => AbortSignal.timeout(ms);

module.exports = { DELAI_EMAIL_MS, DELAI_TAUX_MS, delai };
