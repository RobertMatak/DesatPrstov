-- =====================================================================
-- Desať Prstov – fáza 28: „Toto je škola“ pri prihlásení žiaka
-- Spusti v Supabase → SQL Editor. Dá sa spustiť aj opakovane.
--
-- Žiaci sa v niektorých budovách pripájajú cez inú adresu ako učiteľ.
-- Odteraz sa ku každému prihláseniu uloží zašifrovaná ZNAČKA siete
-- (nie IP adresa – z nej sa adresa spätne zistiť nedá, je to odtlačok
-- s tajným kľúčom, ktorý vidí len databáza). Učiteľ potom pri prihlásení
-- „mimo školy“ klikne na 🏫 Toto je škola a sieť sa uloží ako školská.
-- Staré prihlásenia (pred touto fázou) značku nemajú.
-- =====================================================================

-- 1) Tajný kľúč pre značky sietí – v schéme, ktorú API vôbec nesprístupňuje
create schema if not exists sukromne;
revoke all on schema sukromne from public, anon, authenticated;

create table if not exists sukromne.tajomstvo_siete (
  id   int primary key default 1 check (id = 1),
  sol  bytea not null
);
insert into sukromne.tajomstvo_siete (id, sol)
values (1, uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()))  -- 32 náhodných bajtov
on conflict (id) do nothing;
revoke all on sukromne.tajomstvo_siete from public, anon, authenticated;
alter table sukromne.tajomstvo_siete enable row level security; -- bez pravidiel = nikto cez API (funkcie databázy áno)

-- 2) Značka siete = SHA-256(kľúč siete + tajný kľúč). Len pre funkcie databázy.
create or replace function public.znacka_siete(p_kluc text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_kluc is null then null
              else encode(sha256(convert_to(p_kluc, 'UTF8') || t.sol), 'hex') end
  from sukromne.tajomstvo_siete t where t.id = 1;
$$;
revoke execute on function public.znacka_siete(text) from public, anon, authenticated;

-- Značka siete, z ktorej práve prichádza požiadavka (učiteľ v admine)
create or replace function public.znacka_mojej_siete()
returns text
language sql
stable
security definer
set search_path = ''
as $$ select public.znacka_siete(public.kluc_siete(public.ip_poziadavky())); $$;
revoke execute on function public.znacka_mojej_siete() from public, anon;
grant  execute on function public.znacka_mojej_siete() to authenticated;

-- 3) Školské siete: sieť pridaná z prihlásenia žiaka nemá IP adresu, len značku
alter table public.skolske_siete alter column ip drop not null;
alter table public.skolske_siete add column if not exists znacka text;
update public.skolske_siete set znacka = public.znacka_siete(ip) where znacka is null and ip is not null;
create unique index if not exists skolske_siete_znacka_idx on public.skolske_siete (ucitel_id, znacka);
alter table public.skolske_siete drop constraint if exists skolske_siete_ip_alebo_znacka;
alter table public.skolske_siete add constraint skolske_siete_ip_alebo_znacka check (ip is not null or znacka is not null);

-- Pri vložení/zmene IP adresy (napr. cez API) doplníme značku automaticky
create or replace function public.doplnit_znacku_siete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ip is not null then
    new.znacka := public.znacka_siete(new.ip);
  end if;
  return new;
end;
$$;
revoke execute on function public.doplnit_znacku_siete() from public, anon, authenticated;
drop trigger if exists skolske_siete_znacka on public.skolske_siete;
create trigger skolske_siete_znacka before insert or update of ip on public.skolske_siete
  for each row execute function public.doplnit_znacku_siete();

-- 4) Prihlásenia: značka siete, z ktorej sa žiak prihlásil
alter table public.prihlasenia add column if not exists znacka text;
create index if not exists prihlasenia_znacka_idx on public.prihlasenia (znacka) where znacka is not null;

-- 5) Admin: kde som teraz pripojený (porovnáva sa podľa značky)
create or replace function public.moja_siet()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'ip', public.kluc_siete(public.ip_poziadavky()),
    'skolska', (select s.nazov from public.skolske_siete s
                where s.ucitel_id = auth.uid() and s.znacka = public.znacka_mojej_siete()
                limit 1));
$$;
revoke execute on function public.moja_siet() from public, anon;
grant  execute on function public.moja_siet() to authenticated;

-- 6) Admin: uložiť aktuálnu sieť ako školskú (ak ju už pridal žiak cez „Toto je škola“, len ju doplníme)
create or replace function public.pridaj_skolsku_siet(p_nazov text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  adresa text := public.kluc_siete(public.ip_poziadavky());
  zn     text := public.znacka_mojej_siete();
begin
  if adresa is null or coalesce(trim(p_nazov), '') = '' then
    return false;
  end if;
  update public.skolske_siete s set nazov = left(trim(p_nazov), 60), ip = adresa
   where s.ucitel_id = auth.uid() and (s.znacka = zn or s.ip = adresa);
  if not found then
    insert into public.skolske_siete (nazov, ip) values (left(trim(p_nazov), 60), adresa);
  end if;
  return true;
end;
$$;
revoke execute on function public.pridaj_skolsku_siet(text) from public, anon;
grant  execute on function public.pridaj_skolsku_siet(text) to authenticated;

-- 7) Žiak: zapíše otvorenie aplikácie – odteraz aj so značkou siete
create or replace function public.zaznamenaj_prihlasenie(p_kod text, p_prehliadac text, p_zariadenie text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  z           record;
  nazov_siete text;
  zn          text := public.znacka_siete(public.kluc_siete(public.ip_poziadavky()));
  zariad      text := case when p_zariadenie ~ '^[a-z0-9]{6,16}$' then p_zariadenie end;
  prehl       text := left(regexp_replace(coalesce(p_prehliadac, ''), '[[:cntrl:]<>]', '', 'g'), 60);
  zaciatok_roka date;
begin
  select * into z from public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return false;
  end if;

  -- V škole? (IP adresu neukladáme, porovnávame len značky)
  select s.nazov into nazov_siete
  from public.skolske_siete s join public.triedy t on t.ucitel_id = s.ucitel_id
  where t.id = z.trieda_id and s.znacka = zn
  limit 1;

  -- Opakované otvorenie z toho istého zariadenia do 30 minút len predĺži posledný záznam
  update public.prihlasenia p
     set posledne = now(), znacka = coalesce(p.znacka, zn)
   where p.id = (select p2.id from public.prihlasenia p2
                 where p2.ziak_id = z.id
                   and p2.zariadenie is not distinct from zariad
                   and p2.miesto = case when nazov_siete is null then 'mimo' else 'skola' end
                   and p2.posledne > now() - interval '30 minutes'
                 order by p2.posledne desc limit 1);
  if not found then
    insert into public.prihlasenia (ziak_id, miesto, siet, prehliadac, zariadenie, znacka)
    values (z.id, case when nazov_siete is null then 'mimo' else 'skola' end, nazov_siete,
            nullif(prehl, ''), zariad, zn);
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

-- 8) Admin: 🏫 Toto je škola – sieť z daného prihlásenia uloží ako školskú
--    a všetky prihlásenia tvojich žiakov z tej siete prepíše na „škola“.
--    Vráti { ok, nazov, pocet } alebo { ok: false, dovod }.
create or replace function public.oznac_skolsku_siet(p_prihlasenie bigint, p_nazov text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ucitel uuid := auth.uid();
  zn     text;
  nazov  text := left(coalesce(nullif(trim(p_nazov), ''), 'Školská sieť (z prihlásenia žiaka)'), 60);
  pocet  int;
begin
  if ucitel is null or not public.overenie_ok() then
    return jsonb_build_object('ok', false, 'dovod', 'neprihlaseny');
  end if;

  -- Prihlásenie musí patriť žiakovi z triedy tohto učiteľa
  select p.znacka into zn
  from public.prihlasenia p
  join public.ziaci z on z.id = p.ziak_id
  join public.triedy t on t.id = z.trieda_id
  where p.id = p_prihlasenie and t.ucitel_id = ucitel;
  if not found then
    return jsonb_build_object('ok', false, 'dovod', 'nenajdene');
  end if;
  if zn is null then
    return jsonb_build_object('ok', false, 'dovod', 'bez_znacky');
  end if;

  -- Uložiť sieť (ak už je uložená, ponecháme jej názov)
  select s.nazov into nazov from public.skolske_siete s where s.ucitel_id = ucitel and s.znacka = zn;
  if not found then
    insert into public.skolske_siete (ucitel_id, nazov, ip, znacka)
    values (ucitel, left(coalesce(nullif(trim(p_nazov), ''), 'Školská sieť (z prihlásenia žiaka)'), 60), null, zn)
    returning skolske_siete.nazov into nazov;
  end if;

  -- Prepísať prihlásenia všetkých žiakov tohto učiteľa z tejto siete
  update public.prihlasenia p set miesto = 'skola', siet = nazov
  where p.znacka = zn and p.miesto = 'mimo'
    and exists (select 1 from public.ziaci z join public.triedy t on t.id = z.trieda_id
                where z.id = p.ziak_id and t.ucitel_id = ucitel);
  get diagnostics pocet = row_count;

  return jsonb_build_object('ok', true, 'nazov', nazov, 'pocet', pocet);
end;
$$;
revoke execute on function public.oznac_skolsku_siet(bigint, text) from public, anon;
grant  execute on function public.oznac_skolsku_siet(bigint, text) to authenticated;
