#!/bin/bash
# Usage : outils/site/epure.sh <copie du dépôt>  -- garde seulement les fichiers et données du site (envoi vers migrate/main). DEV garde tout.
set -e
cd "$1"
rm -rf maquettes audit sombre docs .claude tests supabase
rm -f CLAUDE.md README.md SECURITY.md .env.example generate_pptx.py Makena_Punta_Cana_Playbook.pptx google-apps-script-updated.js DISCOUNT_FORM_SETUP.md SEO_GOOGLE_SETUP.md
node outils/site/genere.mjs
node outils/site/genere.mjs --verifier
rm -rf outils
