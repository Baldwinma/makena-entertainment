# Accueil « événements d'abord » : effet waouh et parcours par ville

Date : 2026-12-10. Approuvé en conversation : piste B+A, choix par ville.

## Pourquoi

Le propriétaire veut séduire dès la première seconde, raccourcir le parcours et pousser à l'action.
Le cœur de Makena, ce sont les événements (Portimão, Paris, D.C.…). Les voyages de groupe (Afriskii, Jamaica) ne font que commencer : ils passent après. Règle gravée dans `CLAUDE.md` (« Priorité métier »).

## Hors périmètre

- Rien côté Supabase, Stripe, billets, admin.
- Pas de compte à rebours ajouté (refusé par le propriétaire).
- Pas de nouvelles dates ni de nouvelles pages : on réutilise les dates et liens déjà sur l'accueil.

## Ce qui change

### 1. Haut de page (A : waouh)

- Fond : fondu enchaîné de 3 photos d'événements, l'une après l'autre, 6 s chacune, fondu d'opacité 1,2 s.
  - 1re : `hero` (photo actuelle, déjà préchargée : elle reste l'image principale du chargement).
  - 2e : `fete` (Paris). 3e : `boat` (Portimão).
  - Les photos 2 et 3 ne se chargent qu'après l'événement `load` de la page.
  - `prefers-reduced-motion` : seule la 1re photo, aucun fondu. Fondu en pause quand le haut de page n'est plus visible.
- Titre inchangé : « One life. Good vibe. Party hard. ».
- Boutons :
  - principal (rose) : **« See upcoming events → »**, vers `#events` ;
  - secondaire (contour) : **« Group trips »**, vers `#trips`. Le bouton « Reserve » vers Afriskii quitte le haut de page.

### 2. Choix par ville (B : parcours)

- Juste sous les boutons du haut, une rangée de puces : **Portimão · Paris · D.C. · Berlin · London · Albania**, puis une dernière puce plus sobre **« Group trips »**.
  - Ordre : villes mises en avant d'abord (Portimão, Paris, D.C.), puis les autres par date.
  - Ce sont de vrais liens (`<a href="#ev-portimao">`…), utilisables sans JavaScript.
- Clic sur une ville : défilement doux jusqu'à sa ligne dans « Coming up », la ligne s'ouvre (détails visibles), le focus va sur son bouton. Si le filtre « Featured » cache la ligne, il repasse sur « All ».
- Plausible : `home_city` avec `{ s: '<ville>' }` (identifiant court, aucune donnée personnelle).
- Sur mobile, la rangée défile horizontalement dans son propre cadre (pas de débordement de page), puces ≥ 44 px de haut.

### 3. Nouvel ordre de la page

1. Haut de page.
2. **« Coming up »** (tableau des événements) : devient `id="events"`.
3. Cartes billets des voyages : deviennent `id="trips"`, titre de section orienté voyages.
4. La suite inchangée (records, éditions passées, phrase, 20K+, FAQ, liste).

- **Portimão entre dans le tableau** comme ligne mise en avant : `Jun 5–13`, « PORTIMÃO », « Afronation week », bouton « See the events → » vers `/afronation`, photo `boat`. Il quitte les cartes voyages (aucune information répétée) : il reste 2 cartes, Afriskii et Jamaica.
- Lignes triées par date : Berlin (May 14–17), Portimão (Jun 5–13), Paris (Jun 18–22), Albania (Jul 29–02), London (Aug 26–30), D.C. (Sep 02–06). Mises en avant : Portimão, Paris, D.C.
- Chaque ligne porte un `id` stable : `ev-berlin`, `ev-portimao`, `ev-paris`, `ev-albania`, `ev-london`, `ev-dc`.
- Les liens existants `/#events` (en-tête, menu, pied) mènent donc au tableau des événements.

### 4. Barre du bas

- Par défaut : « Upcoming events » + bouton **« See events »** vers `#events`.
- Quand une ligne du tableau est ouverte : la barre affiche cette ville et l'événement, et son bouton reprend le lien de la ligne (« Get notified » ou « See the events »).
- Toujours cachée au-dessus des cartes billets, de la boîte des éditions passées et du formulaire (comportement actuel).

### 5. Données structurées

- L'événement Afronation reste dans le JSON-LD (dates et lieu inchangés). Rien d'autre à changer.

## Erreurs et cas limites

- Sans JavaScript : les puces sont des ancres, le tableau est lisible, les détails restent accessibles (comportement actuel du tableau sans JS conservé).
- Ancre inconnue ou ligne absente : rien ne se passe, aucune erreur.
- Photos 2 et 3 qui ne se chargent pas : la 1re reste affichée.

## Tests (TDD)

- Ordre des sections : `#events` (tableau) avant `#trips` (cartes).
- `/#events` montre le tableau ; `/#trips` montre les cartes.
- Haut de page : bouton principal vers `#events`, secondaire vers `#trips`, plus de lien Afriskii dans le haut.
- Puces : 6 villes + « Group trips », vrais liens ; clic sur Paris → ligne Paris visible et ouverte ; avec le filtre « Featured », clic sur Berlin → filtre repasse sur « All ».
- Portimão : une seule fois sur la page (dans le tableau), lien `/afronation` ; 2 cartes voyages.
- Fondu : 3 calques photo ; photos 2 et 3 non demandées avant `load` ; avec reduced-motion, une seule photo et aucun changement après 7 s.
- Barre du bas : texte par défaut, puis ville de la ligne ouverte.
- Plausible : `home_city` envoyé avec `{ s: 'paris' }`.
- Les tests existants restent verts (débordement 320/375/1280, 12 px et 44 px, clavier, contrastes, animations en pause).
