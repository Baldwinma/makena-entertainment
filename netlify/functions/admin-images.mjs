// Fonction de l'admin pour les images (/.netlify/functions/admin-images) : liste et envoi vers Supabase Storage « site ».
import { traiterImages } from './lib/site/images.mjs';

export default req => traiterImages(req);
