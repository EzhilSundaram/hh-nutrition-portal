-- =====================================================================
-- 0009: Product master and prescriptions
--
--   * products: the product master. Super Admins edit it, Coaches can read it.
--     New Users, Personal Users and Associates never see the price levels.
--   * prescriptions: a named product list for one person, of any role.
--     Super Admins write them for anyone, Coaches for people they referred directly.
--     Everyone who can see the person, and the person themselves, can see them.
--
-- Each prescription keeps the prices and VP of the day it was saved, so changing
-- the product master later doesn't change old ones. Prices are always looked up here,
-- never taken from the screen.
--
-- No data is changed or deleted. Run after 0008. Safe to run more than once.
-- =====================================================================
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'profiles' and column_name = 'hh_id') then
    raise exception 'Run 0008_hh_id_and_self_entry.sql first, then this file.';
  end if;
end $$;

create table if not exists public.products (
  id           uuid primary key default gen_random_uuid(),
  code         text,
  category     text not null check (length(trim(category)) between 1 and 80),
  name         text not null check (length(trim(name)) between 1 and 200),
  vp           numeric(8,2) not null default 0 check (vp >= 0),
  mrp          numeric(10,2) not null check (mrp >= 0),
  retail_price numeric(10,2) not null check (retail_price >= 0),
  price_15     numeric(10,2) not null check (price_15 >= 0),
  price_25     numeric(10,2) not null check (price_25 >= 0),
  price_35     numeric(10,2) not null check (price_35 >= 0),
  price_42     numeric(10,2) not null check (price_42 >= 0),
  price_50     numeric(10,2) not null check (price_50 >= 0),
  sort_order   integer not null default 1000,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists products_name_unique on public.products (lower(name));

create table if not exists public.prescriptions (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  name            text not null check (length(trim(name)) between 1 and 120),
  prescribed_on   date not null default current_date,
  price_level     text not null check (price_level in ('mrp', 'retail', '15', '25', '35', '42', '50')),
  notes           text check (length(notes) <= 2000),
  created_by_id   uuid references public.profiles (id) on delete set null,
  created_by_name text,
  created_by_role text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists prescriptions_profile_id_idx on public.prescriptions (profile_id, prescribed_on desc);

create table if not exists public.prescription_items (
  id              uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  product_id      uuid not null references public.products (id),
  category        text not null,
  name            text not null,
  qty             integer not null check (qty between 1 and 999),
  vp              numeric(8,2) not null,
  mrp             numeric(10,2) not null,
  unit_price      numeric(10,2) not null,
  directions      text check (length(directions) <= 300),
  sort_order      integer not null default 0,
  unique (prescription_id, product_id)
);

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();
drop trigger if exists prescriptions_set_updated_at on public.prescriptions;
create trigger prescriptions_set_updated_at before update on public.prescriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Who may write prescriptions for this person
-- ---------------------------------------------------------------------
create or replace function public.can_prescribe(target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target
      and (public.is_super_admin()
           or (public.my_role() = 'coach' and p.referred_by_id = auth.uid() and p.id <> auth.uid()))
  )
$$;

-- Saves a prescription and its products together: all of it, or none of it.
-- p_items: [{ "product_id": "…", "qty": 2, "directions": "…" }, …]
create or replace function public.save_prescription(
  p_id uuid, target uuid, p_name text, p_date date, p_price_level text, p_notes text, p_items jsonb)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  saved uuid;
  wanted integer := coalesce(jsonb_array_length(p_items), 0);
  added integer;
begin
  if not public.can_prescribe(target) then
    raise exception 'Only a Super Admin, or the Coach who referred them, can write their prescription.' using errcode = '42501';
  end if;
  if wanted = 0 then
    raise exception 'Choose at least one product.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as i(product_id uuid)
    join public.products pr on pr.id = i.product_id
    where not pr.active
      and not exists (select 1 from public.prescription_items old
                      where old.prescription_id = p_id and old.product_id = pr.id)
  ) then
    raise exception 'One of these products is no longer available. Refresh the page and try again.';
  end if;

  if p_id is null then
    insert into public.prescriptions
      (profile_id, name, prescribed_on, price_level, notes, created_by_id, created_by_name, created_by_role)
    select target, trim(p_name), p_date, p_price_level, nullif(trim(p_notes), ''), me.id, me.full_name, me.role
    from public.profiles me where me.id = auth.uid()
    returning id into saved;
  else
    update public.prescriptions
    set name = trim(p_name), prescribed_on = p_date, price_level = p_price_level, notes = nullif(trim(p_notes), '')
    where id = p_id and profile_id = target
    returning id into saved;
  end if;
  if saved is null then
    raise exception 'This prescription no longer exists. Refresh the page.';
  end if;

  delete from public.prescription_items where prescription_id = saved;
  insert into public.prescription_items
    (prescription_id, product_id, category, name, qty, vp, mrp, unit_price, directions, sort_order)
  select saved, pr.id, pr.category, pr.name, i.qty, pr.vp, pr.mrp,
         case p_price_level
           when 'mrp' then pr.mrp when 'retail' then pr.retail_price
           when '15' then pr.price_15 when '25' then pr.price_25 when '35' then pr.price_35
           when '42' then pr.price_42 when '50' then pr.price_50 end,
         nullif(trim(i.directions), ''), pr.sort_order
  from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer, directions text)
  join public.products pr on pr.id = i.product_id;
  get diagnostics added = row_count;
  if added <> wanted then
    raise exception 'One of these products was not found. Refresh the page and try again.';
  end if;
  return saved;
end $$;

-- ---------------------------------------------------------------------
-- Who sees what
-- ---------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.prescriptions enable row level security;
alter table public.prescription_items enable row level security;
revoke all on public.products, public.prescriptions, public.prescription_items from anon, authenticated;
grant select, insert, update on public.products to authenticated;
grant select, delete on public.prescriptions to authenticated;   -- saving goes through save_prescription
grant select on public.prescription_items to authenticated;
grant all on public.products, public.prescriptions, public.prescription_items to service_role;

drop policy if exists "products: Super Admin and Coaches read" on public.products;
create policy "products: Super Admin and Coaches read"
  on public.products for select to authenticated
  using (public.my_role() in ('super_admin', 'coach'));
drop policy if exists "products: Super Admin adds" on public.products;
create policy "products: Super Admin adds"
  on public.products for insert to authenticated with check (public.is_super_admin());
drop policy if exists "products: Super Admin edits" on public.products;
create policy "products: Super Admin edits"
  on public.products for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "prescriptions: see them if you can see the person" on public.prescriptions;
create policy "prescriptions: see them if you can see the person"
  on public.prescriptions for select to authenticated using (public.can_see_profile(profile_id));
drop policy if exists "prescriptions: whoever may write them may delete them" on public.prescriptions;
create policy "prescriptions: whoever may write them may delete them"
  on public.prescriptions for delete to authenticated using (public.can_prescribe(profile_id));

-- The check on prescriptions is itself filtered by its rules.
drop policy if exists "prescription items: same as the prescription" on public.prescription_items;
create policy "prescription items: same as the prescription"
  on public.prescription_items for select to authenticated
  using (exists (select 1 from public.prescriptions p where p.id = prescription_id));

revoke execute on function public.can_prescribe(uuid),
  public.save_prescription(uuid, uuid, text, date, text, text, jsonb) from public, anon;
grant execute on function public.can_prescribe(uuid),
  public.save_prescription(uuid, uuid, text, date, text, text, jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

select 'Ready: product master and prescriptions.' as result;
