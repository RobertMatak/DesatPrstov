-- =====================================================================
-- Desať Prstov – fáza 23: záznam prihlásení žiakov
-- Spusti v Supabase → SQL Editor. Dá sa spustiť aj opakovane.
--
-- Pri každom otvorení aplikácie sa zapíše: čas, škola / mimo školy,
-- prehliadač a náhodné označenie zariadenia. IP adresa žiaka sa NEUKLADÁ –
-- len sa porovná so školskými sieťami, ktoré si učiteľ uloží v admine.
-- Záznamy z minulého školského roka sa mažú (od 1. septembra).
-- =====================================================================

-- 1) Školské siete učiteľa (verejná adresa školského internetu, nie osobný údaj)
create table if not exists public.skolske_siete (
  id         bigint generated always as identity primary key,
  ucitel_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nazov      text not null check (length(nazov) between 1 and 60),
  ip         text not null check (length(ip) between 3 and 60),
  vytvorene  timestamptz not null default now(),
  unique (ucitel_id, ip)
);
alter table public.skolske_siete enable row level security;
drop policy if exists "ucitel spravuje svoje siete" on public.skolske_siete;
create policy "ucitel spravuje svoje siete" on public.skolske_siete
  for all to authenticated
  using (ucitel_id = (select auth.uid())) with check (ucitel_id = (select auth.uid()));
drop policy if exists "vyzaduje overenie z mobilu" on public.skolske_siete;
create policy "vyzaduje overenie z mobilu" on public.skolske_siete
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
revoke all on public.skolske_siete from anon;
grant select, insert, update, delete on public.skolske_siete to authenticated;

-- 2) Záznamy prihlásení žiakov
create table if not exists public.prihlasenia (
  id          bigint generated always as identity primary key,
  ziak_id     uuid not null references public.ziaci(id) on delete cascade,
  cas         timestamptz not null default now(),  -- prvé otvorenie
  posledne    timestamptz not null default now(),  -- posledné otvorenie (do 30 minút sa zlučujú)
  miesto      text not null check (miesto in ('skola', 'mimo')),
  siet        text,                                -- názov školskej siete, ak bol v škole
  prehliadac  text check (length(prehliadac) <= 60),
  zariadenie  text check (zariadenie ~ '^[a-z0-9]{6,16}$')
);
create index if not exists prihlasenia_ziak_idx on public.prihlasenia (ziak_id, cas desc);
create index if not exists prihlasenia_zariadenie_idx on public.prihlasenia (zariadenie) where miesto = 'mimo';
alter table public.prihlasenia enable row level security;
drop policy if exists "ucitel cita prihlasenia" on public.prihlasenia;
create policy "ucitel cita prihlasenia" on public.prihlasenia
  for select to authenticated
  using (exists (select 1 from public.ziaci z join public.triedy t on t.id = z.trieda_id
                 where z.id = prihlasenia.ziak_id and t.ucitel_id = (select auth.uid())));
drop policy if exists "ucitel maze prihlasenia" on public.prihlasenia;
create policy "ucitel maze prihlasenia" on public.prihlasenia
  for delete to authenticated
  using (exists (select 1 from public.ziaci z join public.triedy t on t.id = z.trieda_id
                 where z.id = prihlasenia.ziak_id and t.ucitel_id = (select auth.uid())));
drop policy if exists "vyzaduje overenie z mobilu" on public.prihlasenia;
create policy "vyzaduje overenie z mobilu" on public.prihlasenia
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
revoke all on public.prihlasenia from anon;
grant select, delete on public.prihlasenia to authenticated;

-- 3) Verejná IP adresa aktuálnej požiadavky (posiela ju Supabase v hlavičkách)
create or replace function public.ip_poziadavky()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(trim(split_part(coalesce(
           h ->> 'cf-connecting-ip',
           h ->> 'x-real-ip',
           h ->> 'x-forwarded-for',
           ''), ',', 1)), '')
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json as h) x;
$$;
revoke execute on function public.ip_poziadavky() from public, anon;
grant  execute on function public.ip_poziadavky() to authenticated;

-- 3b) Kľúč siete: pri IPv4 celá adresa, pri IPv6 sieť /64 (každé zariadenie
--     v IPv6 sieti má vlastnú a meniacu sa adresu, ale sieť /64 je spoločná)
create or replace function public.kluc_siete(p_ip text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_ip is null then
    return null;
  end if;
  if position(':' in p_ip) > 0 then
    return network(set_masklen(p_ip::inet, 64))::text;
  end if;
  return host(p_ip::inet);
exception when others then
  return null;
end;
$$;
revoke execute on function public.kluc_siete(text) from public, anon;
grant  execute on function public.kluc_siete(text) to authenticated;

-- 4) Pre admin: kde som teraz pripojený (a či je to uložená školská sieť)
create or replace function public.moja_siet()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'ip', public.kluc_siete(public.ip_poziadavky()),
    'skolska', (select s.nazov from public.skolske_siete s
                where s.ucitel_id = auth.uid() and s.ip = public.kluc_siete(public.ip_poziadavky())));
$$;
revoke execute on function public.moja_siet() from public, anon;
grant  execute on function public.moja_siet() to authenticated;

-- 5) Pre admin: uložiť aktuálnu sieť ako školskú
create or replace function public.pridaj_skolsku_siet(p_nazov text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  adresa text := public.kluc_siete(public.ip_poziadavky());
begin
  if adresa is null or coalesce(trim(p_nazov), '') = '' then
    return false;
  end if;
  insert into public.skolske_siete (nazov, ip) values (left(trim(p_nazov), 60), adresa)
  on conflict (ucitel_id, ip) do update set nazov = excluded.nazov;
  return true;
end;
$$;
revoke execute on function public.pridaj_skolsku_siet(text) from public, anon;
grant  execute on function public.pridaj_skolsku_siet(text) to authenticated;

-- 6) Žiak: zapíše otvorenie aplikácie (volá ziak.js po overení kódu)
create or replace function public.zaznamenaj_prihlasenie(p_kod text, p_prehliadac text, p_zariadenie text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  z         record;
  nazov_siete text;
  zariad    text := case when p_zariadenie ~ '^[a-z0-9]{6,16}$' then p_zariadenie end;
  prehl     text := left(regexp_replace(coalesce(p_prehliadac, ''), '[[:cntrl:]<>]', '', 'g'), 60);
  zaciatok_roka date;
begin
  select * into z from public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return false;
  end if;

  -- V škole? (IP adresu len porovnáme, neukladáme ju)
  select s.nazov into nazov_siete
  from public.skolske_siete s join public.triedy t on t.ucitel_id = s.ucitel_id
  where t.id = z.trieda_id and s.ip = public.kluc_siete(public.ip_poziadavky())
  limit 1;

  -- Opakované otvorenie z toho istého zariadenia do 30 minút len predĺži posledný záznam
  update public.prihlasenia p
     set posledne = now()
   where p.id = (select p2.id from public.prihlasenia p2
                 where p2.ziak_id = z.id
                   and p2.zariadenie is not distinct from zariad
                   and p2.miesto = case when nazov_siete is null then 'mimo' else 'skola' end
                   and p2.posledne > now() - interval '30 minutes'
                 order by p2.posledne desc limit 1);
  if not found then
    insert into public.prihlasenia (ziak_id, miesto, siet, prehliadac, zariadenie)
    values (z.id, case when nazov_siete is null then 'mimo' else 'skola' end, nazov_siete,
            nullif(prehl, ''), zariad);
  end if;

  -- Záznamy z minulého školského roka zmažeme (od 1. septembra)
  zaciatok_roka := make_date(extract(year from now())::int
                             - case when extract(month from now()) < 9 then 1 else 0 end, 9, 1);
  delete from public.prihlasenia p where p.cas < zaciatok_roka;

  return true;
end;
$$;
revoke execute on function public.zaznamenaj_prihlasenie(text, text, text) from public;
grant  execute on function public.zaznamenaj_prihlasenie(text, text, text) to anon, authenticated;

-- 7) Pre admin: zariadenia, z ktorých sa MIMO ŠKOLY prihlásili rôzni žiaci
--    (beží s právami učiteľa, takže vidí len svojich žiakov)
create or replace function public.zdielane_zariadenia()
returns table (zariadenie text, ziaci jsonb, posledne timestamptz)
language sql
stable
set search_path = ''
as $$
  select p.zariadenie,
         jsonb_agg(distinct jsonb_build_object('id', z.id, 'meno', z.meno, 'trieda', t.nazov, 'trieda_id', t.id)),
         max(p.posledne)
  from public.prihlasenia p
  join public.ziaci z on z.id = p.ziak_id
  join public.triedy t on t.id = z.trieda_id
  where p.miesto = 'mimo' and p.zariadenie is not null
  group by p.zariadenie
  having count(distinct p.ziak_id) > 1
  order by max(p.posledne) desc;
$$;
revoke execute on function public.zdielane_zariadenia() from public, anon;
grant  execute on function public.zdielane_zariadenia() to authenticated;
