-- Painel do dono mais enxuto e com números mais certos.
-- Só muda a função de leitura painel_dono; nenhum dado é apagado ou alterado.
-- - Não conta acessos de fora do Brasil (robôs de servidores nos EUA, China, Alemanha...).
-- - Não conta os aparelhos em que alguém da administração já entrou, mesmo quando está sem login.
-- - Não conta os eventos internos (/_evento/...) como páginas vistas.
-- - Igaci/AL vira Palmeira dos Índios/AL: a internet de Palmeira dos Índios aparece como Igaci.

create or replace function public.painel_dono(p_dias integer default 7)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_dias integer := greatest(1, least(coalesce(p_dias, 7), 365));
  v_desde timestamptz := date_trunc('day', now() at time zone 'America/Maceio') at time zone 'America/Maceio' - make_interval(days => v_dias - 1);
  v_result jsonb;
begin
  if not poolday_private.painel_autorizado() then raise exception 'ACESSO_NEGADO' using errcode = '42501'; end if;

  with periodo as (
    select sv.*,
      case when sv.city = 'Igaci' and sv.region = 'AL' then 'Palmeira dos Índios' else sv.city end as cidade,
      coalesce(sv.city, '') ~ ' \([A-Z]{2}\)$' as fora_do_brasil
    from public.site_visits sv
    where sv.created_at >= v_desde
      and sv.path not like '/\_evento/%'
      and (sv.user_id is null or not exists (select 1 from public.admin_members m where m.user_id = sv.user_id))
      and not exists (select 1 from public.site_visits a join public.admin_members m on m.user_id = a.user_id
                      where sv.visitor_id is not null and a.visitor_id = sv.visitor_id)
  ), v as (
    select * from periodo where not fora_do_brasil
  ), dias as (
    select generate_series((v_desde at time zone 'America/Maceio')::date, (now() at time zone 'America/Maceio')::date, interval '1 day')::date as dia
  ), origem as (
    select coalesce(utm_source,
      case
        when referrer_host is null then 'direto'
        when referrer_host ~ 'instagram' then 'instagram'
        when referrer_host ~ '(tiktok)' then 'tiktok'
        when referrer_host ~ '(facebook|fb\.)' then 'facebook'
        when referrer_host ~ '(whatsapp|wa\.me)' then 'whatsapp'
        when referrer_host ~ 'google' then 'google'
        when referrer_host ~ 'pooldaybr|poolday' then 'direto'
        else referrer_host end) as fonte, visitor_id
    from (select distinct on (session_id) session_id, visitor_id, utm_source, referrer_host from v order by session_id, created_at) primeira
  )
  select jsonb_build_object(
    'dias', v_dias,
    'gerado_em', now(),
    'visitas', jsonb_build_object(
      'visitantes', (select count(distinct visitor_id) from v),
      'paginas', (select count(*) from v),
      'fora_do_brasil', (select count(distinct visitor_id) from periodo where fora_do_brasil),
      'por_dia', (select coalesce(jsonb_agg(jsonb_build_object('dia', d.dia,
          'visitantes', (select count(distinct visitor_id) from v where (v.created_at at time zone 'America/Maceio')::date = d.dia),
          'cadastros', (select count(*) from public.profiles p where (p.created_at at time zone 'America/Maceio')::date = d.dia
                        and not exists (select 1 from public.admin_members m where m.user_id = p.id))) order by d.dia), '[]') from dias d),
      'origens', (select coalesce(jsonb_agg(x order by x.total desc), '[]') from (select fonte as nome, count(distinct visitor_id) as total from origem group by fonte order by 2 desc limit 6) x),
      'cidades', (select coalesce(jsonb_agg(x order by x.total desc), '[]') from (select cidade || coalesce(' / ' || region, '') as nome, count(distinct visitor_id) as total from v where cidade is not null group by cidade, region order by 2 desc limit 6) x)
    ),
    'pessoas', jsonb_build_object(
      'clientes', (select count(*) from public.profiles p where role = 'client' and not exists (select 1 from public.admin_members m where m.user_id = p.id)),
      'anfitrioes', (select count(*) from public.profiles p where role = 'host' and not exists (select 1 from public.admin_members m where m.user_id = p.id)),
      'novos_no_periodo', (select count(*) from public.profiles p where created_at >= v_desde and not exists (select 1 from public.admin_members m where m.user_id = p.id)),
      'ultimos_cadastros', (select coalesce(jsonb_agg(x order by x.criado desc), '[]') from (select coalesce(nullif(trim(name), ''), 'Sem nome') as nome, role as tipo, nullif(concat_ws(' / ', city, state), '') as cidade, created_at as criado
          from public.profiles p where not exists (select 1 from public.admin_members m where m.user_id = p.id) order by created_at desc limit 6) x)
    ),
    'espacos', jsonb_build_object(
      'no_ar', (select count(*) from public.properties where is_active and moderation_status = 'approved'),
      'em_analise', (select count(*) from public.properties where moderation_status = 'pending')
    ),
    'reservas', jsonb_build_object(
      'confirmadas', (select count(*) from public.bookings where status in ('confirmed', 'completed')),
      'no_periodo', (select count(*) from public.bookings where status in ('confirmed', 'completed') and created_at >= v_desde),
      'proximas', (select coalesce(jsonb_agg(x order by x.data), '[]') from (select b.date as data, coalesce(pr.name, 'Espaço') as espaco, b.total_amount as total from public.bookings b left join public.properties pr on pr.id = b.property_id
          where b.date >= (now() at time zone 'America/Maceio')::date and b.status = 'confirmed' order by b.date limit 5) x)
    ),
    'dinheiro', jsonb_build_object(
      'pago_total', (select coalesce(sum(amount - refunded_amount), 0) from public.payment_ledger where status = 'approved'),
      'pago_no_periodo', (select coalesce(sum(amount - refunded_amount), 0) from public.payment_ledger where status = 'approved' and payment_created_at >= v_desde),
      'comissao_total', (select coalesce(sum(platform_fee), 0) from public.payment_ledger where status = 'approved' and refunded_amount = 0)
    ),
    'alertas', jsonb_build_object(
      'urgentes', (select count(*) from public.admin_events where resolved_at is null and severity = 'urgent'),
      'lista', (select coalesce(jsonb_agg(x order by x.quando desc), '[]') from (select title as titulo, severity as gravidade, created_at as quando from public.admin_events where resolved_at is null and coalesce(severity, 'info') <> 'info' order by created_at desc limit 5) x)
    ),
    'indicacoes', jsonb_build_object(
      'em_andamento', (select count(*) from public.indicacoes where status in ('cadastrou', 'aguardando_aprovacao')),
      'a_pagar', (select count(*) from public.indicacoes where status = 'a_pagar')
    )
  ) into v_result;
  return v_result;
end $function$;
