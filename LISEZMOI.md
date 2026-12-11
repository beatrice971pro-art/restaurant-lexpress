# Restaurant L'Express — mise en ligne et utilisation

## Ce qu'il y a dans le dossier

| Fichier | À quoi il sert |
|---|---|
| `index.html` | **Le site internet** : Accueil, Menu de la semaine, Commander, Réserver, Avis, Club clients, Nous trouver |
| `gestion.html` | **L'outil de gestion** : menus, courses du marché, factures reçues, factures clients et courriers, écrit à la main → texte, site internet, clients, comptes |
| `config.js` | Le seul fichier à modifier : adresse, horaires, connexion à Supabase |
| `supabase.sql` | La base de données : à coller dans Supabase (on peut le relancer après chaque mise à jour) |
| `supabase/functions/` | Les 4 fonctions serveur : `notifier` (e-mail + SMS au restaurant), `offre` (offres aux clients), `comptes` (gestion des comptes), `transcrire` (photo d'un écrit à la main → texte) |
| `.github/workflows/` | Mise à jour automatique des fonctions Supabase depuis GitHub (facultatif) |
| `assets/`, `lib/`, `store.js` | Ne pas toucher (images, modèle Word, programmes) |

## Qui accède à quoi

| | Adresse | Accès |
|---|---|---|
| **Le site** | `https://restaurant-lexpress.fr` | public, sans code |
| **L'outil** | `https://restaurant-lexpress.fr/gestion.html` (depuis n'importe quel ordinateur, tablette ou téléphone) | e-mail + mot de passe |

Deux comptes :
- **Papa** : rôle *Gérant* — tout l'outil (menus, courses, factures, réservations, commandes, avis, actualités, clients, offres).
- **Vous** : rôle *Super admin* — pareil, **plus** l'onglet « Compte et sauvegarde → Comptes » (créer un compte, changer le mot de passe de quelqu'un, supprimer un compte) et « Remettre une sauvegarde ».

Les données (menus, courses, factures…) sont **en ligne** : vous voyez la même chose sur tous les appareils, en même temps.
Si deux personnes modifient en même temps, les modifications sont fusionnées (une facture ajoutée de chaque côté = les deux sont gardées).
Sans connexion internet, la saisie continue et s'envoie dès que la connexion revient (indicateur en haut à droite).

> Le domaine `restaurant-lexpress.fr` est pris comme exemple : remplacez-le partout par celui que vous achetez.

---

## Étape 1 — Supabase (base de données, 20 minutes)

1. **supabase.com** → *Start your project* → se connecter (avec GitHub, c'est le plus simple).
2. *New project* : nom `restaurant-lexpress`, un mot de passe de base de données (à garder), région **West EU (Paris)** → *Create*.
3. **SQL Editor** → *New query* → coller tout le contenu de `supabase.sql` → **Run** (doit finir par *Success*).
4. **Authentication → Sign In / Providers** : désactiver **Allow new users to sign up** (personne ne pourra se créer un compte seul).
5. **Authentication → URL Configuration** : *Site URL* = `https://restaurant-lexpress.fr`.
6. **Authentication → Users → Add user → Create new user**, deux fois (cocher *Auto Confirm User*) :
   - votre e-mail + un mot de passe solide ;
   - l'e-mail de papa + un mot de passe simple à retenir (au moins 8 caractères).
7. Donner les rôles : **SQL Editor** → *New query* → coller (en mettant les vrais e-mails) → **Run** :
   ```sql
   insert into profils (user_id, nom, role)
     select id, 'Béatrice', 'admin'  from auth.users where email = 'VOTRE-EMAIL'
   union all
     select id, 'Papa',     'gerant' from auth.users where email = 'EMAIL-DE-PAPA'
   on conflict (user_id) do update set nom = excluded.nom, role = excluded.role;
   ```
   Ensuite, les autres comptes se créent directement depuis l'outil (Compte et sauvegarde → Comptes).
8. **Project Settings → API** (ou *Data API*) : copier **Project URL** et la clé **anon public**, et les coller dans `config.js` :
   ```js
   supabaseUrl: "https://xxxxxxxx.supabase.co",
   supabaseKey: "eyJhbGciOi...",
   ```
   Cette clé est faite pour être publique : la sécurité vient des règles de `supabase.sql`.
   **Ne mettez jamais** la clé *service_role* ni la clé Brevo dans `config.js` ou sur GitHub.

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

1. Acheter le domaine sur **ovhcloud.com** (ex. `restaurant-lexpress.fr`). Pas besoin d'hébergement OVH.
2. **Sécuriser le domaine côté GitHub** (recommandé) : sur GitHub, photo de profil → **Settings → Pages → Add a domain** → taper le domaine →
   GitHub affiche un enregistrement **TXT** (`_github-pages-challenge-VOTRE-COMPTE`) à ajouter chez OVH (point 3), puis *Verify*.
3. Chez OVH : **Web Cloud → Noms de domaine → votre domaine → Zone DNS** :
   - **supprimer** les enregistrements **A** et **AAAA** existants du domaine nu (ils pointent vers la page d'attente OVH) et l'entrée `www` existante ;
   - **ajouter 4 enregistrements A** (sous-domaine vide) :
     `185.199.108.153` · `185.199.109.153` · `185.199.110.153` · `185.199.111.153`
   - (facultatif) **4 enregistrements AAAA** : `2606:50c0:8000::153` · `2606:50c0:8001::153` · `2606:50c0:8002::153` · `2606:50c0:8003::153`
   - **ajouter 1 enregistrement CNAME** : sous-domaine `www` → cible `VOTRE-COMPTE.github.io.` (avec le point final)
   - le cas échéant, l'enregistrement **TXT** du point 2.
4. Sur GitHub, dans le dépôt : **Settings → Pages → Custom domain** = `restaurant-lexpress.fr` → *Save*
   (GitHub ajoute un fichier `CNAME` dans le dépôt : c'est normal, ne pas le supprimer).
5. Attendre que le contrôle DNS soit vert (de quelques minutes à 24 h), puis cocher **Enforce HTTPS**.
6. Dans Supabase, vérifier *Authentication → URL Configuration → Site URL* = `https://restaurant-lexpress.fr`.

Le site : `https://restaurant-lexpress.fr` — l'outil : `https://restaurant-lexpress.fr/gestion.html`
(à mettre en favori / sur l'écran d'accueil de la tablette de papa : dans le navigateur, *Partager → Sur l'écran d'accueil*).

---

## Étape 4 — E-mails et SMS (Brevo) et fonctions Supabase (30 minutes)

Ce qui sera envoyé :
- au restaurant, à chaque **réservation / commande** : un e-mail sur `restaurant.lexpress97110@gmail.com` **et** un SMS au **0690 48 94 43** ;
- au restaurant, à chaque **avis** ou **demande d'inscription client** : un e-mail ;
- aux **clients inscrits**, quand vous envoyez une **offre** depuis l'outil : un e-mail (et un SMS si coché), avec un lien de désinscription.

**Brevo** (service français) : e-mails gratuits (300 par jour), SMS payants à l'unité (quelques centimes, crédits achetés d'avance).

1. Créer un compte sur **brevo.com**.
2. **Authentifier le domaine** (indispensable pour que les e-mails n'arrivent pas en spam) : Brevo → *Expéditeurs, domaines et IP dédiées → Domaines → Ajouter un domaine* →
   Brevo affiche des enregistrements (TXT « brevo-code », DKIM, DMARC) à ajouter dans la **Zone DNS OVH** → revenir dans Brevo → *Vérifier*.
   Puis *Expéditeurs → Ajouter* : par exemple `contact@restaurant-lexpress.fr` (nom : Restaurant L'Express).
   Les réponses des clients arriveront sur la boîte Gmail du restaurant.
3. SMS : Brevo → *Campagnes → SMS* → acheter un petit pack de crédits.
4. Brevo → *SMTP & API → Clés API → Générer une nouvelle clé* : la copier (elle reste **secrète**).
5. Dans Supabase : **Edge Functions → Secrets** (ou *Project Settings → Edge Functions*) → ajouter :

   | Nom | Valeur |
   |---|---|
   | `BREVO_API_KEY` | la clé Brevo |
   | `NOTIF_EMAIL` | `restaurant.lexpress97110@gmail.com` |
   | `NOTIF_SENDER_EMAIL` | `contact@restaurant-lexpress.fr` (l'expéditeur validé dans Brevo) |
   | `NOTIF_SMS` | `590690489443` |
   | `WEBHOOK_SECRET` | un mot de passe inventé (ex. 30 lettres et chiffres au hasard) |
   | `SITE_URL` | `https://restaurant-lexpress.fr` |
   | `ANTHROPIC_API_KEY` | la clé Claude (voir l'étape 4 bis) |

6. **Installer les 4 fonctions** — au choix :
   - **Automatique avec GitHub** : Supabase → photo de profil → *Account → Access Tokens → Generate new token* ;
     GitHub → dépôt → *Settings → Secrets and variables → Actions → New repository secret* :
     `SUPABASE_ACCESS_TOKEN` (le jeton) et `SUPABASE_PROJECT_ID` (*Project Settings → General → Project ID*).
     Puis onglet **Actions** → « Fonctions Supabase » → **Run workflow**. Les fois suivantes, c'est automatique.
   - **Ou à la main** avec l'outil Supabase (https://supabase.com/docs/guides/cli), dans le dossier :
     ```bash
     supabase login
     supabase link --project-ref VOTRE-PROJECT-ID
     supabase functions deploy notifier --no-verify-jwt
     supabase functions deploy offre    --no-verify-jwt
     supabase functions deploy comptes  --no-verify-jwt
     supabase functions deploy transcrire --no-verify-jwt
     ```
   (*--no-verify-jwt* est voulu : chaque fonction vérifie elle-même qui l'appelle.)
7. **Database → Webhooks** (ou *Integrations → Database Webhooks*) → *Create a new hook*, **4 fois** — tables `reservations`, `commandes`, `avis`, `clients` :
   événement **Insert** ; type **Supabase Edge Functions** → `notifier`, méthode POST ;
   *HTTP Headers* : ajouter `x-webhook-secret` = la même valeur que `WEBHOOK_SECRET`.
8. **Tester** : faire une réservation sur le site → e-mail et SMS en quelques secondes. En cas de souci :
   Supabase → *Edge Functions → notifier → Logs*.

Règles pour les offres (déjà prévues dans l'outil) : seuls les clients qui ont coché l'accord reçoivent les offres ; chaque e-mail a un lien « Se désinscrire » ;
Brevo ajoute normalement la mention STOP aux SMS publicitaires (à vérifier sur un premier SMS de test envoyé à votre propre numéro). Évitez les SMS publicitaires le dimanche, les jours fériés, avant 8 h et après 20 h.

---

## Étape 4 bis — Lecture des écrits à la main (Claude, 10 minutes)

L'onglet **Factures et courriers → Écrit à la main → texte** envoie la photo à **Claude** (l'intelligence artificielle d'Anthropic), qui renvoie le texte.
La photo n'est pas conservée par l'outil.

1. Créer un compte sur **console.anthropic.com** (c'est un compte différent de claude.ai) et ajouter un petit crédit
   (*Billing* : 5 € suffisent pour des centaines de pages ; une page coûte environ 2 à 5 centimes).
2. *API Keys → Create Key* (nom : « Restaurant L'Express »). Copier la clé (elle commence par `sk-ant-`) : elle reste **secrète**,
   elle ne va ni dans `config.js` ni sur GitHub.
3. Supabase → **Edge Functions → Secrets** → ajouter `ANTHROPIC_API_KEY` = la clé.
4. La fonction `transcrire` est installée avec les autres (étape 4, point 6).
5. Tester : photographier une page manuscrite → « Lire le texte ». En cas de souci : Supabase → *Edge Functions → transcrire → Logs*.

Conseil : fixer une limite de dépense mensuelle dans la console Anthropic (*Limits*), par exemple 10 €.

---

## Étape 5 — Premier lancement

1. Ouvrir `https://restaurant-lexpress.fr/gestion.html` sur l'ordinateur de papa, se connecter avec **son** compte.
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
- **Courses du marché** : la liste habituelle, on écrit quantité et prix, le total se fait seul. Le bouton ✕ supprime une ligne, « + Ajouter une ligne » en crée une. **« Enregistrer le bon »** le range dans « Bons enregistrés » (et propose de l'ajouter aux factures du mois). Depuis « Bons enregistrés » : Ouvrir, Imprimer, Excel ou supprimer. « Imprimer une liste vierge » pour le marché.
- **Factures reçues** (fournisseurs) : « Saisir une facture » (fournisseur écrit librement, montant TTC, la TVA de 8,5 % est calculée) ; « Factures enregistrées » montre toutes les factures du mois, avec modification et suppression. En fin de mois : « Excel pour le comptable » ou « Imprimer le relevé du mois » (PDF).
- **Factures et courriers** :
  - **Factures clients** (factures que le restaurant fait à un client : repas de groupe, traiteur, mairie…) : nom et adresse du client, lignes (quantité, prix TTC ou HT, TVA 8,5 % / 2,1 % / 0 %), le total se calcule seul.
    « Enregistrer la facture » lui donne le **numéro suivant** (2026-001, 2026-002…). « Aperçu et impression » → imprimer ou PDF. Dans la liste : cocher « payée », Ouvrir, Imprimer, Copier (refaire la même facture pour un autre jour), Excel de l'année pour le comptable.
    **À faire une fois** : en bas de la page, remplir SIRET, forme de l'entreprise, n° de TVA, IBAN (mentions obligatoires). Faire valider le modèle et les taux de TVA par le comptable.
  - **Courriers** : avec l'en-tête du restaurant, avec l'adresse en texte simple, ou sans en-tête ; destinataire, objet, texte, signature. Enregistrer, imprimer (PDF) ou « Fichier Word » pour le retoucher.
  - **Écrit à la main → texte** : photo de la page (ou plusieurs) → « Lire le texte » → relire → « En faire un courrier », « Fichier Word » ou « Copier le texte ».
- **Site internet** : réservations (Confirmer / Annuler), commandes à emporter (Prête / Retirée), avis (Publier / Supprimer), **actualités** (titre, texte, photo facultative → page d'accueil du site), **clients** (accepter les demandes, ajouter au comptoir, Excel, envoyer une offre à tous ou aux anniversaires du mois).
- **Compte et sauvegarde** : changer son mot de passe ; télécharger une copie de sécurité (conseillé une fois par mois) ; pour le super admin : comptes et restauration.

## Essayer sans rien installer

Tant que `supabaseUrl` est vide dans `config.js`, tout fonctionne en **mode démonstration** sur un seul ordinateur
(double-clic sur `gestion.html` et `index.html`) : pas de connexion, rien n'est envoyé, les données restent dans le navigateur.
