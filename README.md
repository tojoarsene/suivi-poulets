# Fisy fanaraha-maso : suivi de poulets de chair

Application web qui remplace la fiche papier « FISY FANARAHA-MASO » : saisie quotidienne de 0 à 40 jours, calcul de la mortalité, du poids et de l'IC, comparaison au standard de la fiche.

HTML, CSS et JavaScript simples : aucune installation, aucune compilation, aucune bibliothèque externe. Après une première visite en ligne, l'application s'ouvre aussi **sans connexion**.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Structure de la page |
| `styles.css` | Mise en forme écran, téléphone et impression A4 |
| `calculs.js` | Référentiel de la fiche (41 lignes) et tous les calculs |
| `app.js` | Saisie, affichage, graphiques, sauvegarde, import et export |
| `sw.js`, `manifest.webmanifest`, `icon.*` | Hors connexion et installation sur l'écran d'accueil |
| `exemple.json` | Lot fictif à importer pour essayer |
| `tests/` | Tests des calculs (`node --test`, facultatif) |

## Mettre en ligne sur GitHub Pages

### 1. Créer le dépôt

Sur <https://github.com/new> : nom `suivi-poulets`, visibilité **Public** (nécessaire pour Pages avec un compte gratuit), sans README ni licence, puis **Create repository**.

### 2. Envoyer les fichiers

**Avec Git**, depuis le dossier `suivi-poulets` :

```bash
git init
git add .
git commit -m "Application de suivi de poulets de chair"
git branch -M main
git remote add origin https://github.com/tojoarsene/suivi-poulets.git
git push -u origin main
```

Si Git demande un mot de passe, il attend un jeton d'accès (*personal access token*), pas celui de ton compte. Le plus simple est de se connecter avant avec GitHub CLI : `gh auth login`.

**Sans Git** : sur la page du dépôt vide, clique **uploading an existing file**, glisse le *contenu* du dossier (`index.html` doit être à la racine du dépôt), puis **Commit changes**.

### 3. Activer Pages

1. Dans le dépôt : **Settings**, puis **Pages**.
2. **Source** : *Deploy from a branch*.
3. **Branch** : `main`, dossier `/ (root)`, puis **Save**.
4. Après une à quelques minutes, l'adresse s'affiche : `https://tojoarsene.github.io/suivi-poulets/`

### 4. Installer sur le téléphone

Ouvre l'adresse, puis « Ajouter à l'écran d'accueil » dans le menu du navigateur.

### Mettre à jour plus tard

```bash
git add .
git commit -m "Description du changement"
git push
```

**Avant chaque envoi, augmente `VERSION` dans `sw.js`** : c'est ce qui dit aux téléphones de télécharger la nouvelle version. Sans cela, ils gardent l'ancienne.

## Où sont les données ?

Dans le navigateur de l'appareil (`localStorage`), **jamais sur GitHub**. Même si le site est public, personne ne voit tes lots. En contrepartie :

- deux téléphones ne partagent pas leurs données : passe par l'export et l'import JSON ;
- vider le navigateur efface tout, et Safari peut effacer les données d'un site non installé et resté sans visite. Exporte le JSON régulièrement, par exemple à chaque pesée.

**JSON** : sauvegarde de tous les lots. **CSV** : un lot, avec point-virgule et virgule décimale pour Excel en français. Les deux se réimportent ; à l'import CSV, les colonnes calculées sont ignorées et recalculées.

## Calculs

| Valeur | Formule |
|---|---|
| Vivants | effectif initial − morts cumulés |
| Mortalité du jour | morts du jour ÷ vivants du matin |
| Mortalité cumulée | morts cumulés ÷ effectif initial, comparée à `STAND %` |
| Biomasse | vivants × poids moyen |
| IC réel | aliment cumulé (kg) ÷ biomasse (kg), **les jours de pesée seulement** |
| Poids estimé | aliment cumulé ÷ (vivants × IC attendu) |
| IC attendu | IC standard × (IC réel ÷ IC standard) à la dernière pesée ; IC standard avant la première |

L'IC n'est pas affiché sans pesée : le poids étant alors déduit de l'IC standard, on retomberait toujours sur le standard, même si le lot allait mal.

Couleurs (seuils modifiables dans la fonction `etat` de `calculs.js`) :

| | Vert | Orange | Rouge |
|---|---|---|---|
| Mortalité cumulée | ≤ standard | jusqu'à +1 point | au-delà |
| Poids | jusqu'à −3 % | jusqu'à −10 % | au-delà |
| IC | jusqu'à +5 % | jusqu'à +10 % | au-delà |

## Conseils

La section « Conseils pour ce lot » classe les actions par urgence et rappelle toujours le chiffre qui déclenche le conseil.

| Conseil | Déclenché quand |
|---|---|
| Mortalité anormale | au moins 3 morts dans la journée, et ≥ 0,5 % du lot ou 3 fois la moyenne des 7 jours précédents |
| Mortalité cumulée | au-dessus du standard, avec au moins 3 morts |
| Consommation en chute | 15 % de moins que la veille |
| Aliment trop bas ou trop haut | plus de 10 % d'écart au standard sur 3 jours |
| IC élevé, poids en retard | orange ou rouge à la dernière pesée (IC : à partir du jour 7) |
| Pesée à faire | 7 jours sans pesée |
| Aliment à prévoir | besoin standard des 7 jours suivants pour l'effectif vivant |
| Température | repère par âge du *Cobb Broiler Management Guide* (2012) |

Les seuils sont des choix de départ, réunis dans `SEUILS` (`calculs.js`) : fais-les valider par ton vétérinaire ou ton technicien. S'il manque des jours d'aliment, les conseils sur l'aliment et l'IC sont suspendus.

## Thème

Sombre par défaut. Le bouton « Mode clair » en haut de page sert en plein soleil ; le choix est mémorisé. L'impression est toujours sur fond blanc.

## Limites

- Les ventes ou retraits de poulets en cours de lot ne sont pas gérés : l'effectif vivant ne baisse qu'avec les morts.
- L'IC compte l'aliment mangé par les poulets morts depuis, mais pas leur poids.
- Le référentiel s'arrête à 40 jours, comme la fiche. Pour une autre souche, modifie le tableau `REFERENTIEL` dans `calculs.js`.
