-- =====================================================================
--  Desať Prstov – fáza 16: ochrana proti podvodu
--  Spúšťa sa PO súbore faza14.sql:
--  Supabase → SQL Editor → New query → vložiť celý súbor → Run
--  Dá sa spustiť aj viackrát, nič sa tým nepokazí.
--
--  Rýchlosť a presnosť počíta prehliadač žiaka, takže šikovný žiak by mohol
--  databáze poslať vymyslené čísla. Databáza preto každý výsledok skontroluje
--  a uloží ho s jedným z troch stavov:
--    ok          – všetko v poriadku, ráta sa všade ako doteraz
--    podozrivy   – rýchlosť nad 90 slov/min alebo veľký skok oproti doterajšiemu
--                  najlepšiemu výsledku. Žiak ho vidí normálne, ale do rebríčkov
--                  a siene slávy sa nezapočíta, kým ho učiteľ nepotvrdí.
--                  (na_potvrdenie = true len vtedy, keď by výsledok niečo zmenil:
--                  test, ktorý práve beží, alebo lekcia v rozsahu ročníka)
--    odmietnuty  – nemožné čísla. Uloží sa len pre učiteľa, žiak ho nikde
--                  nevidí a nikam sa nezapočíta (ani štatistika klávesov).
--  Žiakovi sa odmietnutie neoznámi. Až od 3. odmietnutého výsledku za deň
--  dostane hlášku „Niečo sa pokazilo“, akoby bola stránka pokazená.
--  Dôvod podozrenia alebo odmietnutia je v stĺpci dovod (vidí ho len učiteľ).
-- =====================================================================

-- 1) Stav výsledku, dôvod a či čaká na potvrdenie učiteľom
alter table public.vysledky
  add column if not exists stav text not null default 'ok',
  add column if not exists dovod text,
  add column if not exists na_potvrdenie boolean not null default false;
alter table public.vysledky drop constraint if exists vysledky_stav_check;
alter table public.vysledky
  add constraint vysledky_stav_check check (stav in ('ok', 'podozrivy', 'odmietnuty'));
create index if not exists vysledky_na_potvrdenie_idx on public.vysledky (ziak_id) where na_potvrdenie;

-- 2) Hranice (na jednom mieste, aby sa dali ľahko zmeniť)
create or replace function public.limity_kontroly()
returns table (nemozna_rychlost int, podozriva_rychlost int, skok_slov int, skok_percent int,
               min_vysledkov_na_skok int, max_vysledkov_za_minutu int, odmietnutych_do_hlasky int)
language sql
immutable
set search_path = ''
as $$
  select 120,  -- nad 120 slov/min = nemožné (odmietne sa)
         90,   -- nad 90 slov/min = podozrivé
         10,   -- skok: o viac ako 10 slov/min ...
         30,   -- ... a zároveň o viac ako 30 % nad doterajším najlepším
         5,    -- skok sa posudzuje, až keď má žiak aspoň 5 výsledkov v skupine
         10,   -- viac ako 10 výsledkov za minútu = nemožné
         3;    -- od 3. odmietnutého výsledku za deň dostane žiak hlášku „Niečo sa pokazilo“
$$;
revoke execute on function public.limity_kontroly() from public, anon, authenticated;

-- 3) Kontrola výsledku: vráti stav, dôvod a či čaká na potvrdenie.
--    Volá ju uloz_vysledok už s overeným druhom (test len bežiaci, kapitola len triedy žiaka).
--    Skupiny na porovnanie skoku: test, lekcie, ostatné (náhodné texty a knihy).
create or replace function public.posud_vysledok(
  p_ziak_id uuid, p_druh text, p_rychlost int, p_presnost int, p_chyby int, p_sekundy int,
  p_klavesy jsonb, p_kapitola_id uuid, p_lekcia int, p_test_id uuid)
returns table (stav text, dovod text, na_potvrdenie boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  lim       record;
  nemozne   text[] := '{}';
  podozrive text[] := '{}';
  uderov    bigint;   -- všetky údery v texte (aj chybné), zo štatistiky klávesov
  chybnych  bigint;
  zlych_kl  int;
  znakov    numeric;  -- koľko správnych znakov vychádza z rýchlosti a času
  dlzka     int;      -- dĺžka textu (pri teste a knihe ju databáza pozná)
  najlepsi  int;
  pocet     int;
  tr        public.triedy;
  od_       int;
  do_       int;
  ide_o_rebricek boolean := false;
begin
  select * into lim from public.limity_kontroly();

  -- a) Nemožné čísla
  if p_rychlost is null or p_rychlost < 0 or p_rychlost > lim.nemozna_rychlost then
    nemozne := nemozne || format('rýchlosť %s slov/min', p_rychlost);
  end if;
  if p_presnost is null or p_presnost not between 0 and 100 then
    nemozne := nemozne || format('presnosť %s %%', p_presnost);
  end if;
  if p_chyby is null or p_chyby < 0 then
    nemozne := nemozne || format('%s chýb', p_chyby);
  end if;
  if p_sekundy is null or p_sekundy < 1 then
    nemozne := nemozne || format('čas %s s', p_sekundy);
  end if;

  -- b) Štatistika klávesov musí sedieť s chybami a presnosťou
  select coalesce(sum((value ->> 'spolu')::bigint), 0),
         coalesce(sum((value ->> 'chyby')::bigint), 0),
         count(*) filter (where (value ->> 'chyby')::bigint > (value ->> 'spolu')::bigint
                             or (value ->> 'chyby')::bigint < 0)
    into uderov, chybnych, zlych_kl
  from jsonb_each(case when jsonb_typeof(p_klavesy) = 'object' then p_klavesy else '{}'::jsonb end)
  where jsonb_typeof(value) = 'object'
    and (value ->> 'spolu') ~ '^-?[0-9]{1,9}$' and (value ->> 'chyby') ~ '^-?[0-9]{1,9}$';

  if uderov <= 0 then
    nemozne := nemozne || 'chýba štatistika klávesov'::text;
  else
    if zlych_kl > 0 then
      nemozne := nemozne || 'štatistika klávesov nedáva zmysel'::text;
    end if;
    if p_chyby is not null and chybnych <> p_chyby then
      nemozne := nemozne || format('chyby nesedia s klávesmi (%s, klávesy %s)', p_chyby, chybnych);
    end if;
    if p_presnost is not null and abs(round((uderov - chybnych) * 100.0 / uderov) - p_presnost) > 1 then
      nemozne := nemozne || format('presnosť nesedí s klávesmi (%s %%, klávesy %s %%)',
                                   p_presnost, round((uderov - chybnych) * 100.0 / uderov));
    end if;
    if p_sekundy is not null and uderov > p_sekundy * 20 + 20 then
      nemozne := nemozne || format('%s úderov za %s s', uderov, p_sekundy);
    end if;
  end if;

  -- c) Rýchlosť × čas = počet správnych znakov (1 slovo = 5 znakov).
  --    Nesmie ich byť viac, ako žiak správne udrel, ani viac, ako má text.
  znakov := coalesce(p_rychlost, 0) * coalesce(p_sekundy, 0) / 12.0;
  if uderov > 0 and znakov > (uderov - chybnych) * 1.15 + 10 then
    nemozne := nemozne || format('rýchlosť nesedí s počtom úderov (%s znakov, správnych úderov %s)',
                                 round(znakov), uderov - chybnych);
  end if;
  if p_druh = 'test' then
    select char_length(t.text) into dlzka from public.testy_rychlosti t where t.id = p_test_id;
    if p_sekundy > 61 then
      nemozne := nemozne || format('test trval %s s', p_sekundy);
    end if;
  elsif p_druh = 'kniha' then
    select char_length(k.text) into dlzka from public.kapitoly k where k.id = p_kapitola_id;
  end if;
  dlzka := coalesce(dlzka, 3000);
  if znakov > dlzka * 1.1 + 10 then
    nemozne := nemozne || format('%s znakov, text má len %s', round(znakov), dlzka);
  end if;

  -- d) Priveľa výsledkov naraz
  if (select count(*) from public.vysledky v
      where v.ziak_id = p_ziak_id and v.datum > now() - interval '1 minute') >= lim.max_vysledkov_za_minutu then
    nemozne := nemozne || format('viac ako %s výsledkov za minútu', lim.max_vysledkov_za_minutu);
  end if;
  if p_druh = 'test' and exists (
      select 1 from public.vysledky v
      where v.ziak_id = p_ziak_id and v.druh = 'test' and v.stav <> 'odmietnuty'
        and v.datum > now() - interval '55 seconds') then
    nemozne := nemozne || 'dva testy za menej ako minútu'::text;
  end if;

  if cardinality(nemozne) > 0 then
    return query select 'odmietnuty'::text, array_to_string(nemozne, '; '), false;
    return;
  end if;

  -- e) Podozrivé: nad 90 slov/min alebo veľký skok v rovnakej skupine
  if p_rychlost > lim.podozriva_rychlost then
    podozrive := podozrive || format('rýchlosť %s slov/min (nad %s)', p_rychlost, lim.podozriva_rychlost);
  end if;
  select max(v.rychlost), count(*) into najlepsi, pocet
  from public.vysledky v
  where v.ziak_id = p_ziak_id and v.stav = 'ok'
    and case when p_druh in ('test', 'lekcia') then v.druh = p_druh
             else v.druh in ('nahodne', 'kniha') end;
  if pocet >= lim.min_vysledkov_na_skok
     and p_rychlost > najlepsi + lim.skok_slov
     and p_rychlost > najlepsi * (100 + lim.skok_percent) / 100.0 then
    podozrive := podozrive || format('skok z %s na %s slov/min', najlepsi, p_rychlost);
  end if;

  if cardinality(podozrive) = 0 then
    return query select 'ok'::text, null::text, false;
    return;
  end if;

  -- Potvrdenie treba len tam, kde by výsledok niečo zmenil v rebríčku alebo sieni slávy
  if p_druh = 'test' then
    ide_o_rebricek := p_presnost >= public.min_presnost_testu();
  elsif p_druh = 'lekcia' then
    select t.* into tr from public.triedy t join public.ziaci z on z.trieda_id = t.id where z.id = p_ziak_id;
    select coalesce(d.lekcie_od, public.predvolene_lekcie_od(tr.rocnik)),
           coalesce(d.lekcie_do, public.predvolene_lekcie_do(tr.rocnik))
      into od_, do_
    from (select 1) x
    left join public.dlzky_rocnikov d on d.ucitel_id = tr.ucitel_id and d.rocnik = tr.rocnik;
    ide_o_rebricek := p_lekcia between od_ and do_;
  end if;
  return query select 'podozrivy'::text, array_to_string(podozrive, '; '), ide_o_rebricek;
end;
$$;
revoke execute on function public.posud_vysledok(uuid, text, int, int, int, int, jsonb, uuid, int, uuid)
  from public, anon, authenticated;

-- 4) Uloženie výsledku s kontrolou (inak rovnaké ako vo faza12.sql).
--    Vráti true; false len vtedy, keď má žiak dnes priveľa odmietnutých výsledkov
--    (stránka vtedy napíše „Niečo sa pokazilo, skús to ešte raz“).
create or replace function public.uloz_vysledok(
  p_kod            text,
  p_text_zaciatok  text,
  p_rychlost       int,
  p_presnost       int,
  p_chyby          int,
  p_sekundy        int,
  p_klavesy        jsonb,
  p_druh           text default 'nahodne',  -- 'nahodne', 'kniha', 'lekcia', 'test'
  p_kapitola_id    uuid default null,       -- pri knihe: ktorá kapitola
  p_lekcia         int  default null,       -- pri lekcii: číslo lekcie
  p_cvicenie       int  default null,       -- pri lekcii: číslo cvičenia
  p_test_id        uuid default null        -- pri teste: ktorý test
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  z   public.ziaci;
  tr  public.triedy;
  k   record;
  p   record;
  rok text := public.skolsky_rok(now());
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null then
    raise exception 'Neplatný kód';
  end if;
  select * into tr from public.triedy where id = z.trieda_id;

  p_druh := coalesce(p_druh, 'nahodne');
  if p_druh not in ('nahodne', 'kniha', 'lekcia', 'test') then
    p_druh := 'nahodne';
  end if;

  -- Kapitolu uložíme len vtedy, ak ju trieda žiaka naozaj má
  if p_druh <> 'kniha' or (p_kapitola_id is not null and not exists (
    select 1 from public.kapitoly kap
    where kap.id = p_kapitola_id and public.kniha_pre_triedu(kap.kniha_id, z.trieda_id))) then
    p_kapitola_id := null;
  end if;

  -- Lekcia musí mať platné číslo lekcie aj cvičenia, inak je to bežný text
  if p_druh = 'lekcia' and (p_lekcia is null or p_lekcia not between 1 and 99
                            or p_cvicenie is null or p_cvicenie not between 1 and 9) then
    p_druh := 'nahodne';
  end if;
  if p_druh <> 'lekcia' then
    p_lekcia := null;
    p_cvicenie := null;
  end if;

  -- Test sa ráta len vtedy, ak práve beží (inak je to bežný text).
  -- 5 minút tolerancie: pokus začatý tesne pred polnocou posledného dňa sa ešte ráta.
  if p_druh = 'test' and (p_test_id is null or not exists (
    select 1 from public.testy_rychlosti t
    where t.id = p_test_id
      and (public.dnes() between t.od_dna and t.do_dna
           or (now() at time zone 'Europe/Bratislava' - interval '5 minutes')::date = t.do_dna))) then
    p_druh := 'nahodne';
  end if;
  if p_druh <> 'test' then
    p_test_id := null;
  end if;

  -- Kontrola výsledku (fáza 16)
  select * into p from public.posud_vysledok(z.id, p_druh, p_rychlost, p_presnost, p_chyby, p_sekundy,
                                             p_klavesy, p_kapitola_id, p_lekcia, p_test_id);

  -- Odmietnutý výsledok môže mať čísla mimo povoleného rozsahu tabuľky:
  -- uložíme ho orezaný (skutočné čísla sú v dôvode)
  insert into public.vysledky (ziak_id, text_zaciatok, rychlost, presnost, chyby, sekundy,
                               druh, kapitola_id, lekcia, cvicenie, test_id, stav, dovod, na_potvrdenie)
  values (z.id, left(p_text_zaciatok, 60),
          least(greatest(coalesce(p_rychlost, 0), 0), 1000),
          least(greatest(coalesce(p_presnost, 0), 0), 100),
          greatest(coalesce(p_chyby, 0), 0),
          least(greatest(coalesce(p_sekundy, 0), 0), 100000),
          p_druh, p_kapitola_id, p_lekcia, p_cvicenie, p_test_id, p.stav, p.dovod, p.na_potvrdenie);

  if p.stav = 'odmietnuty' then
    -- Potichu: žiak sa to nedozvie. Až keď ich má dnes priveľa, „stránka sa pokazí“.
    return (select count(*) from public.vysledky v
            where v.ziak_id = z.id and v.stav = 'odmietnuty'
              and (v.datum at time zone 'Europe/Bratislava')::date = public.dnes())
           < (select odmietnutych_do_hlasky from public.limity_kontroly());
  end if;

  -- Sieň slávy len z výsledkov, ktoré sú v poriadku (podozrivé až po potvrdení učiteľom)
  if p.stav = 'ok' then
    -- Sieň slávy lekcie: nový rating žiaka v lekcii (ak je lekcia v rozsahu jeho ročníka)
    if p_druh = 'lekcia' then
      perform public.zapis_rekord_lekcie(z.id, p_lekcia);
    end if;

    -- Sieň slávy testu: platný pokus (dosť presný) lepší ako doterajší v tomto roku
    if p_druh = 'test' and p_presnost >= public.min_presnost_testu() and z.aktivny then
      insert into public.rekordy_testu as rk (ziak_id, ucitel_id, skolsky_rok, meno, trieda, rychlost, presnost)
      values (z.id, tr.ucitel_id, rok, z.meno, tr.nazov, p_rychlost, p_presnost)
      on conflict (ziak_id, skolsky_rok) do update
        set rychlost = excluded.rychlost, presnost = excluded.presnost,
            meno = excluded.meno, trieda = excluded.trieda, datum = now()
        where excluded.rychlost > rk.rychlost
           or (excluded.rychlost = rk.rychlost and excluded.presnost > rk.presnost);
    end if;
  end if;

  -- Pripočítanie štatistiky klávesov (najviac 200 rôznych znakov naraz)
  for k in
    select key, value
    from jsonb_each(coalesce(p_klavesy, '{}'::jsonb))
    where char_length(key) = 1 and jsonb_typeof(value) = 'object'
    limit 200
  loop
    insert into public.statistika_klavesov as s (ziak_id, znak, spolu, chyby)
    values (
      z.id,
      k.key,
      least(greatest(coalesce((k.value ->> 'spolu')::int, 0), 0), 10000),
      least(greatest(coalesce((k.value ->> 'chyby')::int, 0), 0), 10000)
    )
    on conflict (ziak_id, znak) do update
      set spolu = s.spolu + excluded.spolu,
          chyby = s.chyby + excluded.chyby;
  end loop;

  return true;
end;
$$;

revoke execute on function public.uloz_vysledok(text, text, int, int, int, int, jsonb, text, uuid, int, int, uuid) from public;
grant  execute on function public.uloz_vysledok(text, text, int, int, int, int, jsonb, text, uuid, int, int, uuid) to anon, authenticated;

-- 5) Učiteľ potvrdí podozrivý výsledok: odteraz sa ráta všade, aj do siene slávy.
--    Len výsledky žiakov z jeho tried.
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
  return true;
end;
$$;

revoke execute on function public.potvrd_vysledok(bigint) from public, anon;
grant  execute on function public.potvrd_vysledok(bigint) to authenticated;

-- =====================================================================
--  6) Doterajšie funkcie, ktoré teraz rátajú len výsledky v poriadku
--     (rebríčky, sieň slávy) alebo vynechajú odmietnuté (žiakove výsledky,
--     hviezdy v lekciách, počet pokusov). Inak sú rovnaké ako predtým.
-- =====================================================================

-- Rating lekcie (faza11.sql): len výsledky v poriadku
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
         round(sum(n.body) / public.pocet_cviceni(p_lekcia), 1),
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

-- Rating žiaka v lekcii za školský rok (faza11b.sql): len výsledky v poriadku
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
  select round(sum(n.body) / public.pocet_cviceni(p_lekcia), 1),
         round(avg(n.rychlost))::int,
         round(avg(n.presnost))::int
  from najlepsie n
  having count(*) > 0;
$$;

revoke execute on function public.rating_ziaka_v_roku(uuid, int, text) from public, anon, authenticated;

-- Najlepší test žiaka za školský rok (faza12.sql): len výsledky v poriadku
create or replace function public.najlepsi_test_v_roku(p_ziak_id uuid, p_rok text)
returns table (rychlost int, presnost int)
language sql
stable
set search_path = ''
as $$
  select v.rychlost, v.presnost
  from public.vysledky v
  where v.ziak_id = p_ziak_id and v.druh = 'test' and v.stav = 'ok'
    and v.presnost >= public.min_presnost_testu()
    and public.skolsky_rok(v.datum) = p_rok
  order by v.rychlost desc, v.presnost desc
  limit 1;
$$;

revoke execute on function public.najlepsi_test_v_roku(uuid, text) from public, anon, authenticated;

-- Rebríček testu pre učiteľa (faza12.sql): len výsledky v poriadku, pokusy bez odmietnutých
create or replace function public.rating_testu(p_test_id uuid)
returns table (ziak_id uuid, trieda_id uuid, meno text, rychlost int, presnost int, pokusov int)
language sql
stable
set search_path = ''
as $$
  select distinct on (v.ziak_id)
         v.ziak_id, z.trieda_id, z.meno, v.rychlost, v.presnost,
         (select count(*)::int from public.vysledky w
          where w.ziak_id = v.ziak_id and w.druh = 'test' and w.test_id = p_test_id
            and w.stav <> 'odmietnuty')
  from public.vysledky v
  join public.ziaci z on z.id = v.ziak_id
  where v.druh = 'test' and v.test_id = p_test_id and z.aktivny and v.stav = 'ok'
    and v.presnost >= public.min_presnost_testu()
  order by v.ziak_id, v.rychlost desc, v.presnost desc;
$$;

revoke execute on function public.rating_testu(uuid) from public, anon;
grant  execute on function public.rating_testu(uuid) to authenticated;

-- Test pre žiaka (faza12.sql): počet pokusov bez odmietnutých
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
        'pred', (select json_build_object('meno', p.meno, 'rychlost', p.rychlost,
                          'miesto', 1 + (select count(*) from rt q where q.rychlost > p.rychlost))
                 from rt p, ja where p.rychlost > ja.rychlost
                 order by p.rychlost, p.meno limit 1)),
      'skola', json_build_object(
        'pocet', (select count(*) from r),
        'miesto', (select 1 + (select count(*) from r where r.rychlost > ja.rychlost) from ja),
        'pred', (select json_build_object('meno', p.meno, 'rychlost', p.rychlost,
                          'miesto', 1 + (select count(*) from r q where q.rychlost > p.rychlost))
                 from r p, ja where p.rychlost > ja.rychlost
                 order by p.rychlost, p.meno limit 1)),
      -- Sieň slávy: najrýchlejší všetkých čias (pri rovnosti ten, kto to dosiahol skôr)
      'rekord', (select json_build_object('meno', rk.meno, 'trieda', rk.trieda,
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

-- Rekordy žiaka (faza13.sql): osobné rekordy bez odmietnutých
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
    'rekord_testu', (select jsonb_build_object('meno', rk.meno, 'trieda', rk.trieda, 'rok', rk.skolsky_rok,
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

-- Údaje pre žiaka (faza9.sql): hviezdy v lekciách bez odmietnutých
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

-- Moje výsledky (schema.sql): žiak nevidí odmietnuté
create or replace function public.moje_vysledky(p_kod text)
returns json
language plpgsql
stable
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
  return json_build_object(
    'vysledky', coalesce((
      select json_agg(json_build_object(
               'datum',    v.datum,
               'text',     v.text_zaciatok,
               'rychlost', v.rychlost,
               'presnost', v.presnost,
               'chyby',    v.chyby,
               'sekundy',  v.sekundy)
             order by v.datum)
      from public.vysledky v
      where v.ziak_id = z.id and v.stav <> 'odmietnuty'), '[]'::json),
    'klavesy', coalesce((
      select json_object_agg(s.znak, json_build_object('spolu', s.spolu, 'chyby', s.chyby))
      from public.statistika_klavesov s
      where s.ziak_id = z.id), '{}'::json)
  );
end;
$$;

revoke execute on function public.moje_vysledky(text) from public;
grant  execute on function public.moje_vysledky(text) to anon, authenticated;

-- Kontrola po spustení: počet výsledkov podľa stavu (pred fázou 16 sú všetky 'ok')
select stav, count(*) from public.vysledky group by stav;
