-- ============================================================
-- Quanto Fico — schema da fase 2 (Supabase)
-- Como usar: supabase.com/dashboard → seu projeto → SQL Editor →
-- cole este arquivo inteiro → Run. (É idempotente: pode rodar mais de uma vez.)
-- ============================================================

-- ============================================================
-- 1. TABELAS
-- Observação: os ids das tabelas são os MESMOS ids gerados no app
-- (texto), o que simplifica a sincronização local-first.
-- ============================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  accepts_pix boolean not null default false,
  pix_key text,
  accepts_bank boolean not null default false,
  bank_name text,
  agency text,
  account text,
  accepts_card boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('viagem', 'festa', 'outro')),
  start_date date,
  end_date date,
  finalized_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table if not exists public.participants (
  id text primary key,
  event_id text not null references public.events(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  accepts_pix boolean not null default false,
  pix_key text,
  accepts_bank boolean not null default false,
  bank_name text,
  agency text,
  account text,
  accepts_card boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists participants_event_id_idx on public.participants(event_id);
create index if not exists participants_user_id_idx on public.participants(user_id);

create table if not exists public.activities (
  id text primary key,
  event_id text not null references public.events(id) on delete cascade,
  title text not null,
  amount_cents integer not null check (amount_cents >= 0),
  paid_by text not null references public.participants(id) on delete cascade,
  date timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists activities_event_id_idx on public.activities(event_id);

create table if not exists public.activity_splits (
  activity_id text not null references public.activities(id) on delete cascade,
  participant_id text not null references public.participants(id) on delete cascade,
  primary key (activity_id, participant_id)
);

create table if not exists public.payments (
  id text primary key,
  event_id text not null references public.events(id) on delete cascade,
  from_participant_id text not null references public.participants(id) on delete cascade,
  to_participant_id text not null references public.participants(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  receipt_paths text[] not null default '{}',
  date timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_event_id_idx on public.payments(event_id);

-- convites por código (a pessoa entra com o código no app)
create table if not exists public.event_invites (
  code text primary key,
  event_id text not null references public.events(id) on delete cascade,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

-- ============================================================
-- 2. FUNÇÃO DE MEMBRO (usada por todas as políticas RLS)
-- Membro = tem participant com user_id = auth.uid()
--        OU é o criador do evento.
-- ============================================================

create or replace function public.is_event_member(event_id text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.participants p
    where p.event_id = event_id
      and p.user_id = auth.uid()
  )
  or exists (
    select 1 from public.events e
    where e.id = event_id
      and e.created_by = auth.uid()
  );
$$;

-- ============================================================
-- 3. RLS
-- ============================================================

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.participants enable row level security;
alter table public.activities enable row level security;
alter table public.activity_splits enable row level security;
alter table public.payments enable row level security;
alter table public.event_invites enable row level security;

-- profiles: cada usuário enxerga/atualiza apenas o próprio
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (id = auth.uid());
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert with check (id = auth.uid());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (id = auth.uid());

-- events
drop policy if exists "events_select_member" on public.events;
create policy "events_select_member" on public.events for select using (public.is_event_member(id));
drop policy if exists "events_insert_owner" on public.events;
create policy "events_insert_owner" on public.events for insert with check (created_by = auth.uid());
drop policy if exists "events_update_member" on public.events;
create policy "events_update_member" on public.events for update using (public.is_event_member(id));
drop policy if exists "events_delete_owner" on public.events;
create policy "events_delete_owner" on public.events for delete using (created_by = auth.uid());

-- participants
drop policy if exists "participants_select_member" on public.participants;
create policy "participants_select_member" on public.participants for select using (public.is_event_member(event_id));
drop policy if exists "participants_insert" on public.participants;
create policy "participants_insert" on public.participants for insert with check (
  user_id = auth.uid() or public.is_event_member(event_id)
);
drop policy if exists "participants_update_member" on public.participants;
create policy "participants_update_member" on public.participants for update using (public.is_event_member(event_id));
drop policy if exists "participants_delete_member" on public.participants;
create policy "participants_delete_member" on public.participants for delete using (public.is_event_member(event_id));

-- activities
drop policy if exists "activities_select_member" on public.activities;
create policy "activities_select_member" on public.activities for select using (public.is_event_member(event_id));
drop policy if exists "activities_insert_member" on public.activities;
create policy "activities_insert_member" on public.activities for insert with check (public.is_event_member(event_id));
drop policy if exists "activities_update_member" on public.activities;
create policy "activities_update_member" on public.activities for update using (public.is_event_member(event_id));
drop policy if exists "activities_delete_member" on public.activities;
create policy "activities_delete_member" on public.activities for delete using (public.is_event_member(event_id));

-- activity_splits
drop policy if exists "splits_select_member" on public.activity_splits;
create policy "splits_select_member" on public.activity_splits for select using (
  public.is_event_member((select event_id from public.activities where activities.id = activity_splits.activity_id))
);
drop policy if exists "splits_insert_member" on public.activity_splits;
create policy "splits_insert_member" on public.activity_splits for insert with check (
  public.is_event_member((select event_id from public.activities where activities.id = activity_splits.activity_id))
);
drop policy if exists "splits_delete_member" on public.activity_splits;
create policy "splits_delete_member" on public.activity_splits for delete using (
  public.is_event_member((select event_id from public.activities where activities.id = activity_splits.activity_id))
);

-- payments
drop policy if exists "payments_select_member" on public.payments;
create policy "payments_select_member" on public.payments for select using (public.is_event_member(event_id));
drop policy if exists "payments_insert_member" on public.payments;
create policy "payments_insert_member" on public.payments for insert with check (public.is_event_member(event_id));
drop policy if exists "payments_update_member" on public.payments;
create policy "payments_update_member" on public.payments for update using (public.is_event_member(event_id));
drop policy if exists "payments_delete_member" on public.payments;
create policy "payments_delete_member" on public.payments for delete using (public.is_event_member(event_id));

-- invites: lista do convite só via função RPC (join_event_by_code);
-- quem é membro pode criar (registrar código) e excluir.
drop policy if exists "invites_insert_member" on public.event_invites;
create policy "invites_insert_member" on public.event_invites for insert with check (public.is_event_member(event_id));
drop policy if exists "invites_delete_member" on public.event_invites;
create policy "invites_delete_member" on public.event_invites for delete using (public.is_event_member(event_id));

-- ============================================================
-- 4. ENTRAR POR CÓDIGO (RPC security definer)
-- Retorna o id do evento e cria a linha de participante para o
-- usuário logado (com nome e dados de recebimento, se enviados).
-- ============================================================

create or replace function public.join_event_by_code(
  invite_code text,
  display_name text default null,
  payment jsonb default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  target_event text;
  own_id uuid := auth.uid();
  inserted_id text;
begin
  if own_id is null then
    raise exception 'Faça login para entrar no evento.';
  end if;

  if display_name is null or length(trim(display_name)) = 0 then
    select name into display_name from public.profiles where id = own_id limit 1;
  end if;
  if display_name is null or length(trim(display_name)) = 0 then
    display_name := split_part((select email from auth.users where id = own_id), '@', 1);
  end if;

  select event_id into target_event
  from public.event_invites
  where code = upper(trim(invite_code));
  if target_event is null then
    raise exception 'Convite não encontrado (código %).', upper(trim(invite_code));
  end if;

  -- já é membro?
  if exists (select 1 from public.participants where event_id = target_event and user_id = own_id) then
    return target_event;
  end if;

  insert into public.participants (id, event_id, user_id, name,
    accepts_pix, pix_key, accepts_bank, bank_name, agency, account, accepts_card, updated_at)
  values (
    'u-' || replace(own_id::text, '-', ''), target_event, own_id, display_name,
    coalesce((payment->>'acceptsPix')::boolean, false),
    payment->>'pixKey',
    coalesce((payment->>'acceptsBank')::boolean, false),
    payment->>'bankName', payment->>'agency', payment->>'account',
    coalesce((payment->>'acceptsCard')::boolean, false),
    now()
  )
  on conflict (id) do update set
    user_id = excluded.user_id,
    name = excluded.name,
    updated_at = now();
  inserted_id := 'u-' || replace(own_id::text, '-', '');

  -- sincroniza também o perfil da pessoa
  insert into public.profiles (id, name, accepts_pix, pix_key, accepts_bank, bank_name, agency, account, accepts_card, updated_at)
  values (
    own_id, display_name,
    coalesce((payment->>'acceptsPix')::boolean, false), payment->>'pixKey',
    coalesce((payment->>'acceptsBank')::boolean, false), payment->>'bankName',
    payment->>'agency', payment->>'account',
    coalesce((payment->>'acceptsCard')::boolean, false), now()
  )
  on conflict (id) do update set
    name = excluded.name,
    accepts_pix = excluded.accepts_pix,
    pix_key = excluded.pix_key,
    accepts_bank = excluded.accepts_bank,
    bank_name = excluded.bank_name,
    agency = excluded.agency,
    account = excluded.account,
    accepts_card = excluded.accepts_card,
    updated_at = now();

  return target_event;
end;
$$;

-- ============================================================
-- 5. PERFIL AUTOMÁTICO NO CADASTRO
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ============================================================
-- 6. STORAGE de comprovantes (bucket privado)
-- Caminhos no formato: events/<event_id>/<arquivo>
-- ============================================================

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "receipts_select_member" on storage.objects;
create policy "receipts_select_member" on storage.objects for select using (
  bucket_id = 'receipts' and public.is_event_member(split_part(name, '/', 2))
);
drop policy if exists "receipts_insert_member" on storage.objects;
create policy "receipts_insert_member" on storage.objects for insert with check (
  bucket_id = 'receipts' and public.is_event_member(split_part(name, '/', 2))
);
drop policy if exists "receipts_update_member" on storage.objects;
create policy "receipts_update_member" on storage.objects for update using (
  bucket_id = 'receipts' and public.is_event_member(split_part(name, '/', 2))
);
drop policy if exists "receipts_delete_member" on storage.objects;
create policy "receipts_delete_member" on storage.objects for delete using (
  bucket_id = 'receipts' and public.is_event_member(split_part(name, '/', 2))
);
