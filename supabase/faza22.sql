-- =====================================================================
-- Desať Prstov – fáza 22: bezpečnosť
-- Spusti v Supabase → SQL Editor. Dá sa spustiť aj opakovane.
--
-- 1) Dvojstupňové overenie učiteľa: ak má učiteľ zapnuté overenie kódom
--    z mobilu, databáza mu bez neho nevydá žiadne údaje (ani mimo stránky).
--    Kým overenie nezapne, všetko funguje ako doteraz.
-- 2) Kontrola času: výsledky nemôžu pribúdať rýchlejšie, ako plynie čas
--    (inak sú podozrivé a čakajú na potvrdenie).
--
-- Ak by si stratil mobil, overenie vypneš tu v SQL Editore:
--   delete from auth.mfa_factors
--   where user_id = (select id from auth.users where email = 'tvoj@e-mail.sk');
-- =====================================================================

-- 1a) Je prihlásenie dostatočne overené?
--     Áno, ak učiteľ zadal kód z mobilu (aal2), alebo overenie nemá zapnuté.
create or replace function public.overenie_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f
                     where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke execute on function public.overenie_ok() from public, anon;
grant  execute on function public.overenie_ok() to authenticated;

-- 1b) Doplnkové (restrictive) pravidlo pri každej tabuľke učiteľa:
--     platí NAVYŠE k existujúcim pravidlám, nič z nich neruší.
--     Žiakov sa netýka – ich funkcie idú okolo týchto pravidiel.
drop policy if exists "vyzaduje overenie z mobilu" on public.dlzky_rocnikov;
create policy "vyzaduje overenie z mobilu" on public.dlzky_rocnikov
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.kapitoly;
create policy "vyzaduje overenie z mobilu" on public.kapitoly
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.knihy;
create policy "vyzaduje overenie z mobilu" on public.knihy
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.nastavenia_urovni;
create policy "vyzaduje overenie z mobilu" on public.nastavenia_urovni
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.nastenka_ucitela;
create policy "vyzaduje overenie z mobilu" on public.nastenka_ucitela
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.odomknute_avatary;
create policy "vyzaduje overenie z mobilu" on public.odomknute_avatary
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.postup_kapitol;
create policy "vyzaduje overenie z mobilu" on public.postup_kapitol
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.rekordy_lekcii;
create policy "vyzaduje overenie z mobilu" on public.rekordy_lekcii
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.rekordy_testu;
create policy "vyzaduje overenie z mobilu" on public.rekordy_testu
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.statistika_klavesov;
create policy "vyzaduje overenie z mobilu" on public.statistika_klavesov
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.testy_rychlosti;
create policy "vyzaduje overenie z mobilu" on public.testy_rychlosti
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.texty;
create policy "vyzaduje overenie z mobilu" on public.texty
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.triedy;
create policy "vyzaduje overenie z mobilu" on public.triedy
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.vysledky;
create policy "vyzaduje overenie z mobilu" on public.vysledky
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));
drop policy if exists "vyzaduje overenie z mobilu" on public.ziaci;
create policy "vyzaduje overenie z mobilu" on public.ziaci
  as restrictive for all to authenticated
  using ((select public.overenie_ok())) with check ((select public.overenie_ok()));

-- 1c) Potvrdenie podozrivého výsledku (inak rovnaké ako vo faza18.sql)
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
  -- Fáza 22: s dvojstupňovým overením len po zadaní kódu z mobilu
  if not public.overenie_ok() then
    return false;
  end if;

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

-- 2) Kontrola výsledku s kontrolou času (inak rovnaké ako vo faza16.sql, nový bod f)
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
  spolu_sekund numeric;  -- fáza 22: súčet časov písania za posledných 15 minút
  uplynulo     numeric;  -- fáza 22: koľko sekúnd odvtedy naozaj uplynulo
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

  -- f) Fáza 22: výsledky nemôžu pribúdať rýchlejšie, ako plynie čas.
  --    Súčet časov písania za posledných 15 minút (aj s týmto výsledkom) nesmie byť
  --    dlhší ako čas od začiatku najstaršieho z nich (+10 % a 30 s rezerva).
  --    Len podozrivé, nie odmietnuté: naraz môžu prísť aj výsledky odložené
  --    pri výpadku internetu – tie učiteľ potvrdí.
  select coalesce(sum(v.sekundy), 0) + p_sekundy,
         extract(epoch from now() - least(min(v.datum - make_interval(secs => v.sekundy)),
                                          now() - make_interval(secs => p_sekundy)))
    into spolu_sekund, uplynulo
  from public.vysledky v
  where v.ziak_id = p_ziak_id and v.stav <> 'odmietnuty'
    and v.datum > now() - interval '15 minutes';
  if spolu_sekund > uplynulo * 1.1 + 30 then
    podozrive := podozrive || format('výsledky pribúdajú rýchlejšie, ako plynie čas (%s s písania za %s s)',
                                     spolu_sekund, round(uplynulo));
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
