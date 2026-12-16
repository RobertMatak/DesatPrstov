-- =====================================================================
-- Desať Prstov – fáza 25: postrehy z hodín 2
-- Spusti v Supabase → SQL Editor. Dá sa spustiť aj opakovane.
--
-- 1) Rating lekcie sa počíta na 3 desatinné miesta (zobrazuje sa jedno),
--    aby pri „rovnakom“ ratingu rozhodla presná hodnota.
-- 2) Rebríček lekcie a Moje rekordy: kto má presne rovnaký rating (rovnaké miesto).
-- 3) Kto práve píše: žiak pri prvom písmene oznámi, čo píše; učiteľ vidí 🟢.
--    Ukladá sa len aktuálny stav, žiadna história.
-- =====================================================================

-- 1) Rating presnejšie (inak rovnaké ako vo faza16.sql) a sieň slávy s presnou hodnotou
create or replace function public.rating_lekcie(p_lekcia int)
returns table (ziak_id uuid, trieda_id uuid, meno text, body numeric,
               rychlost numeric, presnost numeric, cviceni int)
language sql
stable
set search_path = ''
as $$
  with najlepsie as (
    -- najlepší pokus (najviac bodov) v každom cvičení
    select distinct on (v.ziak_id, v.cvicenie)
           v.ziak_id, v.cvicenie, v.body, v.rychlost, v.presnost
    from public.vysledky v
    where v.druh = 'lekcia' and v.lekcia = p_lekcia and v.stav = 'ok'
      and v.cvicenie between 1 and public.pocet_cviceni(p_lekcia)
    order by v.ziak_id, v.cvicenie, v.body desc, v.presnost desc
  )
  select z.id, z.trieda_id, z.meno,
         round(sum(n.body) / public.pocet_cviceni(p_lekcia), 3),  -- fáza 25: presnejšie, zobrazuje sa 1 desatinné
         round(avg(n.rychlost), 0),
         round(avg(n.presnost), 0),
         count(*)::int
  from najlepsie n
  join public.ziaci z on z.id = n.ziak_id
  join public.triedy t on t.id = z.trieda_id
  left join public.dlzky_rocnikov d on d.ucitel_id = t.ucitel_id and d.rocnik = t.rocnik
  where z.aktivny
    and p_lekcia between coalesce(d.lekcie_od, public.predvolene_lekcie_od(t.rocnik))
                     and coalesce(d.lekcie_do, public.predvolene_lekcie_do(t.rocnik))
  group by z.id, z.trieda_id, z.meno;
$$;

revoke execute on function public.rating_lekcie(int) from public, anon;
grant  execute on function public.rating_lekcie(int) to authenticated;

alter table public.rekordy_lekcii alter column body type numeric(8, 3);

-- Rating žiaka pre sieň slávy (inak rovnaké ako vo faza16.sql)
create or replace function public.rating_ziaka_v_roku(p_ziak_id uuid, p_lekcia int, p_rok text)
returns table (body numeric, rychlost int, presnost int)
language sql
stable
set search_path = ''
as $$
  with najlepsie as (
    select distinct on (v.cvicenie) v.cvicenie, v.body, v.rychlost, v.presnost
    from public.vysledky v
    where v.ziak_id = p_ziak_id and v.druh = 'lekcia' and v.lekcia = p_lekcia and v.stav = 'ok'
      and v.cvicenie between 1 and public.pocet_cviceni(p_lekcia)
      and public.skolsky_rok(v.datum) = p_rok
    order by v.cvicenie, v.body desc, v.presnost desc
  )
  select round(sum(n.body) / public.pocet_cviceni(p_lekcia), 3),  -- fáza 25
         round(avg(n.rychlost))::int,
         round(avg(n.presnost))::int
  from najlepsie n
  having count(*) > 0;
$$;

revoke execute on function public.rating_ziaka_v_roku(uuid, int, text) from public, anon, authenticated;


-- 2a) Rebríček lekcie pre žiaka (inak rovnaké ako vo faza18.sql, nové pole „rovnako“)
create or replace function public.rebricek_lekcie(p_kod text, p_lekcia int)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  z   public.ziaci;
  tr  public.triedy;
  od_ int;
  do_ int;
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null or p_lekcia is null or p_lekcia not between 1 and 99 then
    return null;
  end if;
  select * into tr from public.triedy where id = z.trieda_id;

  -- Rozsah lekcií ročníka žiaka (nastavenie učiteľa, inak predvolené)
  select coalesce(d.lekcie_od, public.predvolene_lekcie_od(tr.rocnik)),
         coalesce(d.lekcie_do, public.predvolene_lekcie_do(tr.rocnik))
    into od_, do_
  from (select 1) x
  left join public.dlzky_rocnikov d on d.ucitel_id = tr.ucitel_id and d.rocnik = tr.rocnik;

  return (
    with r  as (select * from public.rating_lekcie(p_lekcia)),     -- celá škola
         rt as (select * from r where r.trieda_id = z.trieda_id),  -- trieda žiaka
         ja as (select r.body, r.cviceni from r where r.ziak_id = z.id)
    select json_build_object(
      'v_rozsahu', p_lekcia between od_ and do_,
      'pocet_cviceni', public.pocet_cviceni(p_lekcia),
      'ja', (select json_build_object('body', ja.body, 'cviceni', ja.cviceni) from ja),
      'trieda', json_build_object(
        'nazov', tr.nazov,
        'pocet', (select count(*) from rt),
        'miesto', (select 1 + (select count(*) from rt where rt.body > ja.body) from ja),
        -- fáza 25: žiaci s presne rovnakým ratingom (rovnaké miesto)
        'rovnako', (select coalesce(json_agg(json_build_object('meno', p.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = p.ziak_id))
                                    order by p.meno), '[]'::json)
                    from (select p.* from rt p, ja where p.body = ja.body and p.ziak_id <> z.id order by p.meno limit 5) p),
        -- žiak tesne pred: najmenej bodov spomedzi tých, čo majú viac
        'pred', (select json_build_object('meno', p.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = p.ziak_id), 'body', p.body,
                          'miesto', 1 + (select count(*) from rt q where q.body > p.body))
                 from rt p, ja
                 where p.body > ja.body
                 order by p.body, p.meno
                 limit 1)),
      'skola', json_build_object(
        'pocet', (select count(*) from r),
        'miesto', (select 1 + (select count(*) from r where r.body > ja.body) from ja),
        -- fáza 25: žiaci s presne rovnakým ratingom (rovnaké miesto)
        'rovnako', (select coalesce(json_agg(json_build_object('meno', p.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = p.ziak_id))
                                    order by p.meno), '[]'::json)
                    from (select p.* from r p, ja where p.body = ja.body and p.ziak_id <> z.id order by p.meno limit 5) p),
        'pred', (select json_build_object('meno', p.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = p.ziak_id), 'body', p.body,
                          'miesto', 1 + (select count(*) from r q where q.body > p.body))
                 from r p, ja
                 where p.body > ja.body
                 order by p.body, p.meno
                 limit 1)),
      -- Sieň slávy: najvyšší rating všetkých čias (pri rovnosti ten, kto ho dosiahol skôr)
      'rekord', (select json_build_object('meno', rk.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = rk.ziak_id), 'trieda', rk.trieda,
                          'rok', rk.skolsky_rok, 'body', rk.body)
                 from public.rekordy_lekcii rk
                 where rk.lekcia = p_lekcia
                 order by rk.body desc, rk.datum
                 limit 1)
    )
  );
end;
$$;

revoke execute on function public.rebricek_lekcie(text, int) from public;
grant  execute on function public.rebricek_lekcie(text, int) to anon, authenticated;

-- 2b) Moje rekordy (inak rovnaké ako vo faza18.sql, nové polia „rovnako_trieda/skola“)
create or replace function public.rekordy_ziaka(p_kod text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  z     public.ziaci;
  tr    public.triedy;
  t     public.testy_rychlosti;
  od_   int;
  do_   int;
  lekcie jsonb;
  slava  jsonb;
  test   jsonb;
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return null;
  end if;
  select * into tr from public.triedy where id = z.trieda_id;

  -- Rozsah lekcií ročníka žiaka (nastavenie učiteľa, inak predvolené)
  select coalesce(d.lekcie_od, public.predvolene_lekcie_od(tr.rocnik)),
         coalesce(d.lekcie_do, public.predvolene_lekcie_do(tr.rocnik))
    into od_, do_
  from (select 1) x
  left join public.dlzky_rocnikov d on d.ucitel_id = tr.ucitel_id and d.rocnik = tr.rocnik;

  -- 1) Lekcie na tento rok: rating žiaka a miesta (rating_lekcie je z faza11.sql)
  select coalesce(jsonb_agg(polozka order by l), '[]'::jsonb) into lekcie
  from generate_series(greatest(od_, 1), least(do_, 18)) l,
  lateral (
    with r  as materialized (select * from public.rating_lekcie(l)),
         ja as (select r.body, r.cviceni from r where r.ziak_id = z.id)
    select jsonb_build_object(
      'lekcia', l,
      'body', (select ja.body from ja),
      'cviceni', (select ja.cviceni from ja),
      'pocet_cviceni', public.pocet_cviceni(l),
      'miesto_trieda', (select 1 + (select count(*) from r where r.trieda_id = z.trieda_id and r.body > ja.body) from ja),
      'pocet_trieda', (select count(*) from r where r.trieda_id = z.trieda_id),
      'miesto_skola', (select 1 + (select count(*) from r where r.body > ja.body) from ja),
      'pocet_skola', (select count(*) from r),
      -- fáza 25: koľko ďalších žiakov má presne rovnaký rating (zdieľajú miesto)
      'rovnako_trieda', (select count(*) from r, ja where r.trieda_id = z.trieda_id and r.body = ja.body and r.ziak_id <> z.id),
      'rovnako_skola', (select count(*) from r, ja where r.body = ja.body and r.ziak_id <> z.id)
    ) as polozka
  ) x;

  -- 2) Sieň slávy: rekord každej lekcie 1–18 (null, ak ho ešte nikto nemá)
  select coalesce(jsonb_agg(jsonb_build_object(
           'lekcia', l,
           'meno', rk.meno, 'trieda', rk.trieda, 'rok', rk.skolsky_rok, 'body', rk.body,
           'avatar', (select a.avatar from public.ziaci a where a.id = rk.ziak_id), 
           'moj', rk.ziak_id is not distinct from z.id and rk.ziak_id is not null)
         order by l), '[]'::jsonb) into slava
  from generate_series(1, 18) l
  left join lateral (
    select k.* from public.rekordy_lekcii k
    where k.lekcia = l
    order by k.body desc, k.datum
    limit 1) rk on true;

  -- 3) Test rýchlosti, ktorý práve beží: výsledok žiaka a miesta (rating_testu je z faza12.sql)
  t := public.aktivny_test();
  if t.id is not null then
    with r  as materialized (select * from public.rating_testu(t.id)),
         ja as (select r.rychlost, r.presnost from r where r.ziak_id = z.id)
    select jsonb_build_object(
      'nazov', t.nazov,
      'rychlost', (select ja.rychlost from ja),
      'miesto_trieda', (select 1 + (select count(*) from r where r.trieda_id = z.trieda_id and r.rychlost > ja.rychlost) from ja),
      'pocet_trieda', (select count(*) from r where r.trieda_id = z.trieda_id),
      'miesto_skola', (select 1 + (select count(*) from r where r.rychlost > ja.rychlost) from ja),
      'pocet_skola', (select count(*) from r),
      'rovnako_trieda', (select count(*) from r, ja where r.trieda_id = z.trieda_id and r.rychlost = ja.rychlost and r.ziak_id <> z.id),
      'rovnako_skola', (select count(*) from r, ja where r.rychlost = ja.rychlost and r.ziak_id <> z.id)
    ) into test;
  end if;

  return json_build_object(
    'trieda', tr.nazov,
    'lekcie_od', od_,
    'lekcie_do', do_,
    'lekcie', lekcie,
    'slava_lekcii', slava,
    'test', test,
    'rekord_testu', (select jsonb_build_object('meno', rk.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = rk.ziak_id), 'trieda', rk.trieda, 'rok', rk.skolsky_rok,
                              'rychlost', rk.rychlost, 'moj', rk.ziak_id is not null and rk.ziak_id = z.id)
                     from public.rekordy_testu rk
                     order by rk.rychlost desc, rk.presnost desc, rk.datum
                     limit 1),
    -- 4) Osobné rekordy žiaka zo všetkých jeho výsledkov
    'osobne', (select jsonb_build_object(
        'najrychlejsi_text', max(v.rychlost) filter (where v.druh in ('nahodne', 'kniha')),
        'najlepsi_test', max(v.rychlost) filter (where v.druh = 'test' and v.presnost >= public.min_presnost_testu()),
        'bez_chyby', count(*) filter (where v.chyby = 0),
        'textov', count(*),
        'sekund', coalesce(sum(v.sekundy), 0))
      from public.vysledky v
      where v.ziak_id = z.id and v.stav <> 'odmietnuty')
  );
end;
$$;

revoke execute on function public.rekordy_ziaka(text) from public;
grant  execute on function public.rekordy_ziaka(text) to anon, authenticated;

-- 3) Kto práve píše
create table if not exists public.aktivita (
  ziak_id   uuid primary key references public.ziaci(id) on delete cascade,
  co        text not null check (char_length(co) between 1 and 60),  -- napr. „lekcia 5 / 2“
  od        timestamptz not null default now(),
  posledne  timestamptz not null default now()
);
alter table public.aktivita enable row level security;
drop policy if exists "ucitel vidi aktivitu" on public.aktivita;
create policy "ucitel vidi aktivitu" on public.aktivita
  for select to authenticated
  using (exists (select 1 from public.ziaci z join public.triedy t on t.id = z.trieda_id
                 where z.id = aktivita.ziak_id and t.ucitel_id = (select auth.uid())));
drop policy if exists "vyzaduje overenie z mobilu" on public.aktivita;
create policy "vyzaduje overenie z mobilu" on public.aktivita
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
revoke all on public.aktivita from anon;
revoke insert, update, delete on public.aktivita from authenticated;
grant select on public.aktivita to authenticated;

-- Žiak: „práve píšem …“ (p_co) alebo „skončil som“ (p_co = null). Volá aktivita.js.
create or replace function public.som_aktivny(p_kod text, p_co text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  z   public.ziaci;
  co_ text := left(btrim(regexp_replace(coalesce(p_co, ''), '[[:cntrl:]<>]', '', 'g')), 60);
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return false;
  end if;
  if co_ = '' then
    delete from public.aktivita a where a.ziak_id = z.id;
    return true;
  end if;
  insert into public.aktivita as a (ziak_id, co) values (z.id, co_)
  on conflict (ziak_id) do update
    set od = case when a.co is distinct from excluded.co or a.posledne < now() - interval '2 minutes'
                  then now() else a.od end,
        co = excluded.co,
        posledne = now();
  return true;
end;
$$;
revoke execute on function public.som_aktivny(text, text) from public;
grant  execute on function public.som_aktivny(text, text) to anon, authenticated;

-- Učiteľ dostáva zmeny naživo (ako pri výsledkoch vo faza20.sql)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'aktivita') then
    alter publication supabase_realtime add table public.aktivita;
  end if;
end;
$$;
