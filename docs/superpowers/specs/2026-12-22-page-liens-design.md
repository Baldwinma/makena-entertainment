# Page Liens (/links) — spec

Date : 22 déc. 2026 · Maquette retenue : `maquettes/liens/liste-carte.html`, variante C (aperçu `maquettes/liens/apercu-choix-c.png`).

## But

Une page « lien en bio » (type Linktree) sur makenaevents.com, à mettre dans Instagram et TikTok.
Elle montre en un coup d'œil où Makena va, les soirées phares, et les liens utiles.
Elle se remplit seule depuis les pages publiées du site, et **tout s'y modifie dans l'Admin**.

Critères de réussite :
- une destination publiée apparaît seule sur /links, une destination passée ou masquée disparaît seule ;
- chaque texte, photo, lien, groupe et réglage visible sur /links se change dans l'Admin, sans code ;
- chaque clic est mesuré dans PostHog ;
- aucune table Supabase existante n'est touchée (seulement des lignes `app_settings`).

## Ce que voit le visiteur (variante C)

De haut en bas :

1. **Haut (hero)** : diaporama de photos qui se fondent l'une dans l'autre derrière le logo (anneau orange), le nom « Makena Entertainment » et la bio. Pas de compte à rebours.
2. **Destinations** : une ligne par destination ou voyage (vignette photo, nom, dates, nombre de soirées mises en avant, bouton +).
   - Toucher la ligne la retourne en 3D (le + devient ↺). Le dos montre les soirées mises en avant ★ (date, nom, horaire, lien Tickets) et un gros bouton crème « More {destination} » vers la page de la destination.
   - Une seule carte ouverte à la fois. Toucher dans le vide, ailleurs que sur une carte, la referme. Toucher une soirée ou un lien du dos ne la referme pas.
   - Sans soirée ★ : le dos montre une ligne de texte (ex. « Line-up coming soon · join the list ») et le bouton.
   - Une annonce sans page (Berlin) mène à son lien (ex. /sign-up, bouton « Get notified »).
3. **Liens externes** (titre « Elsewhere ») : Eventbrite, communauté WhatsApp, Shotgun… une ligne par lien, logo + nom + flèche.
4. **Réseaux** (bas de page) : icônes Instagram, TikTok, WhatsApp, Eventbrite.

Animation : flip par Web Animations (0→90° en 220 ms, bascule, −90→0° en 380 ms, courbe `--e`). Avec `prefers-reduced-motion` : pas de rotation, simple fondu. Survol seulement sous `(hover:hover) and (pointer:fine)`. Cibles ≥ 44 px. Texte visible en anglais.

## Tout est modifiable dans l'Admin

Nouvel écran **Admin › Pages › Links** (page du modèle `liens`, éditée comme les autres pages : brouillon, publier, historique, aperçu en direct).

| Zone | Ce qui se modifie |
|---|---|
| Haut | logo, nom, bio, photos du diaporama (médiathèque, ordre, ajout, retrait), durée par photo, interrupteur du diaporama |
| Titres | « Destinations », « Elsewhere », texte du dos sans soirée, texte des boutons « More … », « Tickets », « Get notified » |
| Destinations (auto) | par ligne : interrupteur Visible/Masqué, ★ par soirée, Modifier (nom affiché, dates affichées, photo(s) de la vignette, lien du bouton, texte du bouton), Valider ; ordre par glisser |
| Annonces sans page | ajouter / modifier / supprimer (nom, dates, photos, lien, texte du bouton) |
| Liens externes | ajouter / modifier / supprimer / masquer / valider / ordre (nom, adresse, icône, sous-titre) |
| Réseaux | ajouter / modifier / supprimer / masquer / valider / ordre |
| Page | SEO : titre et description Google, image de partage, sous-titre SEO de chaque destination, Visible dans Google (défaut : oui) |

**Une ligne = tout sur une ligne** : nom + adresse, pastille Auto, pastille Validé / À valider, interrupteur Visible/Masqué, ★ (soirées), ✎ Modifier (édition sur place), 🗑 Supprimer (rouge, confirmation sur la ligne « Supprimer X ? [Supprimer] [Annuler] »), ✓ Valider.
Les lignes automatiques n'ont pas de Supprimer : on les masque.
Un lien « À valider » n'apparaît pas sur le site tant qu'il n'est pas validé.

**Une seule maison** : les dates, noms et soirées viennent des pages destination / voyage / soirée. Ce qui est saisi dans Links ne remplace que l'affichage sur /links (champ vide = valeur de la page). Les liens des réseaux sont repris de `commun.json` par défaut.

## Règles automatiques

- Source : pages publiées des modèles `festival` et `voyage` (`pagesLiees`), plus les soirées publiées (`programmeAuto`) pour le dos des cartes.
- Une destination dont le dernier jour est passé est masquée seule (pastille « Passé »). Une page non publiée (ex. Afriskii) n'apparaît pas.
- Nouvelle destination publiée : ajoutée seule, **Visible**, pastille « À valider » pour l'Admin (elle s'affiche déjà sur le site ; la pastille signale juste qu'elle est nouvelle).
- Soirées ★ : par défaut aucune ; on coche dans l'Admin. Une soirée passée disparaît du dos.
- Ordre par défaut : date de début croissante ; un ordre fait à la main dans l'Admin l'emporte.
- Photos par défaut : image de la page destination, puis photos de la médiathèque liées.

## Données

- Index : nouvelle entrée `{ id: 'liens', modele: 'liens', chemin: '/links', statut: 'publie' }`.
- Contenu : ligne `app_settings` `site:page:en:liens` (brouillon `site:brouillon:en:liens`), défaut dans `donnees/pages/liens.json`.
- Forme du contenu (champs du schéma) : `haut { logo, nom, bio, photos[], duree, diaporama }`, `textes { … }`, `destinations[] { ref, visible, valide, ordre, nom, dates, photos[], lien, bouton, avant[] (ids de soirées ★) }`, `annonces[]`, `externes[] { nom, url, icone, sous_titre, visible, valide }`, `reseaux[]`.
- Pas de nouvelle table.

## SEO (Afro Nation et destinations)

But : que /links aide les pages qui doivent ressortir sur « Afro Nation after party Portimão » et les autres destinations, sans jamais faire croire à un lien officiel.

- Page indexée et dans le sitemap (priorité 0.5).
- Titre et description par défaut, modifiables : « Makena Links · Afro Nation Week Portimão after parties, Paris, D.C. » et « Afrobeats & Caribbean parties: Afro Nation week after parties in Portimão, Fête de la Musique in Paris, AfroPlusFest in D.C., group trips. »
- Un seul `<h1>` : le nom. Chaque destination a un sous-titre SEO facultatif (ex. « Afro Nation week after parties »), affiché en petit sous les dates et repris en texte, pas en image.
- Liens internes en `<a href>` réels, lisibles sans JavaScript : pages destination, soirées ★, et pour Portimão le guide « Afro Nation after party Portimão » (lien saisi dans l'Admin).
- JSON-LD : `Organization` (nom, logo, `sameAs` = réseaux) et `ItemList` des destinations visibles, chaque élément pointant vers sa page (les `Event` complets restent sur les pages destination : une seule maison).
- Règle de texte : jamais « official », « partner », « sponsor », « presents » à côté d'Afro Nation, ni son logo. La mention « independent, not affiliated » reste seulement dans la FAQ.
- Limite honnête : une page de liens se classe peu seule ; son rôle SEO est de renforcer /portimao et les guides par les liens internes et les données structurées.

## Mesure (PostHog, via `mkMesure`)

`liens_ouvrir` (destination), `liens_soiree` (soirée, destination), `liens_plus` (destination), `liens_externe` (nom), `liens_reseau` (nom). Admin : un petit bilan des clics par ligne n'est pas prévu ici (PostHog suffit).

## Erreurs

- Une page liée illisible : sa ligne est ignorée, le reste s'affiche.
- Base en panne : défaut du dépôt.
- Lien saisi invalide : refusé à l'enregistrement par `lienSur` (même règle que le reste de l'Admin) avec message sur la ligne.
- Aucune destination visible : la section Destinations est cachée, les liens et réseaux restent.

## Tests (TDD)

- modèle `liens` : rendu (hero, lignes, dos, externes, réseaux), échappement, liens sûrs ;
- règles auto : publiée → visible ; passée → masquée ; non publiée → absente ; ordre ; surcharges vides = valeur de la page ; ★ filtrées ; « À valider » non affiché ;
- Admin : schéma complet (chaque zone du tableau a un champ) ;
- SEO : titre/description par défaut, un seul h1, JSON-LD valide (Organization + ItemList), aucun mot interdit à côté d'Afro Nation, page dans le sitemap ;
- navigateur : flip, fermeture au toucher dans le vide, réduction des animations, 375 px et 1280 px sans débordement, événements PostHog envoyés.

## Hors périmètre

Bilan des clics dans l'Admin, lien raccourci, plusieurs langues sur /links.
