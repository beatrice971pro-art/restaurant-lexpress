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

-- ============================================================
-- ============ HISTORIQUE : connexions et actions (journal) ============
-- Qui s'est connecté, quand, depuis quel appareil ; qui a ajouté, modifié, supprimé ou publié quoi.
--  - Les lignes sont écrites par la base elle-même (déclencheurs), pas par l'outil : impossible d'oublier.
--  - Personne ne peut modifier ni effacer le journal depuis l'outil ou le site.
--  - Seul le super administrateur peut le lire (outil > Compte et sauvegarde > Historique).
--  - Conservation : 1 an, puis effacement automatique (RGPD).
-- ============================================================
create table if not exists lexpress.journal (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),   -- première fois
  maj_le timestamptz not null default now(),       -- dernière fois (actions répétées regroupées)
  nb int not null default 1,                        -- nombre de fois regroupées
  user_id uuid,
  qui text,
  type text not null check (type in ('connexion','action')),
  action text not null,
  objet text,
  detail text,
  appareil text
);
create index if not exists journal_date on lexpress.journal (maj_le desc);
create index if not exists journal_user on lexpress.journal (user_id, maj_le desc);
alter table lexpress.journal enable row level security;
drop policy if exists "journal admin" on lexpress.journal;
create policy "journal admin" on lexpress.journal for select to authenticated using (lexpress.est_admin());
-- (aucune règle d'ajout, de modification ni de suppression : interdit à tout le monde côté outil/site)

-- Appareil utilisé, d'après le navigateur (ex. « iPhone · Safari »)
create or replace function lexpress.appareil() returns text
  language plpgsql stable set search_path = lexpress, public as $$
declare ua text; sys text; nav text;
begin
  begin ua := coalesce(current_setting('request.headers', true)::json->>'user-agent', '');
  exception when others then ua := ''; end;
  if ua = '' then return null; end if;
  sys := case when ua ilike '%iphone%' then 'iPhone' when ua ilike '%ipad%' then 'iPad'
              when ua ilike '%android%' then 'Android' when ua ilike '%windows%' then 'PC Windows'
              when ua ilike '%macintosh%' then 'Mac' when ua ilike '%linux%' then 'Linux' else 'Autre' end;
  nav := case when ua ilike '%edg%' then 'Edge' when ua ilike '%crios%' or ua ilike '%chrome%' then 'Chrome'
              when ua ilike '%fxios%' or ua ilike '%firefox%' then 'Firefox' when ua ilike '%safari%' then 'Safari' else '' end;
  return sys || case when nav <> '' then ' · ' || nav else '' end;
end $$;

-- Nom affiché de la personne connectée
create or replace function lexpress.nom_de(u uuid) returns text
  language sql stable security definer set search_path = lexpress, public as $$
  select coalesce(nullif((select nom from lexpress.profils where user_id = u), ''), (select email from auth.users where id = u), 'inconnu') $$;

-- Écrit une ligne. Une même action répétée par la même personne dans les 15 minutes
-- (ex. saisie d'un menu, enregistrée toutes les 2 secondes) est regroupée sur une seule ligne.
create or replace function lexpress.journaliser(p_type text, p_action text, p_objet text, p_detail text, p_user uuid default auth.uid())
  returns void language plpgsql security definer set search_path = lexpress, public as $$
declare a text := lexpress.appareil(); n int;
begin
  p_objet := left(p_objet, 120); p_detail := left(p_detail, 300);
  update lexpress.journal set maj_le = now(), nb = nb + 1
   where id = (select id from lexpress.journal
                where user_id is not distinct from p_user and type = p_type and action = p_action
                  and objet is not distinct from p_objet and detail is not distinct from p_detail
                  and appareil is not distinct from a and maj_le > now() - interval '15 minutes'
                order by maj_le desc limit 1);
  get diagnostics n = row_count;
  if n = 0 then
    insert into lexpress.journal (user_id, qui, type, action, objet, detail, appareil)
    values (p_user, lexpress.nom_de(p_user), p_type, p_action, p_objet, p_detail, a);
  end if;
end $$;
revoke execute on function lexpress.journaliser(text, text, text, text, uuid) from public, anon, authenticated;

-- Connexions : appelé par l'outil (connexion, ouverture, déconnexion)
create or replace function lexpress.noter_connexion(evenement text) returns void
  language plpgsql security definer set search_path = lexpress, public as $$
begin
  if auth.uid() is null or not lexpress.est_membre() then return; end if;
  perform lexpress.journaliser('connexion',
    case evenement when 'connexion' then 'Connexion' when 'deconnexion' then 'Déconnexion' else 'Ouverture de l''outil' end,
    null, null);
  delete from lexpress.journal where maj_le < now() - interval '1 year';   -- conservation 1 an
end $$;

-- Tentative de connexion refusée (mauvais mot de passe) : notée seulement si l'e-mail
-- correspond à un compte du restaurant, au plus 20 fois par heure (évite les abus).
drop function if exists lexpress.noter_echec(text);
create or replace function lexpress.noter_echec(p_email text) returns void
  language plpgsql security definer set search_path = lexpress, public as $$
declare u uuid;
begin
  select a.id into u from auth.users a join lexpress.profils p on p.user_id = a.id
   where lower(a.email) = lower(trim(p_email)) limit 1;
  if u is null then return; end if;
  if (select count(*) from lexpress.journal where action = 'Connexion refusée' and maj_le > now() - interval '1 hour') >= 20 then return; end if;
  perform lexpress.journaliser('connexion', 'Connexion refusée', null, 'mauvais mot de passe', u);
end $$;

create or replace function lexpress.fr_date(t text) returns text
  language plpgsql immutable as $$
begin
  return to_char(left(t, 10)::date, 'DD/MM/YYYY');
exception when others then return nullif(t, '');
end $$;

-- Résumé lisible d'un enregistrement de l'outil (menus, achats, factures, courriers…)
create or replace function lexpress.libelle_element(k text, e jsonb) returns text
  language sql immutable as $$
  select nullif(case k
    when 'factures'   then concat_ws(' · ', nullif(e->>'four',''), nullif(e->>'ttc','') || ' €', 'n° ' || nullif(e->>'num',''), lexpress.fr_date(e->>'date'))
    when 'ventes'     then concat_ws(' · ', 'n° ' || nullif(e->>'num',''), nullif(e->>'client',''), lexpress.fr_date(e->>'date'))
    when 'courriers'  then concat_ws(' · ', nullif(e->>'obj',''), nullif(e->>'dest',''), lexpress.fr_date(e->>'date'))
    when 'achatsHist' then concat_ws(' · ', 'du ' || lexpress.fr_date(e->>'le'), 'n° ' || nullif(e->>'num',''))
    else '' end, '') $$;

create or replace function lexpress.journal_gestion() returns trigger
  language plpgsql security definer set search_path = lexpress, public as $$
declare
  o jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  n jsonb := new.data;
  k text; w text; e jsonb; ov jsonb; nv jsonb; lib text; cpt int := 0; reste int := 0;
  LIBS constant jsonb := '{"factures":"Facture reçue","ventes":"Facture client","courriers":"Courrier","achatsHist":"Bon d''achat enregistré",
    "achat":"Bon d''achat en cours","appro":"Liste d''approvisionnement","boissons":"Carte des boissons (brouillon)",
    "enfant":"Plat enfant","style":"Style des menus imprimés","entreprise":"Coordonnées de l''entreprise"}';
begin
  if auth.uid() is null or jsonb_typeof(n) <> 'object' then return new; end if;
  if jsonb_typeof(o) <> 'object' then o := '{}'::jsonb; end if;
  for k in select distinct x from (select jsonb_object_keys(n) x union select jsonb_object_keys(o)) t loop
    ov := o->k; nv := n->k;
    if ov is not distinct from nv or (ov is null and nv = 'null'::jsonb) then continue; end if;
    lib := coalesce(LIBS->>k, k);
    if k = 'menus' and jsonb_typeof(nv) = 'object' then
      if jsonb_typeof(ov) <> 'object' then ov := '{}'::jsonb; end if;
      for w in select distinct x from (select jsonb_object_keys(nv) x union select jsonb_object_keys(ov)) t loop
        if (ov->w) is distinct from (nv->w) then
          cpt := cpt + 1;
          if cpt <= 10 then perform lexpress.journaliser('action', 'Modification', 'Menus',
            'semaine du ' || case when w ~ '^\d{4}-\d{2}-\d{2}$' then to_char(w::date, 'DD/MM/YYYY') else w end); else reste := reste + 1; end if;
        end if;
      end loop;
    elsif k in ('factures','ventes','courriers','achatsHist') and jsonb_typeof(nv) = 'array' then
      if jsonb_typeof(ov) <> 'array' then ov := '[]'::jsonb; end if;
      for e in select x from jsonb_array_elements(nv) x
               where x ? 'id' and not exists (select 1 from jsonb_array_elements(ov) y where y->>'id' = x->>'id') loop
        cpt := cpt + 1; if cpt <= 10 then perform lexpress.journaliser('action', 'Ajout', lib, lexpress.libelle_element(k, e)); else reste := reste + 1; end if;
      end loop;
      for e in select x from jsonb_array_elements(ov) x
               where x ? 'id' and not exists (select 1 from jsonb_array_elements(nv) y where y->>'id' = x->>'id') loop
        cpt := cpt + 1; if cpt <= 10 then perform lexpress.journaliser('action', 'Suppression', lib, lexpress.libelle_element(k, e)); else reste := reste + 1; end if;
      end loop;
      for e in select x from jsonb_array_elements(nv) x
               where exists (select 1 from jsonb_array_elements(ov) y where y->>'id' = x->>'id' and y <> x) loop
        cpt := cpt + 1; if cpt <= 10 then perform lexpress.journaliser('action', 'Modification', lib, lexpress.libelle_element(k, e)); else reste := reste + 1; end if;
      end loop;
    else
      cpt := cpt + 1; if cpt <= 10 then perform lexpress.journaliser('action', 'Modification', lib, null); else reste := reste + 1; end if;
    end if;
  end loop;
  if reste > 0 then perform lexpress.journaliser('action', 'Modification', 'Plusieurs éléments', reste || ' autres changements (ex. sauvegarde remise)'); end if;
  return new;
exception when others then
  return new;   -- le journal ne doit jamais empêcher d'enregistrer
end $$;
drop trigger if exists journal on lexpress.gestion;
create trigger journal after insert or update on lexpress.gestion for each row execute function lexpress.journal_gestion();

-- Réservations, commandes, avis, actualités, clients, offres, menu publié
create or replace function lexpress.journal_ligne() returns trigger
  language plpgsql security definer set search_path = lexpress, public as $$
declare r jsonb; o jsonb; act text; obj text; det text;
begin
  if auth.uid() is null then return null; end if;   -- clients du site et envois automatiques : non notés
  r := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  o := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  if tg_op = 'UPDATE' and (o - 'notifie') = (r - 'notifie') then return null; end if;
  act := case tg_op when 'INSERT' then 'Ajout' when 'DELETE' then 'Suppression' else 'Modification' end;
  case tg_table_name
  when 'reservations' then obj := 'Réservation';
    det := concat_ws(' · ', r->>'nom', to_char((r->>'date')::date, 'DD/MM/YYYY') || ' ' || (r->>'heure'), (r->>'couverts') || ' couverts');
  when 'commandes' then obj := 'Commande';
    det := concat_ws(' · ', r->>'nom', r->>'jour', r->>'heure', (r->>'total') || ' €');
  when 'avis' then obj := 'Avis client'; det := concat_ws(' · ', r->>'nom', (r->>'note') || '/5');
    if tg_op = 'UPDATE' and (o->>'approuve') is distinct from (r->>'approuve') then
      act := case when (r->>'approuve')::boolean then 'Publication' else 'Retrait du site' end; end if;
  when 'actualites' then obj := 'Actualité'; det := r->>'titre';
    if tg_op = 'UPDATE' and (o->>'publie') is distinct from (r->>'publie') then
      act := case when (r->>'publie')::boolean then 'Publication' else 'Retrait du site' end; end if;
  when 'clients' then obj := 'Client'; det := concat_ws(' ', r->>'prenom', r->>'nom');
    if tg_op = 'UPDATE' and (o->>'statut') is distinct from (r->>'statut') and r->>'statut' = 'membre' then act := 'Inscription validée'; end if;
    if tg_op = 'UPDATE' and (o->>'abonne') is distinct from (r->>'abonne') then
      act := case when (r->>'abonne')::boolean then 'Réabonnement aux offres' else 'Désabonnement des offres' end; end if;
  when 'offres' then obj := 'Offre'; act := 'Envoi';
    det := concat_ws(' · ', r->>'sujet', coalesce(r->>'nb_email','0') || ' e-mail(s)', coalesce(r->>'nb_sms','0') || ' portable(s)');
  when 'menu_publie' then
    obj := case when r->>'id' = '2' then 'Carte des boissons' else 'Menu de la semaine' end;
    act := case when tg_op = 'DELETE' or (r->>'id' = '2' and coalesce(jsonb_array_length(r->'data'->'categories'), 0) = 0)
                then 'Retrait du site' else 'Publication' end;
  else obj := tg_table_name;
  end case;
  if tg_op = 'UPDATE' and act = 'Modification' and tg_table_name in ('reservations','commandes')
     and (o->>'statut') is distinct from (r->>'statut') then act := 'Statut : ' || (r->>'statut'); end if;
  perform lexpress.journaliser('action', act, obj, det);
  return null;
exception when others then
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['reservations','commandes','avis','actualites','clients','offres','menu_publie'] loop
    execute format('drop trigger if exists journal on lexpress.%I', t);
    execute format('create trigger journal after insert or update or delete on lexpress.%I for each row execute function lexpress.journal_ligne()', t);
  end loop;
end $$;

-- Le journal se lit seulement (super admin) ; personne ne peut l'écrire, le modifier ou l'effacer depuis l'outil.
revoke insert, update, delete, truncate on lexpress.journal from anon, authenticated;
grant select on lexpress.journal to authenticated;
revoke execute on function lexpress.journaliser(text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function lexpress.nom_de(uuid) from public, anon, authenticated;
grant execute on function lexpress.noter_connexion(text) to authenticated;
grant execute on function lexpress.noter_echec(text) to anon, authenticated;
