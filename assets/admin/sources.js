// Provenances des visites comptées par le site : leur nom à l'écran (Ventes, Links).
import { t, etendre } from './i18n.js';

etendre({
  vv_s_instagram: ['Instagram', 'Instagram'], vv_s_tiktok: ['TikTok', 'TikTok'], vv_s_whatsapp: ['WhatsApp', 'WhatsApp'], vv_s_facebook: ['Facebook', 'Facebook'], vv_s_google: ['Google', 'Google'],
  vv_s_email: ['E-mails Makena', 'Makena emails'], vv_s_direct: ['Direct', 'Direct'], vv_s_autre: ['Autre site', 'Other site'],
});

export const nomSource = s => t('vv_s_' + s);
