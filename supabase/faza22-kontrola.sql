-- =====================================================================
-- Desať Prstov – fáza 22: bezpečnostná kontrola (LEN ČÍTA, nič nemení)
-- Spusti v Supabase → SQL Editor. Výsledok je jedna bunka s textom JSON:
-- klikni na ňu, skopíruj celý obsah a pošli ho Claudovi.
-- Neobsahuje žiadne mená, kódy žiakov ani heslá – len nastavenia.
-- =====================================================================
select jsonb_pretty(jsonb_build_object(

  -- 1. Tabuľky: je zapnutá ochrana riadkov (RLS)?
  'tabulky', (
    select jsonb_agg(jsonb_build_object(
      'tabulka', c.relname,
      'rls', c.relrowsecurity,
      'rls_vynutene', c.relforcerowsecurity
    ) order by c.relname)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  ),

  -- 2. Pohľady (view) – môžu obísť RLS, ak nemajú security_invoker
  'pohlady', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'pohlad', c.relname,
      'nastavenia', c.reloptions
    ) order by c.relname), '[]'::jsonb)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('v', 'm')
  ),

  -- 3. Pravidlá (policies) pri tabuľkách
  'pravidla', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'tabulka', tablename,
      'nazov', policyname,
      'pre', roles,
      'prikaz', cmd,
      'podmienka', qual,
      'kontrola', with_check
    ) order by tablename, policyname), '[]'::jsonb)
    from pg_policies where schemaname = 'public'
  ),

  -- 4. Priame práva na tabuľky pre neprihláseného (anon) a prihláseného (authenticated)
  'prava_tabuliek', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'tabulka', table_name,
      'rola', grantee,
      'pravo', privilege_type
    ) order by table_name, grantee, privilege_type), '[]'::jsonb)
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
  ),

  -- 5. Funkcie: kto ich smie volať a či bežia s právami vlastníka (security definer)
  'funkcie', (
    select jsonb_agg(jsonb_build_object(
      'funkcia', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
      'security_definer', p.prosecdef,
      'search_path', (select string_agg(x, ',') from unnest(p.proconfig) x where x like 'search_path=%'),
      'anon', has_function_privilege('anon', p.oid, 'execute'),
      'authenticated', has_function_privilege('authenticated', p.oid, 'execute')
    ) order by p.proname)
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
  ),

  -- 6. Realtime: ktoré tabuľky posiela databáza naživo
  'realtime', (
    select coalesce(jsonb_agg(tablename order by tablename), '[]'::jsonb)
    from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
  ),

  -- 7. Účty učiteľov: počet, potvrdený e-mail, dvojstupňové overenie (bez e-mailov)
  'ucty', (
    select jsonb_build_object(
      'pocet', count(*),
      'potvrdeny_email', count(*) filter (where email_confirmed_at is not null),
      's_2fa', (select count(distinct user_id) from auth.mfa_factors where status = 'verified'),
      'anonymne_ucty', count(*) filter (where coalesce(is_anonymous, false))
    )
    from auth.users
  ),

  -- 8. Úložisko súborov (storage) – verejné priečinky
  'ulozisko', (
    select coalesce(jsonb_agg(jsonb_build_object('priecinok', id, 'verejny', public)), '[]'::jsonb)
    from storage.buckets
  ),

  -- 9. Verzia databázy
  'verzia', current_setting('server_version')
)) as kontrola;
