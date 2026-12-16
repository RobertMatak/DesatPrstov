-- =====================================================================
-- Desať Prstov – fáza 26: Motivácia
-- Spusti v Supabase → SQL Editor. Dá sa spustiť aj opakovane.
--
-- 1) Nový druh cvičenia „precvičovanie“ (problémové klávesy). Do úrovne,
--    rebríčkov ani siene slávy sa nepočíta, do mapy chýb áno.
-- 2) Zvuky: žiak si ich zapína v „Môj avatar“ (predvolene vypnuté),
--    učiteľ ich môže vypnúť pre všetkých naraz.
-- 3) Nové avatary: vytrvalosť (5/10/25/50/100× to isté cvičenie),
--    Terč (prvé precvičovanie), Mechanik a Mechanička (10 precvičovaní na 95 %).
-- =====================================================================

-- 1) Precvičovanie
alter table public.vysledky drop constraint if exists vysledky_druh_check;
alter table public.vysledky
  add constraint vysledky_druh_check check (druh in ('nahodne', 'kniha', 'lekcia', 'test', 'precvicovanie'));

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
  if p_druh not in ('nahodne', 'kniha', 'lekcia', 'test', 'precvicovanie') then  -- fáza 26: precvičovanie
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

  -- Fáza 21: test, v ktorom žiak nenapísal ani jedno slovo, sa neukladá.
  -- Potichu a bez započítania medzi odmietnuté (nie je to podvod, len prázdny pokus).
  if p_druh = 'test' and coalesce(p_rychlost, 0) < 1 then
    return true;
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

-- 2) Zvuky
alter table public.ziaci add column if not exists zvuky boolean not null default false;

create table if not exists public.nastavenia_ucitela (
  ucitel_id       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  zvuky_povolene  boolean not null default true,
  zmenene         timestamptz not null default now()
);
alter table public.nastavenia_ucitela add column if not exists zmenene timestamptz not null default now();
alter table public.nastavenia_ucitela enable row level security;
drop policy if exists "ucitel ma svoje nastavenia" on public.nastavenia_ucitela;
create policy "ucitel ma svoje nastavenia" on public.nastavenia_ucitela
  for all to authenticated
  using (ucitel_id = (select auth.uid())) with check (ucitel_id = (select auth.uid()));
drop policy if exists "vyzaduje overenie z mobilu" on public.nastavenia_ucitela;
create policy "vyzaduje overenie z mobilu" on public.nastavenia_ucitela
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
revoke all on public.nastavenia_ucitela from anon;
grant select, insert, update, delete on public.nastavenia_ucitela to authenticated;

-- Žiak si zapne / vypne zvuky (volá zvuky.js)
create or replace function public.nastav_zvuky(p_kod text, p_zapnute boolean)
returns boolean
language plpgsql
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
  update public.ziaci set zvuky = coalesce(p_zapnute, false) where id = z.id;
  return true;
end;
$$;
revoke execute on function public.nastav_zvuky(text, boolean) from public;
grant  execute on function public.nastav_zvuky(text, boolean) to anon, authenticated;

-- Údaje pre žiaka (inak rovnaké ako vo faza18.sql, nové polia „zvuky“)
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
    -- Fáza 26: zvuky – čo si žiak zapol a či ich učiteľ povolil
    'zvuky', z.zvuky,
    'zvuky_povolene', coalesce((select n.zvuky_povolene from public.nastavenia_ucitela n
                                where n.ucitel_id = tr.ucitel_id), true),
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

-- 3) Odomykanie avatarov (inak rovnaké ako vo faza24.sql, nové body g a h)
create or replace function public.odomkni_avatary(p_ziak_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  zvierata  text[] := array['slimak','korytnacka','jezko','zajko','vevericka','liska','jelen','kon','gepard','sokol'];
  -- postavičky za lekcie 1–18 (rovnaké ako POSTAVICKY_LEKCII v avatary.js), pri niektorých aj druhá do páru
  postavy   text[] := array['jednorozec','drak','snehuliak','astronautka','hasic','elf','rytier','trpaslik','pirat',
                            'vila','ninja','balerina','obor','carodejnica','dlhan','kuzelnik','detektiv','robot'];
  pary      text[] := array[null,null,null,'astronaut','hasicka',null,'rytierka',null,'piratka',
                            'skriatok',null,'tanecnik',null,'carodejnik',null,'kuzelnicka','detektivka',null];
  z         public.ziaci;
  tr        public.triedy;
  uroven    int;
  nove      text[] := '{}';
  det       text[] := '{}';   -- podrobnosť ku každému prvku v „nove“
  od_       int;
  do_       int;
  potrebna  int;
  l         int;
  lekcia_prva int;
  lekcia_rekord int;
  kniha     text;
  vytrv     int;   -- fáza 26: najviac opakovaní jedného cvičenia
  vytrv_l   int;
  vytrv_c   int;
  precv     int;   -- fáza 26: počet precvičovaní
  precv_95  int;
begin
  select * into z from public.ziaci where id = p_ziak_id;
  if z.id is null then return; end if;
  select * into tr from public.triedy where id = z.trieda_id;

  -- a) Úroveň: jej zvieratko a všetky nižšie + postavičky za vyššie úrovne (v pároch)
  uroven := public.index_urovne(z.id);
  for i in 1 .. uroven + 1 loop
    nove := nove || ('z:' || zvierata[i]); det := det || null::text;
  end loop;
  if uroven >= 3 then nove := nove || array['p:skejtak', 'p:skejtacka'];      det := det || array[null, null]::text[]; end if; -- Zajko
  if uroven >= 5 then nove := nove || array['p:bezkyna', 'p:bezec'];          det := det || array[null, null]::text[]; end if; -- Líška
  if uroven >= 7 then nove := nove || array['p:pilot', 'p:letec'];            det := det || array[null, null]::text[]; end if; -- Kôň
  if uroven >= 8 then nove := nove || array['p:pretekar', 'p:pretekarka'];    det := det || array[null, null]::text[]; end if; -- Gepard
  if uroven >= 9 then nove := nove || array['p:superhrdina', 'p:superhrdinka']; det := det || array[null, null]::text[]; end if; -- Sokol

  -- b) 1. miesto v triede v niektorej lekcii (rebríček ako v rebricek_lekcie) alebo v bežiacom teste
  if z.aktivny then
    select min(moje.lekcia) into lekcia_prva
    from (select distinct v.lekcia from public.vysledky v
          where v.ziak_id = z.id and v.druh = 'lekcia' and v.stav = 'ok') moje
    cross join lateral (
      select r.ziak_id, r.body from public.rating_lekcie(moje.lekcia) r
      where r.trieda_id = z.trieda_id
      order by r.body desc
      limit 1) prvy
    where prvy.ziak_id = z.id and prvy.body > 0
      and not exists (select 1 from public.rating_lekcie(moje.lekcia) r2
                      where r2.trieda_id = z.trieda_id and r2.ziak_id <> z.id and r2.body >= prvy.body);
    if lekcia_prva is not null then
      nove := nove || array['o:zlato', 'p:sampion', 'p:sampionka'];
      det := det || array_fill(('lekcia ' || lekcia_prva)::text, array[3]);
    elsif exists (
         select 1 from public.rating_testu((public.aktivny_test()).id) r
         where r.ziak_id = z.id
           and not exists (select 1 from public.rating_testu((public.aktivny_test()).id) r2
                           where r2.trieda_id = z.trieda_id and r2.ziak_id <> z.id and r2.rychlost >= r.rychlost)) then
      nove := nove || array['o:zlato', 'p:sampion', 'p:sampionka'];
      det := det || array_fill('test rýchlosti'::text, array[3]);
    end if;
  end if;

  -- c) Rekord školy (sieň slávy, rovnaké poradie ako v rebríčkoch)
  select min(lk) into lekcia_rekord
  from generate_series(1, 18) lk
  cross join lateral (select k.ziak_id from public.rekordy_lekcii k
                      where k.lekcia = lk order by k.body desc, k.datum limit 1) rk
  where rk.ziak_id = z.id;
  if lekcia_rekord is not null then
    nove := nove || array['o:koruna', 'p:kral', 'p:kralovna'];
    det := det || array_fill(('lekcia ' || lekcia_rekord)::text, array[3]);
  end if;
  if (select k.ziak_id from public.rekordy_testu k
      order by k.rychlost desc, k.presnost desc, k.datum limit 1) = z.id then
    nove := nove || array['o:koruna', 'p:cisar', 'p:cisarovna'];
    det := det || array_fill('test rýchlosti'::text, array[3]);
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
      nove := nove || ('p:' || postavy[l]); det := det || null::text;
      if pary[l] is not null then
        nove := nove || ('p:' || pary[l]); det := det || null::text;
      end if;
    end if;
  end loop;

  -- e) Všetky lekcie tohto roka splnené (každé cvičenie aspoň 1 ★, ako v aplikácii)
  if do_ > 0 and not exists (
       select 1 from generate_series(greatest(od_, 1), do_) lk
       cross join lateral generate_series(1, public.pocet_cviceni(lk)) c
       where coalesce((select max(v.presnost) from public.vysledky v
                       where v.ziak_id = z.id and v.druh = 'lekcia' and v.lekcia = lk
                         and v.cvicenie = c and v.stav <> 'odmietnuty'), -1) < potrebna) then
    nove := nove || array['o:hviezda', 'p:hviezdar', 'p:hviezdarka'];
    det := det || array_fill(('školský rok ' || public.skolsky_rok(now()))::text, array[3]);
  end if;

  -- f) Celá kniha dopísaná (každá kapitola po posledné slovo)
  select min(k.nazov) into kniha
  from public.knihy k
  where public.kniha_pre_triedu(k.id, z.trieda_id)
    and exists (select 1 from public.kapitoly kap where kap.kniha_id = k.id)
    and not exists (
      select 1 from public.kapitoly kap
      left join public.postup_kapitol p on p.kapitola_id = kap.id and p.ziak_id = z.id
      where kap.kniha_id = k.id
        and coalesce(p.pozicia, 0) < coalesce(array_length(regexp_split_to_array(btrim(kap.text), '\s+'), 1), 0));
  if kniha is not null then
    nove := nove || 'p:knihomol'::text;
    det := det || left('kniha „' || kniha || '“', 80);
  end if;

  -- g) Fáza 26: vytrvalosť – to isté cvičenie lekcie zopakované 5 / 10 / 25 / 50 / 100-krát
  select v.lekcia, v.cvicenie, count(*) into vytrv_l, vytrv_c, vytrv
  from public.vysledky v
  where v.ziak_id = z.id and v.druh = 'lekcia' and v.stav <> 'odmietnuty'
    and v.lekcia is not null and v.cvicenie is not null
  group by v.lekcia, v.cvicenie
  order by count(*) desc, v.lekcia, v.cvicenie
  limit 1;
  if coalesce(vytrv, 0) >= 5 then
    nove := nove || 'o:zemiak'::text;           det := det || ('lekcia ' || vytrv_l || ' / ' || vytrv_c);
  end if;
  if coalesce(vytrv, 0) >= 10 then
    nove := nove || 'p:medaila_bronz'::text;    det := det || ('lekcia ' || vytrv_l || ' / ' || vytrv_c);
  end if;
  if coalesce(vytrv, 0) >= 25 then
    nove := nove || 'p:medaila_striebro'::text; det := det || ('lekcia ' || vytrv_l || ' / ' || vytrv_c);
  end if;
  if coalesce(vytrv, 0) >= 50 then
    nove := nove || 'p:medaila_zlato'::text;    det := det || ('lekcia ' || vytrv_l || ' / ' || vytrv_c);
  end if;
  if coalesce(vytrv, 0) >= 100 then
    nove := nove || 'p:jednotka'::text;         det := det || ('lekcia ' || vytrv_l || ' / ' || vytrv_c);
  end if;

  -- h) Fáza 26: precvičovanie problémových kláves
  select count(*), count(*) filter (where v.presnost >= 95) into precv, precv_95
  from public.vysledky v
  where v.ziak_id = z.id and v.druh = 'precvicovanie' and v.stav <> 'odmietnuty';
  if precv >= 1 then
    nove := nove || 'o:terc'::text; det := det || null::text;
  end if;
  if precv_95 >= 10 then
    nove := nove || array['p:mechanik', 'p:mechanicka']; det := det || array[null, null]::text[];
  end if;

  -- Ten istý avatar môže prísť z viacerých dôvodov – uloží sa prvý (a navždy)
  insert into public.odomknute_avatary (ziak_id, avatar, detail)
  select distinct on (t.a) z.id, t.a, t.d
  from unnest(nove, det) with ordinality as t(a, d, poradie)
  order by t.a, t.poradie
  on conflict do nothing;
end;
$$;

revoke execute on function public.odomkni_avatary(uuid) from public, anon, authenticated;

-- Odomknúť všetkým podľa nových pravidiel (napr. kto už teraz niečo veľakrát opakoval)
do $$
declare r record;
begin
  for r in select id from public.ziaci loop
    perform public.odomkni_avatary(r.id);
  end loop;
end;
$$;
