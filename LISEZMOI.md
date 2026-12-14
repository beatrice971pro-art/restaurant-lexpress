# Restaurant L'Express — mise en ligne et utilisation

## Ce qu'il y a dans le dossier

| Fichier | À quoi il sert |
|---|---|
| `index.html` | **Le site internet** : Accueil, Menu de la semaine, Commander, Réserver, Avis, Club clients, Nous trouver |
| `gestion.html` | **L'outil de gestion** : menus, achats (marché et approvisionnement), factures reçues, factures clients et courriers, site internet, clients, comptes |
| `config.js` | Le seul fichier à modifier : adresse, horaires, connexion à Supabase |
| `supabase.sql` | L'espace `lexpress` du restaurant dans la base : à coller dans Supabase (on peut le relancer après chaque mise à jour) |
| `supabase/functions/` | Les fonctions serveur `lexpress-comptes` (comptes de l'outil) et `lexpress-notifier` (alertes e-mail) |
| `CNAME` | Le nom de domaine du site pour GitHub (ne pas supprimer) |
| `.github/workflows/` | Installation automatique de la fonction `lexpress-comptes` depuis GitHub (facultatif) |
| `assets/`, `lib/`, `store.js` | Ne pas toucher (images, modèle Word, programmes) |

## Qui accède à quoi

| | Adresse | Accès |
|---|---|---|
| **Le site** | `https://restaurant-lexpress97110.fr` | public, sans code |
| **L'outil** | `https://restaurant-lexpress97110.fr/gestion.html` (depuis n'importe quel ordinateur, tablette ou téléphone) | e-mail + mot de passe |

Deux comptes :
- **Papa** : rôle *Gérant* — tout l'outil (menus, courses, factures, réservations, commandes, avis, actualités, clients, offres).
- **Vous** : rôle *Super admin* — pareil, **plus** l'onglet « Compte et sauvegarde → Comptes » (créer un compte, changer le mot de passe de quelqu'un, supprimer un compte) et « Remettre une sauvegarde ».

Les données (menus, courses, factures…) sont **en ligne** : vous voyez la même chose sur tous les appareils, en même temps.
Si deux personnes modifient en même temps, les modifications sont fusionnées (une facture ajoutée de chaque côté = les deux sont gardées).
Sans connexion internet, la saisie continue et s'envoie dès que la connexion revient (indicateur en haut à droite).

> Le domaine du restaurant est `restaurant-lexpress97110.fr` (acheté chez OVH).

---

## Étape 1 — Supabase : le projet « sites-clients » et l'espace du restaurant (25 minutes)

Toutes les données du restaurant sont rangées dans un espace à part de la base, nommé **`lexpress`**.
Le mode opératoire détaillé, étape par étape, est aussi fourni à part : **Mode opératoire – configuration**.

### Créer le projet (une seule fois)

1. **supabase.com** → se connecter (avec GitHub, c'est le plus simple).
2. Si l'ancien projet en pause **beatrice971pro-art's Project** ne contient rien d'utile : l'ouvrir → *Restore* si demandé →
   **Project Settings → General → Delete project** (définitif). Ne pas toucher au projet de l'église.
3. **New project** : nom **`sites-clients`**, un mot de passe de base de données (à garder), région **West EU (Paris)** → *Create*.
4. **Authentication → URL Configuration** : *Site URL* = `https://restaurant-lexpress97110.fr`.
   Dans *Redirect URLs*, ajouter `https://restaurant-lexpress97110.fr/**`.
5. **Authentication → Sign In / Providers** : **Allow new users to sign up** → **désactivé**
   (les comptes de l'outil sont créés par vous, personne ne s'inscrit seul).

### Créer l'espace du restaurant

6. **SQL Editor** → *New query* → coller **tout** le contenu de `supabase.sql` → **Run** (doit finir par *Success*).
   Cela crée l'espace `lexpress` et toutes ses tables. On peut le relancer après une mise à jour : rien n'est effacé.
7. **Rendre l'espace visible pour le site** : **Project Settings → Data API** (ou *Integrations → Data API → Settings*) →
   *Exposed schemas* : ajouter **`lexpress`** (garder `public` et `graphql_public`) → *Save*.
   **Sans cette étape, le site et l'outil affichent une erreur.**
8. **Authentication → Users → Add user → Create new user**, deux fois (cocher *Auto Confirm User*) :
   - votre e-mail + un mot de passe solide ;
   - l'e-mail de papa + un mot de passe simple à retenir (au moins 8 caractères).
9. Donner l'accès au restaurant : **SQL Editor** → *New query* → coller (en mettant les vrais e-mails) → **Run** :
   ```sql
   insert into lexpress.profils (user_id, nom, role)
     select id, 'Béatrice', 'admin'  from auth.users where email = 'VOTRE-EMAIL'
   union all
     select id, 'Papa',     'gerant' from auth.users where email = 'EMAIL-DE-PAPA'
   on conflict (user_id) do update set nom = excluded.nom, role = excluded.role;
   ```
   Ensuite, les autres comptes se créent depuis l'outil (Compte et sauvegarde → Comptes).
10. **Project Settings → API Keys** (onglet *Legacy API keys* s'il existe) : copier la clé **anon public** ;
    **Project Settings → Data API** : copier la **Project URL**. Sur GitHub, ouvrir `config.js` → crayon (*Edit*) → remplir → *Commit changes* :
    ```js
    supabaseUrl: "https://xxxxxxxx.supabase.co",
    supabaseKey: "eyJhbGciOi...",
    schema: "lexpress",          // déjà rempli : ne pas changer
    ```
    Cette clé est faite pour être publique : la sécurité vient des règles de `supabase.sql`.
    **Ne mettez jamais** la clé *service_role* dans `config.js` ou sur GitHub.

Dans `config.js`, compléter aussi les **horaires**, les **heures de réservation** et le lien **Facebook**.

---

## Étape 2 — GitHub (le site en ligne, 10 minutes)

Le dépôt `restaurant-lexpress` est déjà créé et **contient déjà tous les fichiers** (dossier envoyé sur la branche `main`).

1. Vérifier sur la page du dépôt que l'on voit `index.html`, `gestion.html`, `config.js`, les dossiers `assets`, `lib`, `supabase`, `.github`.
   *(Si un jour il faut renvoyer le dossier à la main : **Add file → Upload files** → glisser **le contenu** du dossier `lexpress`, ou utiliser **GitHub Desktop**.)*
2. Le dépôt doit être **Public** pour GitHub Pages gratuit (*Settings → General → Danger Zone → Change visibility*).
   Aucun secret n'y est : seule la clé *anon public* de Supabase, faite pour être publique.
3. **Settings → Pages** : *Source* = **Deploy from a branch**, *Branch* = **main**, dossier **/ (root)** → *Save*.
   Après 1 à 2 minutes, le site est visible à `https://VOTRE-COMPTE.github.io/restaurant-lexpress/` : vérifiez qu'il s'affiche.

**Mettre à jour le site plus tard** : modifier le fichier sur GitHub (icône crayon) ou renvoyer les fichiers (*Upload files*) → le site se met à jour tout seul en 1 à 2 minutes.

---

## Étape 3 — Nom de domaine OVH (15 minutes + attente)

1. Le domaine `restaurant-lexpress97110.fr` est acheté chez OVH ✓ (pas besoin d'hébergement OVH).
2. **Sécuriser le domaine côté GitHub** (recommandé) : sur GitHub, photo de profil → **Settings → Pages → Add a domain** → taper le domaine →
   GitHub affiche un enregistrement **TXT** (`_github-pages-challenge-VOTRE-COMPTE`) à ajouter chez OVH (point 3), puis *Verify*.
3. Chez OVH : **Web Cloud → Noms de domaine → votre domaine → Zone DNS** :
   - **supprimer** les enregistrements **A** et **AAAA** existants du domaine nu (ils pointent vers la page d'attente OVH) et l'entrée `www` existante ;
   - **ajouter 4 enregistrements A** (sous-domaine vide) :
     `185.199.108.153` · `185.199.109.153` · `185.199.110.153` · `185.199.111.153`
   - (facultatif) **4 enregistrements AAAA** : `2606:50c0:8000::153` · `2606:50c0:8001::153` · `2606:50c0:8002::153` · `2606:50c0:8003::153`
   - **ajouter 1 enregistrement CNAME** : sous-domaine `www` → cible `VOTRE-COMPTE.github.io.` (avec le point final)
   - le cas échéant, l'enregistrement **TXT** du point 2.
4. Sur GitHub, dans le dépôt : **Settings → Pages → Custom domain** = `restaurant-lexpress97110.fr` → *Save*
   (le fichier `CNAME` avec ce domaine est déjà dans le dépôt : ne pas le supprimer).
5. Attendre que le contrôle DNS soit vert (de quelques minutes à 24 h), puis cocher **Enforce HTTPS**.
6. Dans Supabase, vérifier *Authentication → URL Configuration → Site URL* = `https://restaurant-lexpress97110.fr`.

Le site : `https://restaurant-lexpress97110.fr` — l'outil : `https://restaurant-lexpress97110.fr/gestion.html`
(à mettre en favori / sur l'écran d'accueil de la tablette de papa : dans le navigateur, *Partager → Sur l'écran d'accueil*).

---

## Étape 4 — Fonction « lexpress-comptes » (10 minutes)

Cette petite fonction serveur permet au super admin de créer des comptes et de changer les mots de passe depuis l'outil
(Compte et sauvegarde → Comptes). Sans elle, tout le reste marche ; les comptes se gèrent alors dans Supabase (*Authentication → Users*, puis l'accès avec la requête du point 9 de l'étape 1).

Pour l'installer, au choix :
- **Automatique avec GitHub** : Supabase → photo de profil → *Account → Access Tokens → Generate new token* ;
  GitHub → dépôt → *Settings → Secrets and variables → Actions → New repository secret* :
  `SUPABASE_ACCESS_TOKEN` (le jeton) et `SUPABASE_PROJECT_ID` (*Project Settings → General → Project ID*).
  Puis onglet **Actions** → « Fonctions Supabase » → **Run workflow**. Les fois suivantes, c'est automatique.
- **Ou à la main** avec l'outil Supabase (https://supabase.com/docs/guides/cli), dans le dossier :
  ```bash
  supabase login
  supabase link --project-ref VOTRE-PROJECT-ID
  supabase functions deploy lexpress-comptes --no-verify-jwt
  ```
  (*--no-verify-jwt* est voulu : la fonction vérifie elle-même que c'est le super admin du restaurant qui l'appelle.)

Cette fonction ne voit **que** les personnes qui ont accès au restaurant. « Retirer l'accès » enlève l'accès à l'outil.
Pour ajouter quelqu'un qui a déjà un identifiant dans le projet, indiquer son e-mail et laisser le mot de passe vide : il garde le sien.

---

## Étape 4 bis — Alerte par e-mail à chaque commande, réservation ou demande d'inscription (15 minutes)

À chaque **commande**, **réservation** ou **demande d'inscription au club** faite sur le site, un e-mail part vers les adresses
choisies (le client ne le reçoit pas). C'est la fonction « lexpress-notifier », envoyée par la boîte Gmail du restaurant.

1. **Supabase → SQL Editor** : coller tout le fichier `supabase.sql` → *Run* (sans risque, même s'il a déjà été lancé :
   il ajoute seulement ce qui manque — colonnes « notifie », « debut », « fin », réglage interne et déclencheur).
2. **Mot de passe d'application Gmail** (sur le compte Gmail qui enverra les alertes, par ex. restaurant.lexpress97110@gmail.com) :
   *Gérer votre compte Google → Sécurité → Validation en deux étapes* (à activer si ce n'est pas fait),
   puis rechercher **« Mots de passe des applications »** → nom « Site L'Express » → *Créer* → noter les **16 lettres**.
3. **Supabase → Edge Functions → Secrets** (ou *Project Settings → Edge Functions*) → ajouter :
   - `GMAIL_USER` = l'adresse Gmail de l'étape 2 ;
   - `GMAIL_APP_PASSWORD` = les 16 lettres (les espaces ne gênent pas) ;
   - `NOTIF_DESTINATAIRES` = les adresses qui reçoivent les alertes, séparées par des virgules.
   Ces adresses et ce mot de passe restent **uniquement** dans Supabase (jamais dans GitHub ni dans `config.js`).
4. **GitHub → Actions → « Fonctions Supabase » → Run workflow** (installe « lexpress-notifier » à côté de « lexpress-comptes »).
   Si l'action échoue avec une erreur d'accès, le jeton Supabase a expiré : en recréer un (étape 4) et remplacer le secret `SUPABASE_ACCESS_TOKEN`.
5. Essai : faire une réservation sur le site → l'e-mail arrive en moins d'une minute (regarder aussi dans « Spam » la première fois).

Si la fonction n'est pas installée ou que Gmail refuse, **rien n'est bloqué** : la demande arrive quand même dans l'outil.
En plus, l'outil ouvert (ordinateur ou tablette du restaurant) regarde toutes les minutes s'il y a du nouveau et affiche le nombre
sur l'onglet **Site internet** et dans le titre de l'onglet du navigateur, par exemple « (2) Restaurant L'Express — Gestion ».

**WhatsApp** : aucun réglage. Le numéro est dans `config.js` (`whatsapp`) ; les boutons « Commander par WhatsApp » et
« Réserver par WhatsApp » ouvrent WhatsApp chez le client avec un message déjà rempli, envoyé à ce numéro. Laisser vide pour masquer les boutons.

---

## Étape 5 — Premier lancement

1. Ouvrir `https://restaurant-lexpress97110.fr/gestion.html` sur l'ordinateur de papa, se connecter avec **son** compte.
   S'il avait déjà saisi des menus/factures sur cet ordinateur en mode démonstration, ils sont **envoyés automatiquement** en ligne.
2. Ouvrir la même adresse chez vous et vous connecter avec **votre** compte : vous voyez les mêmes données ; l'onglet
   **Compte et sauvegarde** affiche en plus la liste des comptes.
3. Chacun peut changer son mot de passe (Compte et sauvegarde → Mon compte). Si papa l'oublie : vous lui en donnez un nouveau
   (Comptes → « Nouveau mot de passe »).

Bon à savoir : un projet Supabase gratuit se met en pause après 7 jours **sans aucune visite** ; avec le site visité chaque jour, cela n'arrive pas.
S'il est en pause : supabase.com → le projet → *Restore*.

---

## Comment ça marche au quotidien

- **Menus** : choisir le jour, remplir les 3 menus (les plats déjà écrits sont proposés automatiquement), puis
  - « Imprimer ce jour », « Imprimer plusieurs jours » ou « Affiche de la semaine » (une page pour la vitrine) ;
  - « Fichier Word » : le modèle Word habituel, rempli ;
  - Style « Modèle habituel » ou « Affiche couleur » ;
  - **« Publier sur le site »** : le menu de la semaine apparaît immédiatement sur le site.
- **Achats** :
  - **Achats sur le marché** : la liste habituelle, on écrit quantité et prix, le total se fait seul. Le bouton ✕ supprime une ligne, « + Ajouter une ligne » en crée une. **« Enregistrer le bon »** le range dans « Bons enregistrés » (et propose de l'ajouter aux factures du mois). Depuis « Bons enregistrés » : Ouvrir, Imprimer, Excel ou supprimer. « Imprimer une liste vierge » pour le marché.
  - **Approvisionnement** : la semaine du lundi au samedi ; pour chaque jour, les plats prévus (repris des menus) et les lignes à remplir (produit et quantité, « + Ajouter une ligne » si besoin). « Imprimer menu + approvisionnement » donne la feuille habituelle « Menu de la semaine » (format paysage) ; « Feuille vierge à remplir » la donne vide.
- **Factures reçues** (fournisseurs) : « Saisir une facture » (fournisseur écrit librement, montant TTC, la TVA de 8,5 % est calculée) ; « Factures enregistrées » montre toutes les factures du mois, avec modification et suppression. En fin de mois : « Excel pour le comptable » ou « Imprimer le relevé du mois » (PDF).
- **Factures et courriers** :
  - **Factures clients** (factures que le restaurant fait à un client : repas de groupe, traiteur, mairie…) : nom et adresse du client, lignes (quantité, prix TTC ou HT, TVA 8,5 % / 2,1 % / 0 %), le total se calcule seul.
    « Enregistrer la facture » lui donne le **numéro suivant** (2026-001, 2026-002…). « Aperçu et impression » → imprimer ou PDF. Dans la liste : cocher « payée », Ouvrir, Imprimer, Copier (refaire la même facture pour un autre jour), Excel de l'année pour le comptable.
    **À faire une fois** : en bas de la page, remplir SIRET, forme de l'entreprise, n° de TVA, IBAN (mentions obligatoires). Faire valider le modèle et les taux de TVA par le comptable.
  - **Courriers** : avec l'en-tête du restaurant, avec l'adresse en texte simple, ou sans en-tête ; destinataire, objet, texte, signature. Enregistrer, imprimer (PDF) ou « Fichier Word » pour le retoucher.
- **Site internet** : réservations (Confirmer / Annuler), commandes à emporter (Prête / Retirée), avis (Publier / Supprimer), **actualités** (titre, texte, photo facultative → page d'accueil du site ; « Activée » ou non, **début** « Tout de suite » ou à une date, **fin** « Jamais » ou à une date : on peut les préparer à l'avance ; dans la liste : programmée / en ligne / terminée / désactivée, avec Modifier, Activer / Désactiver), **boissons** (catégories et boissons, détail et prix facultatifs ; « Publier la carte sur le site » l'affiche sous le menu de la semaine, « Retirer la carte du site » la cache), **clients** (accepter les demandes, ajouter au comptoir, Excel, Désinscrire). **Offres** : écrire l'objet et le message, puis « Préparer l'e-mail dans Gmail » (s'ouvre dans la boîte Gmail du restaurant, clients en copie cachée : vérifier puis Envoyer) ; pour les SMS, « Copier les numéros de portable » et « Copier le message », puis envoi groupé depuis le téléphone du restaurant. Si un client répond STOP : « Désinscrire ».
- **Compte et sauvegarde** : changer son mot de passe ; télécharger une copie de sécurité (conseillé une fois par mois) ; pour le super admin : comptes et restauration.
- **Historique** (super admin seulement, en bas de « Compte et sauvegarde ») : qui s'est connecté (et quand, avec quel appareil : iPhone, PC…), les connexions refusées (mauvais mot de passe sur un compte du restaurant), et qui a ajouté, modifié, supprimé ou publié quoi (menus, achats, factures, courriers, réservations, commandes, avis, actualités, clients, offres, carte des boissons, comptes). Filtres par période, personne, type et recherche ; « Excel de l'historique ». C'est la base de données qui écrit l'historique : personne ne peut le modifier ni l'effacer depuis l'outil. Gardé 1 an. Les demandes envoyées par les clients depuis le site n'y figurent pas (elles sont déjà dans leurs listes). **Pour l'activer : relancer `supabase.sql` dans Supabase (SQL Editor).**

## Essayer sans rien installer

Tant que `supabaseUrl` est vide dans `config.js`, tout fonctionne en **mode démonstration** sur un seul ordinateur
(double-clic sur `gestion.html` et `index.html`) : pas de connexion, rien n'est envoyé, les données restent dans le navigateur.
