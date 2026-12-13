-- =====================================================================
--  Desať Prstov – fáza 18: avatary
--  Spúšťa sa PO súbore faza17.sql:
--  Supabase → SQL Editor → New query → vložiť celý súbor → Run
--  Dá sa spustiť aj viackrát, nič sa tým nepokazí.
--
--  Avatar žiaka je text:
--    'e:🐶'      voľné emoji (môže si ho vybrať každý)
--    'z:liska'   zvieratko úrovne (odomkne úroveň, aj všetky nižšie)
--    'o:zlato'   odznak 🥇 (1. miesto v triede), 'o:koruna' 👑 (rekord školy),
--                'o:hviezda' ⭐ (všetky lekcie tohto roka splnené)
--    'p:drak'    kreslená postavička (za úrovne, úspechy a lekcie na 5 ★)
--  Čo žiak raz odomkne, zapíše sa do tabuľky odomknute_avatary a ostane navždy.
--  Odomykanie vyhodnocuje databáza sama (funkcia odomkni_avatary), takže
--  zamknutý avatar si žiak nevyberie ani cez konzolu.
-- =====================================================================

-- 1) Avatar žiaka a odomknuté avatary
alter table public.ziaci add column if not exists avatar text;
alter table public.ziaci drop constraint if exists ziaci_avatar_check;
alter table public.ziaci add constraint ziaci_avatar_check check (avatar is null or char_length(avatar) between 3 and 40);

create table if not exists public.odomknute_avatary (
  ziak_id  uuid not null references public.ziaci (id) on delete cascade,
  avatar   text not null check (char_length(avatar) between 3 and 40),
  datum    timestamptz not null default now(),
  primary key (ziak_id, avatar)
);

alter table public.odomknute_avatary enable row level security;
revoke all on public.odomknute_avatary from anon, authenticated;
grant select on public.odomknute_avatary to authenticated;

drop policy if exists "ucitel vidi avatary svojich ziakov" on public.odomknute_avatary;
create policy "ucitel vidi avatary svojich ziakov" on public.odomknute_avatary
  for select to authenticated
  using (exists (select 1 from public.ziaci z join public.triedy t on t.id = z.trieda_id
                 where z.id = ziak_id and t.ucitel_id = (select auth.uid())));

-- Rýchlejšie hľadanie výsledkov lekcií (rebríčky a odomykanie)
create index if not exists vysledky_lekcia_idx on public.vysledky (lekcia, ziak_id) where druh = 'lekcia';

-- 2) Voľné emoji (rovnaký zoznam ako VOLNE_EMOJI v avatary.js)
create or replace function public.volne_avatary()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['e:🐶','e:🐱','e:🐭','e:🐹','e:🐻','e:🐼','e:🐨','e:🐯','e:🦁','e:🐮',
               'e:🐷','e:🐸','e:🐵','e:🐔','e:🐧','e:🐙','e:🐳','e:🐞','e:🦋','e:🐝',
               'e:😎','e:🤠','e:👻','e:👽','e:🌻','e:🍕','e:⚽','e:🏀','e:🎸','e:🚀'];
$$;

-- 3) Úroveň žiaka v databáze: rovnaký výpočet ako v urovne.js
--    (priemer N najlepších textov a testov s presnosťou aspoň X %, bez lekcií
--    a podozrivých; nastavenie učiteľa, inak predvolené). Vráti index 0 = Slimáčik … 9 = Sokol.
create or replace function public.index_urovne(p_ziak_id uuid)
returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  zvierata text[] := array['slimak','korytnacka','jezko','zajko','vevericka','liska','jelen','kon','gepard','sokol'];
  hranice  int[]  := array[0, 10, 15, 20, 25, 30, 35, 40, 50, 60];
  vlastne  int[];
  n        jsonb;
  min_presnost int := 90;
  min_pocet    int := 3;
  od_      int;
  priemer  numeric;
  vysledok int := 0;
begin
  select nu.obsah into n
  from public.ziaci z
  join public.triedy t on t.id = z.trieda_id
  join public.nastavenia_urovni nu on nu.ucitel_id = t.ucitel_id
  where z.id = p_ziak_id;

  if n is not null and jsonb_typeof(n) = 'object' then
    if (n ->> 'presnost') ~ '^[0-9]{1,3}$' and (n ->> 'presnost')::int <= 100 then min_presnost := (n ->> 'presnost')::int; end if;
    if (n ->> 'pocet') ~ '^[0-9]{1,2}$' and (n ->> 'pocet')::int between 1 and 20 then min_pocet := (n ->> 'pocet')::int; end if;
    -- Hranice učiteľa: rovnako ako zlucUrovne v urovne.js (neplatné = predvolené; ak nestúpajú, všetky predvolené)
    vlastne := hranice;
    for i in 2 .. 10 loop
      select (u ->> 'od')::int into od_
      from jsonb_array_elements(case when jsonb_typeof(n -> 'urovne') = 'array' then n -> 'urovne' else '[]'::jsonb end) u
      where jsonb_typeof(u) = 'object' and u ->> 'zviera' = zvierata[i]
        and (u ->> 'od') ~ '^[0-9]{1,3}$' and (u ->> 'od')::int between 1 and 300
      limit 1;
      if od_ is not null then vlastne[i] := od_; end if;
      od_ := null;
    end loop;
    if (select bool_and(vlastne[i] > vlastne[i - 1]) from generate_series(2, 10) i) then
      hranice := vlastne;
    end if;
  end if;

  select round(coalesce(sum(x.r), 0) / min_pocet, 1) into priemer
  from (select v.rychlost r from public.vysledky v
        where v.ziak_id = p_ziak_id and v.druh in ('nahodne', 'kniha', 'test')
          and v.stav = 'ok' and v.presnost >= min_presnost
        order by v.rychlost desc
        limit min_pocet) x;

  for i in 1 .. 10 loop
    if priemer >= hranice[i] then vysledok := i - 1; end if;
  end loop;
  return vysledok;
end;
$$;
revoke execute on function public.index_urovne(uuid) from public, anon, authenticated;

-- 4) Odomkne avatary, ktoré si žiak zaslúžil (už odomknuté ostanú).
--    Volá sa po každom výsledku (moje_avatary) a po potvrdení podozrivého výsledku.
create or replace function public.odomkni_avatary(p_ziak_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  zvierata  text[] := array['slimak','korytnacka','jezko','zajko','vevericka','liska','jelen','kon','gepard','sokol'];
  -- postavičky za lekcie 1–18 (rovnaké ako POSTAVICKY_LEKCII v avatary.js)
  postavy   text[] := array['jednorozec','drak','snehuliak','astronautka','hasic','elf','rytier','trpaslik','pirat',
                            'vila','ninja','balerina','obor','carodejnica','dlhan','kuzelnik','detektiv','robot'];
  z         public.ziaci;
  tr        public.triedy;
  uroven    int;
  nove      text[] := '{}';
  od_       int;
  do_       int;
  potrebna  int;
  l         int;
begin
  select * into z from public.ziaci where id = p_ziak_id;
  if z.id is null then return; end if;
  select * into tr from public.triedy where id = z.trieda_id;

  -- a) Úroveň: jej zvieratko a všetky nižšie + postavičky za vyššie úrovne
  uroven := public.index_urovne(z.id);
  for i in 1 .. uroven + 1 loop
    nove := nove || ('z:' || zvierata[i]);
  end loop;
  if uroven >= 3 then nove := nove || 'p:skejtak'::text; end if;      -- Zajko
  if uroven >= 5 then nove := nove || 'p:bezkyna'::text; end if;      -- Líška
  if uroven >= 7 then nove := nove || 'p:pilot'::text; end if;        -- Kôň
  if uroven >= 8 then nove := nove || 'p:pretekar'::text; end if;     -- Gepard
  if uroven >= 9 then nove := nove || 'p:superhrdina'::text; end if;  -- Sokol

  -- b) 1. miesto v triede v niektorej lekcii (rebríček ako v rebricek_lekcie) alebo v bežiacom teste
  if z.aktivny and (
       exists (
         select 1
         from (select distinct v.lekcia from public.vysledky v
               where v.ziak_id = z.id and v.druh = 'lekcia' and v.stav = 'ok') moje
         cross join lateral (
           select r.ziak_id, r.body from public.rating_lekcie(moje.lekcia) r
           where r.trieda_id = z.trieda_id
           order by r.body desc
           limit 1) prvy
         where prvy.ziak_id = z.id and prvy.body > 0
           and not exists (select 1 from public.rating_lekcie(moje.lekcia) r2
                           where r2.trieda_id = z.trieda_id and r2.ziak_id <> z.id and r2.body >= prvy.body))
       or exists (
         select 1 from public.rating_testu((public.aktivny_test()).id) r
         where r.ziak_id = z.id
           and not exists (select 1 from public.rating_testu((public.aktivny_test()).id) r2
                           where r2.trieda_id = z.trieda_id and r2.ziak_id <> z.id and r2.rychlost >= r.rychlost))) then
    nove := nove || array['o:zlato', 'p:sampion'];
  end if;

  -- c) Rekord školy (sieň slávy, rovnaké poradie ako v rebríčkoch)
  if exists (select 1 from generate_series(1, 18) lk
             cross join lateral (select k.ziak_id from public.rekordy_lekcii k
                                 where k.lekcia = lk order by k.body desc, k.datum limit 1) rk
             where rk.ziak_id = z.id) then
    nove := nove || array['o:koruna', 'p:kral'];
  end if;
  if (select k.ziak_id from public.rekordy_testu k
      order by k.rychlost desc, k.presnost desc, k.datum limit 1) = z.id then
    nove := nove || array['o:koruna', 'p:kralovna'];
  end if;

  -- d) Lekcie: 5 ★ = každé cvičenie na 100 % (alebo na potrebnú presnosť, ak je 100)
  select coalesce(d.lekcie_od, public.predvolene_lekcie_od(tr.rocnik)),
         coalesce(d.lekcie_do, public.predvolene_lekcie_do(tr.rocnik)),
         coalesce(d.presnost, public.predvolena_presnost(tr.rocnik))
    into od_, do_, potrebna
  from (select 1) x
  left join public.dlzky_rocnikov d on d.ucitel_id = tr.ucitel_id and d.rocnik = tr.rocnik;

  for l in 1 .. 18 loop
    if (select count(*) from (
          select v.cvicenie from public.vysledky v
          where v.ziak_id = z.id and v.druh = 'lekcia' and v.lekcia = l and v.stav <> 'odmietnuty'
            and v.cvicenie between 1 and public.pocet_cviceni(l)
          group by v.cvicenie
          having max(v.presnost) >= 100) c) = public.pocet_cviceni(l) then
      nove := nove || ('p:' || postavy[l]);
    end if;
  end loop;

  -- e) Všetky lekcie tohto roka splnené (každé cvičenie aspoň 1 ★, ako v aplikácii)
  if do_ > 0 and not exists (
       select 1 from generate_series(greatest(od_, 1), do_) lk
       cross join lateral generate_series(1, public.pocet_cviceni(lk)) c
       where coalesce((select max(v.presnost) from public.vysledky v
                       where v.ziak_id = z.id and v.druh = 'lekcia' and v.lekcia = lk
                         and v.cvicenie = c and v.stav <> 'odmietnuty'), -1) < potrebna) then
    nove := nove || array['o:hviezda', 'p:hviezdar'];
  end if;

  -- f) Celá kniha dopísaná (každá kapitola po posledné slovo)
  if exists (
       select 1 from public.knihy k
       where public.kniha_pre_triedu(k.id, z.trieda_id)
         and exists (select 1 from public.kapitoly kap where kap.kniha_id = k.id)
         and not exists (
           select 1 from public.kapitoly kap
           left join public.postup_kapitol p on p.kapitola_id = kap.id and p.ziak_id = z.id
           where kap.kniha_id = k.id
             and coalesce(p.pozicia, 0) < coalesce(array_length(regexp_split_to_array(btrim(kap.text), '\s+'), 1), 0))) then
    nove := nove || 'p:knihomol'::text;
  end if;

  insert into public.odomknute_avatary (ziak_id, avatar)
  select z.id, a from unnest(nove) a
  on conflict do nothing;
end;
$$;
revoke execute on function public.odomkni_avatary(uuid) from public, anon, authenticated;

-- 5) Pre žiaka: vyhodnotí odomykanie a vráti jeho avatar a odomknuté avatary
create or replace function public.moje_avatary(p_kod text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  z public.ziaci;
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return null;
  end if;
  perform public.odomkni_avatary(z.id);
  return json_build_object(
    'avatar', z.avatar,
    'odomknute', coalesce((select json_agg(o.avatar order by o.datum, o.avatar)
                           from public.odomknute_avatary o where o.ziak_id = z.id), '[]'::json));
end;
$$;
revoke execute on function public.moje_avatary(text) from public;
grant  execute on function public.moje_avatary(text) to anon, authenticated;

-- 6) Žiak si vyberie avatar (null = bez avatara). Len voľný alebo odomknutý.
create or replace function public.nastav_avatar(p_kod text, p_avatar text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  z public.ziaci;
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return false;
  end if;
  if p_avatar is not null
     and not p_avatar = any (public.volne_avatary())
     and not exists (select 1 from public.odomknute_avatary o where o.ziak_id = z.id and o.avatar = p_avatar) then
    return false;
  end if;
  update public.ziaci set avatar = p_avatar where id = z.id;
  return true;
end;
$$;
revoke execute on function public.nastav_avatar(text, text) from public;
grant  execute on function public.nastav_avatar(text, text) to anon, authenticated;

-- 7) Potvrdenie podozrivého výsledku učiteľom odomkne aj avatary (inak ako vo faza16.sql)
create or replace function public.potvrd_vysledok(p_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v  public.vysledky;
  z  public.ziaci;
  tr public.triedy;
begin
  select v2.* into v
  from public.vysledky v2
  join public.ziaci z2 on z2.id = v2.ziak_id
  join public.triedy t2 on t2.id = z2.trieda_id
  where v2.id = p_id and v2.stav = 'podozrivy' and t2.ucitel_id = (select auth.uid());
  if v.id is null then
    return false;
  end if;

  update public.vysledky set stav = 'ok', na_potvrdenie = false where id = v.id;
  select * into z from public.ziaci where id = v.ziak_id;
  select * into tr from public.triedy where id = z.trieda_id;

  if v.druh = 'lekcia' then
    perform public.zapis_rekord_lekcie(v.ziak_id, v.lekcia);
  end if;
  if v.druh = 'test' and v.presnost >= public.min_presnost_testu() and z.aktivny then
    insert into public.rekordy_testu as rk (ziak_id, ucitel_id, skolsky_rok, meno, trieda, rychlost, presnost)
    values (z.id, tr.ucitel_id, public.skolsky_rok(v.datum), z.meno, tr.nazov, v.rychlost, v.presnost)
    on conflict (ziak_id, skolsky_rok) do update
      set rychlost = excluded.rychlost, presnost = excluded.presnost,
          meno = excluded.meno, trieda = excluded.trieda, datum = now()
      where excluded.rychlost > rk.rychlost
         or (excluded.rychlost = rk.rychlost and excluded.presnost > rk.presnost);
  end if;
  perform public.odomkni_avatary(v.ziak_id); -- fáza 18: avatary za potvrdený výsledok
  return true;
end;
$$;

revoke execute on function public.potvrd_vysledok(bigint) from public, anon;
grant  execute on function public.potvrd_vysledok(bigint) to authenticated;

-- 8) Rebríček lekcie: aj avatar žiaka pred tebou a rekordéra (inak ako vo faza11b.sql)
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

-- 9) Test pre žiaka: aj avatary (inak ako vo faza16.sql)
create or replace function public.test_pre_ziaka(p_kod text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  z public.ziaci;
  tr public.triedy;
  t public.testy_rychlosti;
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return null;
  end if;
  select * into tr from public.triedy where id = z.trieda_id;
  t := public.aktivny_test();

  return (
    with r  as (select * from public.rating_testu(t.id)),          -- celá škola
         rt as (select * from r where r.trieda_id = z.trieda_id),  -- trieda žiaka
         ja as (select r.rychlost, r.presnost from r where r.ziak_id = z.id)
    select json_build_object(
      'min_presnost', public.min_presnost_testu(),
      'test', case when t.id is null then null else
        json_build_object('id', t.id, 'nazov', t.nazov, 'text', t.text, 'od', t.od_dna, 'do', t.do_dna) end,
      'pokusov', (select count(*) from public.vysledky v
                  where v.ziak_id = z.id and v.druh = 'test' and v.test_id = t.id
                    and v.stav <> 'odmietnuty'),
      'ja', (select json_build_object('rychlost', ja.rychlost, 'presnost', ja.presnost) from ja),
      'trieda', json_build_object(
        'nazov', tr.nazov,
        'pocet', (select count(*) from rt),
        'miesto', (select 1 + (select count(*) from rt where rt.rychlost > ja.rychlost) from ja),
        'pred', (select json_build_object('meno', p.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = p.ziak_id), 'rychlost', p.rychlost,
                          'miesto', 1 + (select count(*) from rt q where q.rychlost > p.rychlost))
                 from rt p, ja where p.rychlost > ja.rychlost
                 order by p.rychlost, p.meno limit 1)),
      'skola', json_build_object(
        'pocet', (select count(*) from r),
        'miesto', (select 1 + (select count(*) from r where r.rychlost > ja.rychlost) from ja),
        'pred', (select json_build_object('meno', p.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = p.ziak_id), 'rychlost', p.rychlost,
                          'miesto', 1 + (select count(*) from r q where q.rychlost > p.rychlost))
                 from r p, ja where p.rychlost > ja.rychlost
                 order by p.rychlost, p.meno limit 1)),
      -- Sieň slávy: najrýchlejší všetkých čias (pri rovnosti ten, kto to dosiahol skôr)
      'rekord', (select json_build_object('meno', rk.meno, 'avatar', (select a.avatar from public.ziaci a where a.id = rk.ziak_id), 'trieda', rk.trieda,
                          'rok', rk.skolsky_rok, 'rychlost', rk.rychlost, 'presnost', rk.presnost)
                 from public.rekordy_testu rk
                 order by rk.rychlost desc, rk.presnost desc, rk.datum
                 limit 1)
    )
  );
end;
$$;

revoke execute on function public.test_pre_ziaka(text) from public;
grant  execute on function public.test_pre_ziaka(text) to anon, authenticated;

-- 10) Rekordy žiaka: aj avatary rekordérov (inak ako vo faza16.sql)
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
      'pocet_skola', (select count(*) from r)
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
      'pocet_skola', (select count(*) from r)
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

-- 11) Údaje pre žiaka: aj jeho avatar (inak ako vo faza17.sql)
create or replace function public.udaje_pre_ziaka(p_kod text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  z  public.ziaci;
  tr public.triedy;
  d  public.dlzky_rocnikov;
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null then
    return null;
  end if;
  select * into tr from public.triedy where id = z.trieda_id;
  select * into d from public.dlzky_rocnikov
  where ucitel_id = tr.ucitel_id and rocnik = tr.rocnik;

  return json_build_object(
    'rocnik', tr.rocnik,
    'slov', coalesce(d.slov, public.predvolena_dlzka(tr.rocnik)),
    'presnost', coalesce(d.presnost, public.predvolena_presnost(tr.rocnik)),
    'lekcie_od', coalesce(d.lekcie_od, public.predvolene_lekcie_od(tr.rocnik)),
    'lekcie_do', coalesce(d.lekcie_do, public.predvolene_lekcie_do(tr.rocnik)),
    -- Úrovne a zvieratká (fáza 17): nastavenie učiteľa, null = predvolené z aplikácie
    'avatar', z.avatar, -- fáza 18
    'urovne', (select n.obsah from public.nastavenia_urovni n where n.ucitel_id = tr.ucitel_id),
    'texty', coalesce((
      select json_agg(json_build_object(
               'id', t.id, 'nazov', t.nazov, 'text', t.text,
               'autor', t.autor, 'zdroj', t.zdroj)
             order by t.vytvorene)
      from public.texty t
      where t.ucitel_id = tr.ucitel_id
        and (tr.rocnik is null or tr.rocnik = any(t.rocniky))), '[]'::json),
    'knihy', coalesce((
      select json_agg(json_build_object(
               'id', k.id, 'nazov', k.nazov, 'autor', k.autor, 'zdroj', k.zdroj,
               'kapitoly', coalesce((
                 select json_agg(json_build_object(
                          'id', kap.id,
                          'nazov', kap.nazov,
                          'slov', coalesce(array_length(regexp_split_to_array(btrim(kap.text), '\s+'), 1), 0))
                        order by kap.poradie, kap.vytvorene)
                 from public.kapitoly kap
                 where kap.kniha_id = k.id and not kap.koncept), '[]'::json))
             order by k.vytvorene)
      from public.knihy k
      where public.kniha_pre_triedu(k.id, tr.id)
        and exists (select 1 from public.kapitoly kap
                    where kap.kniha_id = k.id and not kap.koncept)), '[]'::json),
    'postup', coalesce((
      select json_object_agg(p.kapitola_id, p.pozicia)
      from public.postup_kapitol p
      where p.ziak_id = z.id), '{}'::json),
    -- Najlepšia presnosť v každom cvičení: {"6-2": 95, ...} (lekcia-cvičenie)
    'postup_lekcii', coalesce((
      select json_object_agg(v.lekcia || '-' || v.cvicenie, v.presnost)
      from (select lekcia, cvicenie, max(presnost) as presnost
            from public.vysledky
            where ziak_id = z.id and druh = 'lekcia' and lekcia is not null
              and stav <> 'odmietnuty'
            group by lekcia, cvicenie) v), '{}'::json)
  );
end;
$$;

revoke execute on function public.udaje_pre_ziaka(text) from public;
grant  execute on function public.udaje_pre_ziaka(text) to anon, authenticated;

-- 12) Doterajšie úspechy: odomkneme avatary všetkým žiakom hneď
select count(*) as ziakov from (select public.odomkni_avatary(z.id) from public.ziaci z) x;
