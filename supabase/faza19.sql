-- =====================================================================
--  Desať Prstov – fáza 19: stupeň víťazov TOP 5
--  Spúšťa sa PO súbore faza18.sql:
--  Supabase → SQL Editor → New query → vložiť celý súbor → Run
--  Dá sa spustiť aj viackrát, nič sa tým nepokazí.
--
--  TOP 5 v triede žiaka za tento školský rok:
--   - lekcia: poradie podľa ratingu, rýchlosti alebo presnosti
--     (z najlepšieho pokusu v každom cvičení, rovnako ako rebríček lekcie)
--   - test rýchlosti: najlepší platný pokus zo všetkých testov tohto roka,
--     poradie podľa rýchlosti alebo presnosti
--  Žiak dostane len prvých päť a svoje miesto, nie výsledky celej triedy.
-- =====================================================================

create or replace function public.top5_ziaka(p_kod text, p_druh text, p_lekcia int default null)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  z        public.ziaci;
  tr       public.triedy;
  rok      text := public.skolsky_rok(now());
  udaje    jsonb;          -- každý žiak triedy s výsledkom: meno, avatar, rating, rychlost, presnost
  poradia  jsonb := '{}';
  m        text;
  rozhoduje text;          -- pri rovnakej hodnote rozhodne toto
begin
  z := public.ziak_podla_kodu(p_kod);
  if z.id is null or p_druh not in ('lekcia', 'test') or (p_druh = 'lekcia' and (p_lekcia is null or p_lekcia not between 1 and 99)) then
    return null;
  end if;
  select * into tr from public.triedy where id = z.trieda_id;

  if p_druh = 'lekcia' then
    -- Najlepší pokus (podľa bodov) v každom cvičení, len tento školský rok a len výsledky v poriadku
    with najlepsie as (
      select distinct on (v.ziak_id, v.cvicenie) v.ziak_id, v.body, v.rychlost, v.presnost
      from public.vysledky v
      join public.ziaci zz on zz.id = v.ziak_id
      where zz.trieda_id = z.trieda_id and zz.aktivny
        and v.druh = 'lekcia' and v.lekcia = p_lekcia and v.stav = 'ok'
        and v.cvicenie between 1 and public.pocet_cviceni(p_lekcia)
        and public.skolsky_rok(v.datum) = rok
      order by v.ziak_id, v.cvicenie, v.body desc, v.presnost desc
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', zz.id, 'meno', zz.meno, 'avatar', zz.avatar,
             'rating', round(sum_b / public.pocet_cviceni(p_lekcia), 1),
             'rychlost', rychlost, 'presnost', presnost)), '[]')
      into udaje
    from (select n.ziak_id, sum(n.body) sum_b, round(avg(n.rychlost), 0) rychlost, round(avg(n.presnost), 0) presnost
          from najlepsie n group by n.ziak_id) x
    join public.ziaci zz on zz.id = x.ziak_id;
  else
    -- Test: platné pokusy (presnosť aspoň minimálna) zo všetkých testov tohto roka.
    -- Rýchlosť = najrýchlejší pokus, presnosť = najpresnejší pokus.
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', zz.id, 'meno', zz.meno, 'avatar', zz.avatar,
             'rychlost', x.rychlost, 'presnost', x.presnost)), '[]')
      into udaje
    from (select v.ziak_id, max(v.rychlost) rychlost, max(v.presnost) presnost
          from public.vysledky v
          join public.ziaci zz on zz.id = v.ziak_id
          where zz.trieda_id = z.trieda_id and zz.aktivny
            and v.druh = 'test' and v.test_id is not null and v.stav = 'ok'
            and v.presnost >= public.min_presnost_testu()
            and public.skolsky_rok(v.datum) = rok
          group by v.ziak_id) x
    join public.ziaci zz on zz.id = x.ziak_id;
  end if;

  -- Pre každé poradie: prvých päť (pri zhode aj viac), moje miesto a hodnota 5. miesta
  foreach m in array case when p_druh = 'lekcia' then array['rating', 'rychlost', 'presnost']
                          else array['rychlost', 'presnost'] end loop
    rozhoduje := case m when 'rating' then 'presnost'
                        when 'rychlost' then case when p_druh = 'lekcia' then 'rating' else 'presnost' end
                        else 'rychlost' end;
    poradia := poradia || jsonb_build_object(m, (
      with zoradene as (
        select d ->> 'meno' meno, d ->> 'avatar' avatar, (d ->> 'id')::uuid = z.id ja,
               (d ->> m)::numeric hodnota,
               rank() over (order by (d ->> m)::numeric desc, (d ->> rozhoduje)::numeric desc) miesto,
               row_number() over (order by (d ->> m)::numeric desc, (d ->> rozhoduje)::numeric desc, d ->> 'meno') poradie
        from jsonb_array_elements(udaje) d
      )
      select jsonb_build_object(
        'pocet', (select count(*) from zoradene),
        'top', coalesce((select jsonb_agg(jsonb_build_object('miesto', t.miesto, 'meno', t.meno, 'avatar', t.avatar,
                                                             'hodnota', t.hodnota, 'ja', t.ja) order by t.poradie)
                         from zoradene t where t.miesto <= 5 and t.poradie <= 8), '[]'),
        'ja', (select jsonb_build_object('miesto', t.miesto, 'hodnota', t.hodnota) from zoradene t where t.ja),
        'piaty', (select t.hodnota from zoradene t where t.poradie = 5))));
  end loop;

  return json_build_object('trieda', tr.nazov, 'rok', rok, 'druh', p_druh, 'lekcia', p_lekcia, 'poradia', poradia);
end;
$$;

revoke execute on function public.top5_ziaka(text, text, int) from public;
grant  execute on function public.top5_ziaka(text, text, int) to anon, authenticated;
