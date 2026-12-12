-- ============================================================
-- Restaurant L'Express — base de données du site et de l'outil de gestion
-- À coller dans Supabase > SQL Editor > New query > Run.
-- Peut être relancé sans risque (après une mise à jour) : rien n'est effacé.
--
-- Tout est rangé dans l'espace (schéma) « lexpress », séparé des autres sites
-- hébergés dans le même projet Supabase (ex. Women Business dans « wb »).
-- Ensuite : Project Settings > Data API > Exposed schemas > ajouter « lexpress ».
-- ============================================================

create schema if not exists lexpress;
grant usage on schema lexpress to anon, authenticated, service_role;
alter default privileges in schema lexpress grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema lexpress grant all on functions to anon, authenticated, service_role;
alter default privileges in schema lexpress grant all on sequences to anon, authenticated, service_role;
set search_path = lexpress, public;

-- ---------- Comptes de l'outil : qui a le droit d'entrer, et avec quel rôle ----------
--   admin  = super administrateur (gère les comptes, peut restaurer une sauvegarde)
--   gerant = utilisation normale de l'outil
create table if not exists lexpress.profils (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nom text not null default '',
  role text not null default 'gerant' check (role in ('admin','gerant'))
);
alter table lexpress.profils enable row level security;

create or replace function lexpress.est_membre() returns boolean
  language sql stable security definer set search_path = lexpress, public
  as $$ select exists (select 1 from lexpress.profils where user_id = auth.uid()) $$;
create or replace function lexpress.est_admin() returns boolean
  language sql stable security definer set search_path = lexpress, public
  as $$ select exists (select 1 from lexpress.profils where user_id = auth.uid() and role = 'admin') $$;

drop policy if exists "profil lecture" on lexpress.profils;
create policy "profil lecture" on lexpress.profils for select to authenticated using (user_id = auth.uid() or lexpress.est_admin());

-- ---------- Données de l'outil (menus, courses, factures, réglages), partagées entre les comptes ----------
create table if not exists lexpress.gestion (
  cle text primary key,                 -- menus | achats | factures | reglages
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table lexpress.gestion enable row level security;
drop policy if exists "gestion lecture" on lexpress.gestion;
create policy "gestion lecture" on lexpress.gestion for select to authenticated using (lexpress.est_membre());
drop policy if exists "gestion ajout" on lexpress.gestion;
create policy "gestion ajout"   on lexpress.gestion for insert to authenticated with check (lexpress.est_membre());
drop policy if exists "gestion modif" on lexpress.gestion;
create policy "gestion modif"   on lexpress.gestion for update to authenticated using (lexpress.est_membre());

-- Menu de la semaine publié (une seule ligne, id = 1)
create table if not exists lexpress.menu_publie (
  id int primary key default 1,
  data jsonb not null,
  updated_at timestamptz default now()
);

create table if not exists lexpress.reservations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  nom text not null check (char_length(nom) between 1 and 80),
  tel text not null check (char_length(tel) between 6 and 30),
  email text check (char_length(email) <= 120),
  date date not null,
  heure text not null check (char_length(heure) <= 10),
  couverts int not null check (couverts between 1 and 40),
  message text check (char_length(message) <= 500),
  statut text not null default 'nouvelle'
);

create table if not exists lexpress.commandes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  nom text not null check (char_length(nom) between 1 and 80),
  tel text not null check (char_length(tel) between 6 and 30),
  jour text not null check (char_length(jour) <= 60),
  heure text not null check (char_length(heure) <= 10),
  lignes jsonb not null,
  total numeric(8,2) not null check (total >= 0 and total < 2000),
  message text check (char_length(message) <= 500),
  statut text not null default 'nouvelle'
);

create table if not exists lexpress.avis (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  nom text not null check (char_length(nom) between 1 and 60),
  note int not null check (note between 1 and 5),
  texte text not null check (char_length(texte) between 3 and 1000),
  approuve boolean not null default false
);

create table if not exists lexpress.actualites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  titre text not null check (char_length(titre) between 1 and 100),
  texte text not null check (char_length(texte) between 1 and 1500),
  image text check (char_length(image) < 600000),
  publie boolean not null default true
);

alter table lexpress.menu_publie  enable row level security;
alter table lexpress.actualites   enable row level security;
alter table lexpress.reservations enable row level security;
alter table lexpress.commandes    enable row level security;
alter table lexpress.avis         enable row level security;

-- Tout le monde lit le menu ; seul le gérant connecté le publie
drop policy if exists "menu lisible" on lexpress.menu_publie;
create policy "menu lisible"  on lexpress.menu_publie for select using (true);
drop policy if exists "menu gerant i" on lexpress.menu_publie;
create policy "menu gerant i" on lexpress.menu_publie for insert to authenticated with check (lexpress.est_membre());
drop policy if exists "menu gerant u" on lexpress.menu_publie;
create policy "menu gerant u" on lexpress.menu_publie for update to authenticated using (lexpress.est_membre());

-- Les clients envoient réservations / commandes ; seul le gérant les voit et les traite
drop policy if exists "resa envoi" on lexpress.reservations;
create policy "resa envoi"   on lexpress.reservations for insert to anon, authenticated with check (statut = 'nouvelle');
drop policy if exists "resa gerant" on lexpress.reservations;
create policy "resa gerant"  on lexpress.reservations for select to authenticated using (lexpress.est_membre());
drop policy if exists "resa gerant u" on lexpress.reservations;
create policy "resa gerant u" on lexpress.reservations for update to authenticated using (lexpress.est_membre());
drop policy if exists "resa gerant d" on lexpress.reservations;
create policy "resa gerant d" on lexpress.reservations for delete to authenticated using (lexpress.est_membre());

drop policy if exists "cmd envoi" on lexpress.commandes;
create policy "cmd envoi"    on lexpress.commandes for insert to anon, authenticated with check (statut = 'nouvelle');
drop policy if exists "cmd gerant" on lexpress.commandes;
create policy "cmd gerant"   on lexpress.commandes for select to authenticated using (lexpress.est_membre());
drop policy if exists "cmd gerant u" on lexpress.commandes;
create policy "cmd gerant u" on lexpress.commandes for update to authenticated using (lexpress.est_membre());
drop policy if exists "cmd gerant d" on lexpress.commandes;
create policy "cmd gerant d" on lexpress.commandes for delete to authenticated using (lexpress.est_membre());

-- Avis : publiés seulement après validation par le gérant
drop policy if exists "avis envoi" on lexpress.avis;
create policy "avis envoi"     on lexpress.avis for insert to anon, authenticated with check (approuve = false);
drop policy if exists "avis publics" on lexpress.avis;
create policy "avis publics"   on lexpress.avis for select using (approuve = true);
drop policy if exists "avis gerant" on lexpress.avis;
create policy "avis gerant"    on lexpress.avis for select to authenticated using (lexpress.est_membre());
drop policy if exists "avis gerant u" on lexpress.avis;
create policy "avis gerant u"  on lexpress.avis for update to authenticated using (lexpress.est_membre());
drop policy if exists "avis gerant d" on lexpress.avis;
create policy "avis gerant d"  on lexpress.avis for delete to authenticated using (lexpress.est_membre());

-- Actualités : tout le monde lit celles qui sont en ligne ; seul le gérant écrit
drop policy if exists "actu publiques" on lexpress.actualites;
-- programmation : début (vide = tout de suite) et fin (vide = jamais)
alter table lexpress.actualites add column if not exists debut timestamptz;
alter table lexpress.actualites add column if not exists fin timestamptz;
create policy "actu publiques" on lexpress.actualites for select
  using (publie = true and (debut is null or debut <= now()) and (fin is null or fin > now()));
drop policy if exists "actu gerant" on lexpress.actualites;
create policy "actu gerant"    on lexpress.actualites for select to authenticated using (lexpress.est_membre());
drop policy if exists "actu gerant i" on lexpress.actualites;
create policy "actu gerant i"  on lexpress.actualites for insert to authenticated with check (lexpress.est_membre());
drop policy if exists "actu gerant u" on lexpress.actualites;
create policy "actu gerant u"  on lexpress.actualites for update to authenticated using (lexpress.est_membre());
drop policy if exists "actu gerant d" on lexpress.actualites;
create policy "actu gerant d"  on lexpress.actualites for delete to authenticated using (lexpress.est_membre());

-- ============ Base clients (inscription depuis le site, offres envoyées depuis l'outil) ============
create table if not exists lexpress.clients (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  prenom text not null check (char_length(prenom) between 1 and 60),
  nom text not null check (char_length(nom) between 1 and 60),
  naissance date,
  tel text check (char_length(tel) <= 30),
  email text check (char_length(email) <= 120),
  consentement boolean not null default false,
  statut text not null default 'nouvelle',      -- nouvelle (demande) | membre
  abonne boolean not null default true,         -- false = s'est désinscrit
  token uuid not null unique default gen_random_uuid(),  -- identifiant interne
  check (coalesce(tel,'') <> '' or coalesce(email,'') <> '')
);
alter table lexpress.clients enable row level security;
-- Depuis le site : on peut seulement DEMANDER à s'inscrire (personne ne peut lire la liste)
drop policy if exists "client demande" on lexpress.clients;
create policy "client demande" on lexpress.clients for insert to anon
  with check (statut = 'nouvelle' and abonne = true and consentement = true);
drop policy if exists "client gerant s" on lexpress.clients;
create policy "client gerant s" on lexpress.clients for select to authenticated using (lexpress.est_membre());
drop policy if exists "client gerant i" on lexpress.clients;
create policy "client gerant i" on lexpress.clients for insert to authenticated with check (lexpress.est_membre());
drop policy if exists "client gerant u" on lexpress.clients;
create policy "client gerant u" on lexpress.clients for update to authenticated using (lexpress.est_membre());
drop policy if exists "client gerant d" on lexpress.clients;
create policy "client gerant d" on lexpress.clients for delete to authenticated using (lexpress.est_membre());

-- Historique des offres envoyées (noté depuis l'outil de gestion)
create table if not exists lexpress.offres (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  sujet text, message text, cible text,
  nb_email int default 0, nb_sms int default 0
);
alter table lexpress.offres enable row level security;
drop policy if exists "offres gerant" on lexpress.offres;
create policy "offres gerant" on lexpress.offres for select to authenticated using (lexpress.est_membre());
drop policy if exists "offres gerant i" on lexpress.offres;
create policy "offres gerant i" on lexpress.offres for insert to authenticated with check (lexpress.est_membre());

-- ============ Alerte par e-mail à chaque réservation, commande ou demande d'inscription ============
-- La fonction « lexpress-notifier » envoie l'e-mail (voir le mode opératoire, étape G).
-- Si elle n'est pas installée, rien ne bloque : les demandes arrivent quand même dans l'outil.
alter table lexpress.reservations add column if not exists notifie boolean not null default false;
alter table lexpress.commandes    add column if not exists notifie boolean not null default false;
alter table lexpress.clients      add column if not exists notifie boolean not null default false;

-- Réglages internes (jamais lisibles depuis le site)
create table if not exists lexpress.parametres (cle text primary key, valeur text);
alter table lexpress.parametres enable row level security;
insert into lexpress.parametres (cle, valeur)
  values ('notifier_url', 'https://oyrheihunysjkfgtisle.supabase.co/functions/v1/lexpress-notifier')
  on conflict (cle) do nothing;

create extension if not exists pg_net with schema extensions;

create or replace function lexpress.alerter() returns trigger
  language plpgsql security definer set search_path = lexpress, public as $$
declare u text;
begin
  select valeur into u from lexpress.parametres where cle = 'notifier_url';
  if coalesce(u, '') <> '' then
    perform net.http_post(url := u,
      body := jsonb_build_object('table', tg_table_name, 'id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  return new;   -- une alerte ratée ne doit jamais empêcher la demande d'arriver
end $$;

drop trigger if exists alerte on lexpress.reservations;
create trigger alerte after insert on lexpress.reservations for each row execute function lexpress.alerter();
drop trigger if exists alerte on lexpress.commandes;
create trigger alerte after insert on lexpress.commandes for each row execute function lexpress.alerter();
drop trigger if exists alerte on lexpress.clients;
create trigger alerte after insert on lexpress.clients for each row when (new.statut = 'nouvelle') execute function lexpress.alerter();

-- ---------- Droits d'accès à l'espace « lexpress » (les règles RLS ci-dessus décident qui voit quoi) ----------
grant all on all tables    in schema lexpress to anon, authenticated, service_role;
grant all on all sequences in schema lexpress to anon, authenticated, service_role;
grant execute on all functions in schema lexpress to anon, authenticated, service_role;
