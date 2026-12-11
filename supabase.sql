-- ============================================================
-- Restaurant L'Express — base de données du site et de l'outil de gestion
-- À coller dans Supabase > SQL Editor > New query > Run.
-- Peut être relancé sans risque (après une mise à jour) : rien n'est effacé.
-- ============================================================

-- ---------- Comptes de l'outil : qui a le droit d'entrer, et avec quel rôle ----------
--   admin  = super administrateur (gère les comptes, peut restaurer une sauvegarde)
--   gerant = utilisation normale de l'outil
create table if not exists profils (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nom text not null default '',
  role text not null default 'gerant' check (role in ('admin','gerant'))
);
alter table profils enable row level security;

create or replace function public.est_membre() returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from profils where user_id = auth.uid()) $$;
create or replace function public.est_admin() returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from profils where user_id = auth.uid() and role = 'admin') $$;

drop policy if exists "profil lecture" on profils;
create policy "profil lecture" on profils for select to authenticated using (user_id = auth.uid() or est_admin());

-- ---------- Données de l'outil (menus, courses, factures, réglages), partagées entre les comptes ----------
create table if not exists gestion (
  cle text primary key,                 -- menus | achats | factures | reglages
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table gestion enable row level security;
drop policy if exists "gestion lecture" on gestion;
create policy "gestion lecture" on gestion for select to authenticated using (est_membre());
drop policy if exists "gestion ajout" on gestion;
create policy "gestion ajout"   on gestion for insert to authenticated with check (est_membre());
drop policy if exists "gestion modif" on gestion;
create policy "gestion modif"   on gestion for update to authenticated using (est_membre());

-- Menu de la semaine publié (une seule ligne, id = 1)
create table if not exists menu_publie (
  id int primary key default 1,
  data jsonb not null,
  updated_at timestamptz default now()
);

create table if not exists reservations (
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

create table if not exists commandes (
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

create table if not exists avis (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  nom text not null check (char_length(nom) between 1 and 60),
  note int not null check (note between 1 and 5),
  texte text not null check (char_length(texte) between 3 and 1000),
  approuve boolean not null default false
);

create table if not exists actualites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  titre text not null check (char_length(titre) between 1 and 100),
  texte text not null check (char_length(texte) between 1 and 1500),
  image text check (char_length(image) < 600000),
  publie boolean not null default true
);

alter table menu_publie  enable row level security;
alter table actualites   enable row level security;
alter table reservations enable row level security;
alter table commandes    enable row level security;
alter table avis         enable row level security;

-- Tout le monde lit le menu ; seul le gérant connecté le publie
drop policy if exists "menu lisible" on menu_publie;
create policy "menu lisible"  on menu_publie for select using (true);
drop policy if exists "menu gerant i" on menu_publie;
create policy "menu gerant i" on menu_publie for insert to authenticated with check (est_membre());
drop policy if exists "menu gerant u" on menu_publie;
create policy "menu gerant u" on menu_publie for update to authenticated using (est_membre());

-- Les clients envoient réservations / commandes ; seul le gérant les voit et les traite
drop policy if exists "resa envoi" on reservations;
create policy "resa envoi"   on reservations for insert to anon, authenticated with check (statut = 'nouvelle');
drop policy if exists "resa gerant" on reservations;
create policy "resa gerant"  on reservations for select to authenticated using (est_membre());
drop policy if exists "resa gerant u" on reservations;
create policy "resa gerant u" on reservations for update to authenticated using (est_membre());
drop policy if exists "resa gerant d" on reservations;
create policy "resa gerant d" on reservations for delete to authenticated using (est_membre());

drop policy if exists "cmd envoi" on commandes;
create policy "cmd envoi"    on commandes for insert to anon, authenticated with check (statut = 'nouvelle');
drop policy if exists "cmd gerant" on commandes;
create policy "cmd gerant"   on commandes for select to authenticated using (est_membre());
drop policy if exists "cmd gerant u" on commandes;
create policy "cmd gerant u" on commandes for update to authenticated using (est_membre());
drop policy if exists "cmd gerant d" on commandes;
create policy "cmd gerant d" on commandes for delete to authenticated using (est_membre());

-- Avis : publiés seulement après validation par le gérant
drop policy if exists "avis envoi" on avis;
create policy "avis envoi"     on avis for insert to anon, authenticated with check (approuve = false);
drop policy if exists "avis publics" on avis;
create policy "avis publics"   on avis for select using (approuve = true);
drop policy if exists "avis gerant" on avis;
create policy "avis gerant"    on avis for select to authenticated using (est_membre());
drop policy if exists "avis gerant u" on avis;
create policy "avis gerant u"  on avis for update to authenticated using (est_membre());
drop policy if exists "avis gerant d" on avis;
create policy "avis gerant d"  on avis for delete to authenticated using (est_membre());

-- Actualités : tout le monde lit celles qui sont en ligne ; seul le gérant écrit
drop policy if exists "actu publiques" on actualites;
create policy "actu publiques" on actualites for select using (publie = true);
drop policy if exists "actu gerant" on actualites;
create policy "actu gerant"    on actualites for select to authenticated using (est_membre());
drop policy if exists "actu gerant i" on actualites;
create policy "actu gerant i"  on actualites for insert to authenticated with check (est_membre());
drop policy if exists "actu gerant u" on actualites;
create policy "actu gerant u"  on actualites for update to authenticated using (est_membre());
drop policy if exists "actu gerant d" on actualites;
create policy "actu gerant d"  on actualites for delete to authenticated using (est_membre());

-- ============ Base clients (inscription depuis le site, offres envoyées depuis l'outil) ============
create table if not exists clients (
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
alter table clients enable row level security;
-- Depuis le site : on peut seulement DEMANDER à s'inscrire (personne ne peut lire la liste)
drop policy if exists "client demande" on clients;
create policy "client demande" on clients for insert to anon
  with check (statut = 'nouvelle' and abonne = true and consentement = true);
drop policy if exists "client gerant s" on clients;
create policy "client gerant s" on clients for select to authenticated using (est_membre());
drop policy if exists "client gerant i" on clients;
create policy "client gerant i" on clients for insert to authenticated with check (est_membre());
drop policy if exists "client gerant u" on clients;
create policy "client gerant u" on clients for update to authenticated using (est_membre());
drop policy if exists "client gerant d" on clients;
create policy "client gerant d" on clients for delete to authenticated using (est_membre());

-- Historique des offres envoyées (noté depuis l'outil de gestion)
create table if not exists offres (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  sujet text, message text, cible text,
  nb_email int default 0, nb_sms int default 0
);
alter table offres enable row level security;
drop policy if exists "offres gerant" on offres;
create policy "offres gerant" on offres for select to authenticated using (est_membre());
drop policy if exists "offres gerant i" on offres;
create policy "offres gerant i" on offres for insert to authenticated with check (est_membre());
