-- =====================================================================
-- Desať Prstov – fáza 21: opravy z testovania
-- Spusti v Supabase → SQL Editor. Dá sa spustiť aj opakovane.
--
-- Čo robí:
--   uloz_vysledok: prázdny test (0 slov za minútu) sa neuloží.
--   Je to len poistka – aplikácia taký pokus už ani neposiela.
--   Všetko ostatné funguje presne ako po fáze 16.
-- =====================================================================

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
