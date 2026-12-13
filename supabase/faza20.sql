-- =====================================================================
--  Desať Prstov – fáza 20: pre učiteľa
--  Spúšťa sa PO súbore faza19.sql:
--  Supabase → SQL Editor → New query → vložiť celý súbor → Run
--  Dá sa spustiť aj viackrát, nič sa tým nepokazí.
--
--  1) Každý výsledok si zapamätá, v ktorom ročníku ho žiak písal
--     (dôležité pre priemery po školských rokoch a pre nový školský rok).
--  2) Priemery ročníkov za školský rok pre Nastavenia → Ročníky.
--  3) Výsledky naživo: zapne Supabase Realtime pre tabuľku výsledkov.
-- =====================================================================

-- 1) Ročník pri výsledku
alter table public.vysledky add column if not exists rocnik smallint;

create or replace function public.dopln_rocnik_vysledku()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.rocnik is null then
    select t.rocnik into new.rocnik
    from public.ziaci z join public.triedy t on t.id = z.trieda_id
    where z.id = new.ziak_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.dopln_rocnik_vysledku() from public, anon, authenticated;

drop trigger if exists dopln_rocnik on public.vysledky;
create trigger dopln_rocnik
  before insert on public.vysledky
  for each row execute function public.dopln_rocnik_vysledku();

-- Doterajšie výsledky: všetky sú z tohto školského roka, takže platí dnešný ročník triedy
update public.vysledky v
set rocnik = t.rocnik
from public.ziaci z
join public.triedy t on t.id = z.trieda_id
where z.id = v.ziak_id and v.rocnik is null;

-- 2) Priemery ročníkov po školských rokoch (učiteľ vidí len svojich žiakov – pravidlá tabuliek).
--    Náhodné texty, knihy a testy (bez lekcií a podozrivých/odmietnutých).
--    Najprv priemer každého žiaka, potom priemer ročníka; rozsah = najslabší a najlepší žiak.
create or replace function public.priemery_rocnikov()
returns table (skolsky_rok text, rocnik smallint, ziakov int,
               rychlost numeric, presnost numeric, najslabsi numeric, najlepsi numeric)
language sql
stable
set search_path = ''
as $$
  with ziaci as (
    select public.skolsky_rok(v.datum) rok, v.rocnik, v.ziak_id,
           avg(v.rychlost) rychlost, avg(v.presnost) presnost
    from public.vysledky v
    where v.druh in ('nahodne', 'kniha', 'test') and v.stav = 'ok' and v.rocnik is not null
    group by 1, 2, 3
  )
  select rok, rocnik, count(*)::int,
         round(avg(rychlost), 1), round(avg(presnost), 1),
         round(min(rychlost), 1), round(max(rychlost), 1)
  from ziaci
  group by rok, rocnik
  order by rok desc, rocnik;
$$;
revoke execute on function public.priemery_rocnikov() from public, anon;
grant  execute on function public.priemery_rocnikov() to authenticated;

-- 3) Realtime: nové a zmenené výsledky sa pošlú do otvoreného admina
--    (Supabase pritom dodržiava pravidlá: učiteľ dostane len výsledky svojich žiakov)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'vysledky') then
    alter publication supabase_realtime add table public.vysledky;
  end if;
end;
$$;

-- Kontrola: koľko výsledkov má ročník (nemalo by byť nič bez ročníka, okrem žiakov v triede bez ročníka)
select rocnik, count(*) from public.vysledky group by rocnik order by rocnik;
