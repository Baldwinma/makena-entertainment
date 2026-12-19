// Fonction agent-ecriture (/.netlify/functions/agent-ecriture) : les agents IA de Makena Business publient des textes de pages
// et de fiches de soirée (jamais prix, paliers, dates, lieux ni statuts). Logique : lib/site/agent.mjs.
import { baseSupabase, purgeurNetlify } from './admin-site.mjs';
import { traiterAgent } from './lib/site/agent.mjs';

export default req => traiterAgent(req, { base: baseSupabase(), purger: purgeurNetlify() });
