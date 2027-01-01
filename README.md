# English Leveling

Jeu pour apprendre les verbes et la conjugaison : l'anglais avec le TOEIC, ou le français avec le TCF. Portails, boss, XP, rangs E à S, armée des ombres, cours et tests blancs.

## Lancer

```
start.cmd           → http://localhost:5085
start.cmd mobile    → accessible aussi depuis le téléphone (même Wi-Fi)
```

Il faut le SDK .NET 8 et Node 22. Swagger : `/swagger`. État du serveur : `/health`.

Développement du front avec rechargement : lancer le backend, puis `npm start` dans `frontend/` (http://localhost:4200).

Sans base en ligne, le mode `mobile` ouvre le jeu, sans mot de passe, à tous les appareils du réseau : à éviter sur un Wi-Fi public.

## Deux langues à apprendre

Le choix se fait à l'accueil, à la connexion ou dans Statut. Chaque langue a sa propre partie : niveau, XP, or, ombres, quêtes et cours.

- L'interface et les explications sont dans l'autre langue : en français pour apprendre l'anglais, en anglais pour apprendre le français.
- Le navigateur envoie la langue apprise dans l'en-tête `X-Learning` (`en` ou `fr`). Côté serveur, `Learning.T(français, anglais)` choisit le texte ; côté interface, c'est `tr(français, anglais)` (`core/lang.ts`).
- Dans le code, le mode `en-fr` veut dire « comprendre » et `fr-en` « produire », quelle que soit la langue.
- `FrenchConjugator` forme les 14 temps français à partir des tables de `data/fr/verbs.json`.

## Compte et sauvegarde en ligne

Avec une base Postgres (Supabase), la progression est liée à un compte et la même partie se retrouve sur tous les appareils. Sans base, le jeu marche comme avant : `save/player.json`, sans connexion.

Réglages du PC dans `backend/src/EnglishLeveling.Api/appsettings.Local.json` (jamais publié) :

| Clé | Rôle |
|---|---|
| `ConnectionStrings:Default` | Adresse donnée par Supabase, pooler en mode session (port 5432) |
| `Jwt:Key` | Clé secrète d'au moins 32 caractères |
| `Account:Email`, `Account:Password` | Seulement pour une base vide : crée le compte et y transfère `save/` |

- Les tables (schéma `app`) se créent et se mettent à jour au démarrage. Nouvelle migration, depuis `backend/`, avec `dotnet-ef` 8 : `dotnet ef migrations add <Nom> -p src/EnglishLeveling.Infrastructure -s src/EnglishLeveling.Api -o Persistence/Migrations`.
- Tables : `users`, `refresh_tokens`, `player_saves` (progression), `player_copies` (sept jours de copies, et « reset » avant une remise à zéro).
- Une ligne de `player_saves` par compte et par langue. Les parties d'avant l'arrivée du français sont en `en`.
- Chacun peut créer un compte depuis la page de connexion (mot de passe de 8 caractères au minimum). Il se change dans Statut → Réglages. L'application n'envoie pas d'emails : ni confirmation d'adresse, ni mot de passe oublié.

## Mettre en ligne (Render)

`render.yaml` et `Dockerfile` décrivent un seul service qui sert le jeu et l'API. Dans Render : New → Blueprint → choisir le dépôt, puis coller l'adresse de la base dans `ConnectionStrings__Default`. Le dépôt doit rester privé (voir Crédits).

## Données (`backend/data/`)

Les fichiers à la racine servent pour l'anglais ; `fr/` contient les mêmes pour le français (212 verbes, 14 temps, 56 cartes, parcours TCF de 102 unités, 449 questions et 360 mots).

| Fichier | Contenu |
|---|---|
| `verbs.json` | 205 verbes : formes, traductions acceptées, exemple, rang |
| `tenses.json` | 14 temps : formule, usage, astuce |
| `courses.json` | Parcours TOEIC : 6 cours (un par rang), 102 unités, 449 questions, 360 mots |
| `ranks.json` | Difficulté : questions, chrono, part de QCM, XP, boss |
| `quests.json` | Quête du jour et récompense |
| `achievements.json`, `items.json` | Titres et boutique |
| `cards.json` | 56 expressions anglaises à collectionner, par rareté |
| `chests.json` | Coffres : prix, contenu et chances de chaque rareté (affichées dans le jeu) |
| `contracts.json` | Contrats du jour (trois tirés chaque jour) |
| `save/player.json`, `save/fr/player.json` | Ta progression, sans base en ligne (créés au premier lancement) |
| `save/copies/` | Copie automatique de la sauvegarde, une par jour de jeu, sept au maximum |

Les fichiers sont relus automatiquement après modification. Pour accepter une autre traduction, ajoute-la dans `meanings` ; la première de la liste est celle qui s'affiche.

## Exercices, épreuves et récompenses

- **Exercices** : traduction dans les deux sens, conjugaison, trois formes, dictée, paires, lettres mêlées, phrase en désordre, vrai ou faux, quel temps, phrase correcte, écoute éclair.
- **Mime** : une petite scène 3D joue l'action, il faut trouver le verbe anglais. Seuls les 63 verbes faciles à montrer y sont : dans `verbs.json`, `mime` liste les autres verbes acceptés (« jump » pour « leap »), et la scène est dans `frontend/src/app/three/mimes.ts`.
- **Entraînement d'un temps** (Grimoire → Temps) : chaque temps a sa jauge. Elle se remplit quand chaque verbe a été écrit juste à l'affirmation, à la négation et à la question (au présent simple, aussi avec he / she). Les personnes tournent. Sans chrono, sans vies, sans indice ; une phrase ratée revient jusqu'à être réussie.
- **Donjon surprise** : tout mélangé, jamais deux fois le même exercice de suite. **Course** : 60 secondes. **Tour** : sans fin, plus dure tous les 5 étages, un coffre tous les 10.
- **Question dorée** : XP triplée, plus fréquente sur un verbe à revoir : la surprise tombe là où elle aide la mémoire.
- **Coffres** : gagnés en jouant ou achetés avec l'or du jeu (jamais d'argent réel). Un doublon est remboursé en or. Les cartes trouvées se révisent dans le défi des cartes.
- **Cadeau du jour** et **semaine** : un jour manqué ne fait rien perdre, et 2, 4 ou 6 jours joués suffisent. Après 30 minutes de jeu, l'écran de résultat propose une pause.

## Parcours TOEIC

Chaque rang a un cours de 17 unités : méthode, grammaire, vocabulaire, écoute (parties 2, 3, 4), lecture (parties 5, 6, 7) et un test blanc chronométré. Une unité est réussie à 70 %. Les erreurs vont dans « Révision » jusqu'à être corrigées.

- Dans `courses.json`, la bonne réponse est toujours le **premier** choix ; le serveur les mélange.
- Les questions sont originales, au format de l'examen, et ne viennent pas d'ETS. La partie 1 (photos) n'est pas couverte.
- L'écoute utilise des voix enregistrées (`frontend/public/voice/`) : une Américaine, un Britannique et une Britannique, créées avec Kokoro. Une phrase non enregistrée est lue par la voix anglaise du navigateur. Sans voix, le texte s'affiche.
- Après avoir ajouté des verbes, des cartes ou des cours, `python tools/voices.py <dossier du modèle>` enregistre les nouvelles phrases (installation expliquée en tête du fichier).
- Le parcours de français suit le [TCF](https://www.france-education-international.fr/test/tcf-tout-public) : mêmes unités, quatre choix par question, sauf trois dans les échanges courts. Ses phrases n'ont pas encore de voix enregistrées : le navigateur les lit. L'interface les prendra dans `frontend/public/voice/fr/` quand elles existeront.
- Les scores visés (`target`) s'appuient sur la correspondance TOEIC / CECRL publiée par ETS.

- **Test de niveau** : 24 questions, quatre par rang. Il conseille le premier cours où tu as moins de 3 réponses justes sur 4.
- **Simulation** : un quart d'examen (environ 50 questions) tiré au hasard dans tous les rangs, avec les proportions du vrai test. Les scores sont gardés, en pourcentages : ce n'est pas une estimation du score TOEIC.
- **Mots du jour** : 12 mots, ceux à revoir d'abord, puis des nouveaux.

## Révision espacée

Un verbe ou un mot réussi le jour prévu revient après 1, 2, 4, 8, 16, 32 puis 60 jours ; raté, il revient tout de suite. Les portails posent en priorité les verbes à revoir et les temps souvent ratés, et limitent les nouveaux verbes tant que 20 sont en cours d'apprentissage. La règle est dans `Recall` (`Domain/Entities/Player.cs`) et les priorités dans `QuestionFactory.cs`.

Un combat ou un entraînement interrompu (page rechargée, réseau coupé) peut être repris tant que le serveur n'a pas redémarré.

## Structure

- `backend/` : .NET 8, clean architecture, Minimal APIs. Les repositories JSON (`Infrastructure/Repositories`) implémentent les interfaces d'`Application` ; `DbPlayerRepository` garde la progression dans Postgres.
- `frontend/` : Angular, responsive et installable (PWA). L'API sert le build.
- `frontend/src/app/three/` : scènes 3D three.js. Les personnages (`figures.ts`, matière dans `skin.ts`) partent de trois fichiers de `public/models/`, recolorés et équipés selon le rang ; portails, auras et version de secours sont construits par code. Ils sont chargés à la demande, avec une version 2D de secours sans WebGL.
- Tests : `dotnet test` dans `backend/`.

## Crédits

Modèles 3D sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modifiés (compression, couleurs, poses). Les originaux sont dans `frontend/asset3D/`.

- [Sung Jin-Woo](https://sketchfab.com/3d-models/sung-jin-woo-solo-leveling-7a8915cd565249859f6cd27bec914f56) par 4xp2
- [Igris](https://sketchfab.com/3d-models/igris-bosssolo-leveling-arsie-ec6c37cb8d31456ea7acaf1a443a73aa) par 20062020year
- [Bellion](https://sketchfab.com/3d-models/solo-leveling-shadow-soldier-bellion-b59ab8e9fdc9478d9114341dd92b77b2) par crazymagicknife

Ces personnages appartiennent aux ayants droit de Solo Leveling : usage personnel seulement, à remplacer avant toute publication.

Les illustrations de `frontend/public/art/` sont des images fournies pour un usage personnel (l'une est signée Philip Sue Art). À remplacer ou à faire autoriser avant toute publication.
