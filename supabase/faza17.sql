-- =====================================================================
--  Desať Prstov – fáza 17: úrovne a zvieratká
--  Spúšťa sa PO súbore faza16.sql:
--  Supabase → SQL Editor → New query → vložiť celý súbor → Run
--  Dá sa spustiť aj viackrát, nič sa tým nepokazí.
--
--  Úroveň žiaka (🐌 Slimáčik … 🦅 Sokol) počíta aplikácia z jeho výsledkov:
--  priemer niekoľkých najlepších textov a testov s dostatočnou presnosťou.
--  Učiteľ si v Nastaveniach môže zmeniť pravidlá, hranice, názvy a vety.
--  Uložené je to tu; keď učiteľ nič nezmenil, platí predvolené z aplikácie.
-- =====================================================================

-- 1) Nastavenie úrovní učiteľa (jedno pre všetky jeho triedy)
create table if not exists public.nastavenia_urovni (
  ucitel_id  uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  obsah      jsonb not null,   -- { "presnost": 90, "pocet": 3, "urovne": [ { "zviera", "nazov", "od", "veta", "vtipne": [...] } ] }
  zmenene    timestamptz not null default now(),
  check (jsonb_typeof(obsah) = 'object' and pg_column_size(obsah) < 100000)
);

alter table public.nastavenia_urovni enable row level security;
revoke all on public.nastavenia_urovni from anon, authenticated;
grant select, insert, update, delete on public.nastavenia_urovni to authenticated;

drop policy if exists "ucitel ma svoje urovne" on public.nastavenia_urovni;
create policy "ucitel ma svoje urovne" on public.nastavenia_urovni
  for all to authenticated
  using      (ucitel_id = (select auth.uid()))
  with check (ucitel_id = (select auth.uid()));

-- 2) Údaje pre žiaka aj s nastavením úrovní (inak rovnaké ako vo faza16.sql)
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

-- 3) Výsledky žiaka aj s druhom a stavom: úroveň sa ráta len z textov a testov
--    a bez podozrivých výsledkov (inak rovnaké ako vo faza16.sql)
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
               'sekundy',  v.sekundy,
               'druh',     v.druh,
               'stav',     v.stav)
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
