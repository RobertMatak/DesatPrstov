-- ===== Desať Prstov – fáza 27: tajný avatar a spodný riadok klávesnice =====
-- Spusti celé v Supabase → SQL Editor. Dá sa spustiť aj viackrát.
--  - nový tajný avatar „Six Seven“ (p:sixseven): presnosť presne 67 % v teste rýchlosti
--    alebo v ľubovoľnom cvičení ľubovoľnej lekcie (nie odmietnutý výsledok)
--  - na konci sa avatary prepočítajú všetkým žiakom (kto už 67 % má, dostane ho hneď)
-- Spodný riadok klávesnice a čiarky/bodky v precvičovaní sú len v aplikácii (bez SQL).

create or replace function public.odomkni_avatary(p_ziak_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  tajny_detail text;   -- fáza 27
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

  -- i) Fáza 27: tajný avatar Six Seven – presnosť presne 67 % v teste rýchlosti alebo v cvičení lekcie
  select case when v.druh = 'test' then 'test rýchlosti' else 'lekcia ' || v.lekcia || ' / ' || v.cvicenie end
    into tajny_detail
  from public.vysledky v
  where v.ziak_id = z.id and v.druh in ('test', 'lekcia') and v.presnost = 67 and v.stav <> 'odmietnuty'
  order by v.datum
  limit 1;
  if tajny_detail is not null then
    nove := nove || 'p:sixseven'::text; det := det || tajny_detail;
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

do $$
declare r record;
begin
  for r in select id from public.ziaci loop
    perform public.odomkni_avatary(r.id);
  end loop;
end;
$$;
