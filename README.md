# Tempo — suivi du poids et planning alimentaire

Application Angular pour organiser le suivi du poids et les habitudes associées.
La connexion Supabase synchronise le suivi d’un compte sur ses appareils.

## Compte et confidentialité

Créez un compte ou connectez-vous avec une adresse e-mail et un mot de passe.
Selon la configuration Auth du projet Supabase, la création du compte peut
nécessiter une confirmation par e-mail. Les routes de suivi sont réservées aux
utilisateurs connectés.

Après la création du compte, un tutoriel facultatif présente les principales
pages et propose un modèle Excel vierge pour une semaine. Il peut être repris
depuis la page **Profil**. L’âge, la taille, le poids et les objectifs saisis
pendant cette étape ne sont pas enregistrés dans le compte. Ils ne sont ajoutés
à un onglet **Contexte IA** du modèle téléchargé qu’après consentement explicite.
Cet onglet complémentaire est ignoré lors de l’import dans Tempo.

Chaque compte dispose d’une ligne privée dans `public.user_workbooks`. Le
contrôle d’accès est appliqué par Postgres avec Row Level Security : les
politiques vérifient `auth.uid() = user_id` pour chaque lecture et écriture.
Seuls les utilisateurs authentifiés ont accès à la table. Le client Angular
utilise la clé publishable publique ; aucune clé secrète Supabase n’est stockée
dans l’application.

Les données du classeur ne sont plus enregistrées dans le stockage local du
navigateur. La session d’authentification, gérée par le SDK Supabase, reste
persistante sur l’appareil. Les données locales d’une ancienne version ne sont
pas transférées automatiquement : connectez-vous puis importez votre classeur
`.xlsx` dans votre compte.

## Import du classeur

Utilisez le bouton **Importer un fichier .xlsx** et choisissez le classeur
contenant les cinq feuilles de base :

- **Planning semaine** : repas, collations, estimation journalière, statut de
  chaque repas et notes.
- **Repères portions** : aliment, portion et remarque.
- **Liste de courses** : rayon, produit, quantité, état acheté et notes.
- **Suivi quotidien** : poids, faim/satiété, eau, activité, repas, collations
  prises (par exemple un cappuccino), faim émotionnelle, sommeil et commentaire.
- **À lire** : période dans le titre, puis informations et conseils.
- **recettes** (facultative) : jour, créneau, nom, portions, ingrédients et
  préparation. Les anciens classeurs avec une section « Recettes et modes de
  préparation » dans « À lire » restent pris en charge.

L’import valide les feuilles, les en-têtes et les dates avant de mettre à jour
les données du compte connecté. Le suivi quotidien est fusionné par date :
l’historique est conservé même si le nouveau classeur ne contient qu’une
semaine, et les valeurs renseignées dans le classeur importé remplacent celles
de la même date. Les champs laissés vides dans le fichier importé conservent
leur valeur précédente. Les autres feuilles reflètent le classeur importé. Les
anciens jours du planning et leurs statuts sont conservés dans l’historique ;
seuls les jours de la semaine importée apparaissent dans le planning courant.
Les modifications réalisées dans l’application (suivi des repas, notes, courses
achetées et suivi quotidien) sont synchronisées avec Supabase. Les erreurs de
lecture, de chargement ou d’enregistrement sont affichées dans l’interface. Le
fichier d’origine n’est jamais modifié.

Le classeur fourni sert à vérifier le format pris en charge. La structure reste
isolée derrière une interface de stockage et son contenu est conservé tel quel
dans la base pour garder le format indépendant de l’interface.

Le bouton **Télécharger Excel** génère un classeur `.xlsx` avec les six feuilles,
dont « recettes ». Les statuts, notes, pesées, habitudes quotidiennes et
cases de courses sont repris depuis les données synchronisées du compte, y
compris les jours archivés du planning.
La feuille **Suivi quotidien** exporte toutes les dates de l’historique ; les
dates complètes permettent de réimporter aussi les entrées antérieures à la
semaine affichée.
Le modèle de démarrage reprend les cinq feuilles obligatoires et la feuille
facultative « recettes », avec les en-têtes attendus et les dates de la semaine
à venir.

## Pages

- **Planning semaine** : calendrier mensuel des jours planifiés ou archivés,
  détail des repas du jour sélectionné, suivi « À renseigner », « Respecté » ou
  « Non respecté », et notes de journée.
- **Tutoriel de démarrage** : repères facultatifs, présentation des pages et
  téléchargement d’un modèle Excel vierge à transmettre à une IA.
- **Récapitulatif** : évolution des pesées, moyenne d’hydratation et de sommeil,
  ainsi que le suivi des repas, avec des repères indicatifs sans jugement.
- **Repères portions** : repères importés sur les quantités et la pesée.
- **Liste de courses** : produits regroupés par rayon et cases « acheté ».
- **Suivi quotidien** : poids facultatif, faim/satiété, hydratation, activité,
  repas, collations prises, faim émotionnelle, sommeil, commentaire et
  historique des repas suivis.
- **Sport** : résumé des séances terminées, catalogue d’exercices personnalisable,
  programmes composés librement et saisie des séances avec reprise, brouillon
  local et synchronisation différée en cas de perte de connexion. Le suivi inclut
  les autres activités, un minuteur de récupération et un espace personnalisable.
- **À lire** : conseils et informations issus de la feuille correspondante.
- **Recettes** : recettes du classeur, également accessibles depuis les repas
  auxquels elles sont associées dans le planning.

## Module Sport — séances, historique et progression

Le module Sport utilise des tables relationnelles séparées du classeur
alimentaire : exercices, programmes, séances, exercices de séance et séries.
Les tables sportives ont leurs propres politiques RLS et clés étrangères
composites afin qu’un compte ne puisse pas associer les éléments d’un autre.
Les séances gardent un instantané du nom et du type de mesure des exercices
pour préserver l’historique.

Le catalogue ajoute automatiquement, une seule fois par compte, les cinq
exercices donnés en exemple. Les exercices peuvent ensuite être créés, modifiés,
archivés ou restaurés. Les programmes sont composés manuellement; les exercices
peuvent être ajoutés, retirés, réordonnés et dotés de repères de séries,
répétitions, charge, durée, repos et commentaires. Aucun programme ni aucune
séance fictive n’est créé.

Une séance peut être démarrée depuis un programme, comme séance libre ou comme
activité; sa date peut être choisie (aujourd’hui par défaut). Le programme crée
une séance liée à ce programme, puis les exercices et séries réellement
effectués sont à saisir et valider avant de terminer. Pour une séance datée dans
le passé, la durée reste vide si elle n’est pas saisie, plutôt que d’être déduite
du temps de saisie. Les performances précédentes sont proposées sans valider les
séries.
La saisie rapide ajoute plusieurs séries à la fois; chaque série doit être
explicitement validée après mesure. Une séance en cours est conservée sur
l’appareil et peut être reprise; les changements sont synchronisés avec
Supabase dès que la connexion est disponible. La page affiche un résumé lors
de la finalisation et le tableau de bord compte uniquement les séries validées.
Les activités de marche, randonnée, vélo, course, yoga, escalade, natation et
autres activités présentent uniquement les champs de suivi qui leur sont
pertinents. Le tableau de bord détaille les séances de la semaine par activité.
Pour la musculation, la validation d’une série de travail démarre le minuteur de
récupération avec le repos du programme quand il existe, ou 90 secondes par
défaut. Le minuteur repose sur une heure de fin et continue donc correctement
après une mise en veille; il peut être ajusté ou arrêté manuellement.

Le catalogue affiche des illustrations originales incluses dans l’application;
une URL d’image personnelle reste prioritaire et une illustration intégrée
remplace automatiquement une image distante indisponible. Dans l’espace Sport,
la cible hebdomadaire de séances est facultative et désactivée par défaut.
L’utilisateur peut masquer et réordonner les raccourcis et les cartes de résumé.
Ces préférences sont enregistrées par compte dans
`public.sport_user_preferences`, protégées par RLS.

L’historique présente les séances terminées par date, avec calendrier,
filtres par période, activité et programme, pagination et détail des séries.
Une séance peut être corrigée, dupliquée (les séries copiées restent à valider)
ou supprimée après confirmation. La progression se consulte exercice par
exercice sur 1, 3, 6 ou 12 mois, ou tout l’historique. Elle exclut les séances
non terminées, les séries non validées et les échauffements. Le volume est
calculé uniquement pour les exercices avec charge externe (charge × répétitions);
le poids du corps n’est pas ajouté, et l’assistance n’est pas interprétée comme
un indicateur de progrès. La meilleure charge comparable est rapprochée d’une
performance antérieure avec le même nombre de répétitions.

La migration des tables,
`supabase/migrations/20261207220135_add_sport_tracking.sql`, a été appliquée au
projet Supabase associé à l’application. La sauvegarde transactionnelle des
programmes est définie par
`supabase/migrations/20261207222042_save_sport_program_atomic.sql`, avec le
retrait du droit anonyme dans
`supabase/migrations/20261207222116_revoke_anon_sport_program_save.sql`. Ces
migrations ont été appliquées au projet Supabase associé. Toute autre instance
doit appliquer les migrations dans l’ordre avant d’utiliser la gestion des
programmes.
Les tests RLS et de sauvegarde atomique sont dans
`supabase/tests/sport_rls.test.sql` et nécessitent un environnement Supabase
local avec pgTAP; ils ne sont pas exécutés par la suite Vitest de l’application.
La migration des fonctions de sauvegarde et de récupération des séances est
`supabase/migrations/20261209211500_save_sport_sessions.sql`; elle est appliquée
au projet Supabase associé et doit être appliquée après les migrations des
tables sportives sur toute autre instance avant d’utiliser la synchronisation
des séances.
La migration additive
`supabase/migrations/20261219102336_sport_user_preferences.sql` crée les
préférences sportives avec leurs contrôles et politiques RLS. Elle a été
appliquée au projet Supabase associé; toute autre instance doit l’appliquer avant
que les objectifs hebdomadaires et la personnalisation puissent être synchronisés.
Depuis l’historique sportif, l’export Excel reprend la période, l’activité et
le programme sélectionnés; la période « Semaine du planning » correspond aux
dates de la semaine actuellement ouverte dans le classeur. Il conserve les
onglets alimentaires existants et ajoute, lorsque des séances correspondent
aux filtres, les onglets facultatifs `Séances sportives` (une ligne par séance
terminée) et `Performances sportives` (une ligne par série validée). Les séries
d’échauffement validées restent identifiables dans l’export; les séries non
validées en sont exclues. Les imports continuent d’exiger les feuilles
alimentaires historiques et ignorent les nouveaux onglets sportifs, ce qui
préserve la rétrocompatibilité avec les anciens classeurs.
Une séance terminée depuis un programme est visible dans l’historique sportif.
Depuis cette page, **Télécharger Excel** ajoute les séances correspondant aux
filtres dans les onglets sportifs du classeur généré; l’application ne modifie
pas automatiquement un fichier déjà téléchargé.

`Séances sportives` contient l’ID stable, la date, l’activité, le programme,
la durée en minutes, la distance en kilomètres, le ressenti et le commentaire.
`Performances sportives` relie chaque série à son ID de séance et à l’ID de
l’exercice réalisé; elle comprend le type de mesure, le numéro et le type de
série, la charge, les répétitions, la durée, l’assistance, RIR, RPE et les
commentaires. Les nombres sont exportés comme valeurs numériques Excel.

## Modèle métier et sources de vérité

Les modèles métier sont indépendants de l’interface et du stockage. Chaque table
prévue possède son fichier `[nom].model.ts` dans `src/app/core/models/` :
`profile`, `week`, `recipe`, `recipe-ingredient`, `ingredient`, `meal-plan`,
`meal-log`, `shopping-item`, `weight-entry`, `activity-log`, `daily-log`,
`sport-exercise`, `sport-program`, `sport-session` et `sport-preferences`.
Les structures complémentaires des feuilles sont décrites par leurs propres
modèles.

Le code Angular suit cette organisation :

- `core/` : modèles métier, lecture/écriture du classeur, service d’état et
  adaptateur de stockage Supabase.
- `shared/` : composants réutilisables à l’échelle de l’application.
- `pages/` : pages fonctionnelles, composants, constantes et modèles de présentation propres à chaque fonctionnalité.

L’architecture conserve la même structure de classeur pour les échanges :

- Phase Google Sheets : le classeur Google Drive est la source de vérité.
- Phase Angular : Supabase est la source de vérité et synchronise les appareils.
- Le classeur Excel conserve sa structure entre les deux phases.

La migration de schéma est dans
`supabase/migrations/20261102180825_create_user_workbooks.sql` et a été
appliquée au projet Supabase connecté.

## Développement

Installez les dépendances avec `npm install`, puis lancez le serveur de
développement :

```bash
npm start
```

Ouvrez `http://localhost:4200/`. Les paramètres publics du projet sont définis
dans `src/app/core/supabase/supabase.config.ts` ; adaptez-les pour une autre
instance Supabase.

## Déploiement GitHub Pages et installation PWA

Chaque push sur `main` lance `.github/workflows/deploy-pages.yml`, qui vérifie
les tests puis publie l’application sur
`https://sieo.github.io/suivi-poids/`. Le routage par fragment (`/#/…`) permet
de recharger les pages sur l’hébergement statique. Le build Pages applique le
chemin de base `/suivi-poids/`.

Dans **Supabase → Authentication → URL Configuration**, définir l’URL du site
sur `https://sieo.github.io/suivi-poids/` et autoriser cette même URL dans
**Redirect URLs**. Le lien de confirmation d’adresse utilise automatiquement
l’URL de base du déploiement. Conserver également l’URL locale de développement
dans la liste des redirections si les inscriptions locales sont utilisées.

Le service worker met en cache les ressources statiques de l’application, mais
aucune réponse Supabase ni donnée personnelle. L’application exige une
connexion pour consulter les données et nécessite une connexion réseau pour
les synchroniser. La PWA vérifie les mises à jour au démarrage, au retour au
premier plan et périodiquement. Lorsqu’une nouvelle version est prête, elle
affiche une fenêtre **Mettre à jour**; l’action active la version téléchargée et
recharge l’application.

Sur téléphone, ouvrir l’URL publiée dans Safari (iOS) ou Chrome (Android), puis
choisir **Partager → Sur l’écran d’accueil** ou **Installer l’application**.
L’installation nécessite HTTPS ; GitHub Pages le fournit.

## Vérification

```bash
npm run build
npm test -- --watch=false
```
