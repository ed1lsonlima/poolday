-- Reserva de mais de um dia.
-- O anfitrião escolhe até quantos dias seguidos aceita e se o cliente pode dormir no espaço.
-- Tudo o que já existe continua como hoje: um dia, sem dormir. Nada é apagado.

-- 1. Opções do espaço ------------------------------------------------------------
alter table public.properties
  add column max_booking_days smallint not null default 1,
  add column allows_overnight boolean not null default false,
  add constraint properties_max_booking_days_check check (max_booking_days between 1 and 30),
  add constraint properties_overnight_check check (not allows_overnight or max_booking_days > 1);
alter table public.property_listings
  add column max_booking_days smallint not null default 1,
  add column allows_overnight boolean not null default false;

create function poolday_private.sync_booking_options() returns trigger
language plpgsql security definer set search_path to '' as $function$
begin
  update public.property_listings set max_booking_days = new.max_booking_days, allows_overnight = new.allows_overnight where id = new.id;
  return new;
end $function$;
revoke all on function poolday_private.sync_booking_options() from public, anon, authenticated;
create trigger zz_sync_booking_options after insert or update on public.properties
  for each row execute function poolday_private.sync_booking_options();

-- 2. Período da reserva ----------------------------------------------------------
-- "date" continua sendo o primeiro dia; "end_date" é o último. As opções ficam copiadas na
-- reserva: se o anfitrião mudar o espaço depois, a reserva feita não muda.
alter table public.bookings
  add column end_date date,
  add column overnight boolean not null default false,
  add column service_ends_at timestamptz;
update public.bookings set end_date = date where end_date is null;

create function poolday_private.default_booking_end() returns trigger
language plpgsql set search_path to '' as $function$
begin
  new.end_date := coalesce(new.end_date, new.date);
  return new;
end $function$;
revoke all on function poolday_private.default_booking_end() from public, anon, authenticated;
create trigger a_default_booking_end before insert on public.bookings
  for each row execute function poolday_private.default_booking_end();

alter table public.bookings
  alter column end_date set not null,
  add constraint bookings_period_check check (end_date between date and date + 29),
  add constraint bookings_overnight_check check (not overnight or end_date > date);

-- 3. Agenda: uma linha por dia preso ----------------------------------------------
-- A chave (espaço, dia) é a trava final: dois clientes nunca ficam com o mesmo dia,
-- e a reserva prende todos os dias juntos ou nenhum.
create table public.booking_days (
  property_id uuid not null references public.properties(id) on delete cascade,
  date date not null,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  primary key (property_id, date)
);
create index idx_booking_days_booking on public.booking_days(booking_id);
alter table public.booking_days enable row level security;
revoke all on public.booking_days from public, anon, authenticated;

create function poolday_private.sync_booking_days() returns trigger
language plpgsql security definer set search_path to '' as $function$
begin
  delete from public.booking_days where booking_id = new.id;
  if new.status in ('pending', 'confirmed') then
    insert into public.booking_days(property_id, date, booking_id)
    select new.property_id, d::date, new.id
    from generate_series(new.date::timestamp, new.end_date::timestamp, interval '1 day') d;
  end if;
  return new;
end $function$;
revoke all on function poolday_private.sync_booking_days() from public, anon, authenticated;
create trigger sync_booking_days_insert after insert on public.bookings
  for each row execute function poolday_private.sync_booking_days();
create trigger sync_booking_days_update after update of status, date, end_date, property_id on public.bookings
  for each row when (old.status is distinct from new.status or old.date <> new.date
    or old.end_date <> new.end_date or old.property_id <> new.property_id)
  execute function poolday_private.sync_booking_days();

insert into public.booking_days(property_id, date, booking_id)
select b.property_id, d::date, b.id from public.bookings b
cross join lateral generate_series(b.date::timestamp, b.end_date::timestamp, interval '1 day') d
where b.status in ('pending', 'confirmed');

-- 4. O anfitrião não fecha um dia que faz parte de uma reserva ----------------------
-- Usa a mesma trava de create_booking_hold_v3, para os dois não passarem ao mesmo tempo.
create function poolday_private.guard_blocked_date() returns trigger
language plpgsql security definer set search_path to '' as $function$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.property_id::text || ':agenda', 0));
  if exists (select 1 from public.booking_days d join public.bookings b on b.id = d.booking_id
    where d.property_id = new.property_id and d.date = new.date
      and (b.status = 'confirmed' or b.payment_state <> 'awaiting_first_payment' or b.hold_expires_at > now())) then
    raise exception 'DIA_RESERVADO';
  end if;
  return new;
end $function$;
revoke all on function poolday_private.guard_blocked_date() from public, anon, authenticated;
create trigger guard_blocked_date before insert on public.blocked_dates
  for each row execute function poolday_private.guard_blocked_date();

-- 5. Preço ------------------------------------------------------------------------
-- Diária x número de dias, mais 8% do cliente. Uma reserva de vários dias conta como uma só na promoção.
create function public.quote_booking_v3(p_property_id uuid, p_days integer default 1)
returns table(daily_price numeric, days integer, listed_price numeric, guest_service_fee numeric, total_amount numeric,
  max_booking_days integer, allows_overnight boolean)
language plpgsql stable set search_path to '' as $function$
declare
  v_property public.properties%rowtype;
  v_daily numeric(10,2);
  v_listed numeric(10,2);
  v_fee numeric(10,2);
begin
  select * into v_property from public.properties where id = p_property_id and is_active and moderation_status = 'approved';
  if not found then raise exception 'ESPACO_INDISPONIVEL'; end if;
  if p_days is null or p_days < 1 then raise exception 'PERIODO_INVALIDO'; end if;
  if p_days > v_property.max_booking_days then raise exception 'LIMITE_DE_DIAS'; end if;
  v_daily := round(coalesce(v_property.price_per_day, v_property.price_per_hour)::numeric, 2);
  v_listed := v_daily * p_days;
  v_fee := round(v_listed * 0.08, 2);
  return query select v_daily, p_days, v_listed, v_fee, v_listed + v_fee, v_property.max_booking_days::integer, v_property.allows_overnight;
end $function$;
revoke all on function public.quote_booking_v3(uuid, integer) from public, anon, authenticated;
grant execute on function public.quote_booking_v3(uuid, integer) to service_role;

-- 6. Prender os dias enquanto o cliente paga -----------------------------------------
create function public.create_booking_hold_v3(p_property_id uuid, p_client_id uuid, p_start date, p_end date,
  p_overnight boolean, p_expected_total numeric, p_guests integer default null)
returns table(booking_id uuid, hold_expires_at timestamptz)
language plpgsql set search_path to '' as $function$
declare
  v_property public.properties%rowtype;
  v_end date := coalesce(p_end, p_start);
  v_days integer;
  v_wait integer := p_start - current_date;
  v_overnight boolean;
  v_booking_id uuid;
  v_expires timestamptz;
  v_promo boolean;
  v_listed numeric(10,2);
  v_guest_fee numeric(10,2);
  v_host_fee numeric(10,2);
  v_total numeric(10,2);
begin
  if p_start is null or v_end < p_start then raise exception 'PERIODO_INVALIDO'; end if;
  v_days := v_end - p_start + 1;

  perform pg_advisory_xact_lock(hashtextextended(p_client_id::text || ':datas-presas', 0));
  if (select count(*) from public.bookings x where x.client_id = p_client_id and x.status = 'pending'
      and x.payment_state = 'awaiting_first_payment' and x.hold_expires_at > now()) >= 2 then
    raise exception 'LIMITE_DATAS_PRESAS';
  end if;
  if exists (select 1 from public.properties p join public.host_verifications v on v.host_id = p.host_id join public.profiles h on h.id = p.host_id
      where p.id = p_property_id and v.due_at <= now() and not h.verified) then
    raise exception 'VERIFICACAO_PENDENTE';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_property_id::text || ':agenda', 0));

  -- Reservas vencidas que encostam no período liberam todos os dias delas.
  update public.bookings b set status = 'cancelled', payment_state = 'payment_expired', cancelled_by = 'system', cancelled_at = now()
  where b.property_id = p_property_id and b.date <= v_end and b.end_date >= p_start and b.status = 'pending'
    and b.payment_state = 'awaiting_first_payment' and coalesce(b.hold_expires_at, b.created_at + interval '2 hours') <= now();
  update public.bookings b set status = 'cancelled', payment_state = 'balance_expired', cancelled_by = 'system', cancelled_at = now(), retained_amount = b.paid_amount
  where b.property_id = p_property_id and b.date <= v_end and b.end_date >= p_start and b.status = 'pending'
    and b.payment_state in ('deposit_paid', 'awaiting_balance') and b.balance_payment_expires_at <= now();

  select * into v_property from public.properties where id = p_property_id and is_active and moderation_status = 'approved' for share;
  if not found or p_start < current_date then raise exception 'ESPACO_INDISPONIVEL'; end if;
  if p_guests is not null and (p_guests < 1 or p_guests > v_property.max_capacity) then raise exception 'CAPACIDADE_EXCEDIDA'; end if;
  if v_days > v_property.max_booking_days then raise exception 'LIMITE_DE_DIAS'; end if;
  -- Dormir só existe em reserva de 2 dias ou mais, e quem decide é o anfitrião.
  v_overnight := v_property.allows_overnight and v_days > 1;
  if p_overnight is distinct from v_overnight and (v_days > 1 or p_overnight) then raise exception 'CONDICOES_ALTERADAS'; end if;

  if coalesce(array_length(v_property.available_days, 1), 0) > 0 and exists (
    select 1 from generate_series(0, v_days - 1) n where not (extract(dow from p_start + n)::integer = any(v_property.available_days))) then
    raise exception 'DATA_INDISPONIVEL';
  end if;
  if exists (select 1 from public.blocked_dates x where x.property_id = p_property_id and x.date between p_start and v_end)
    or exists (select 1 from public.booking_days x where x.property_id = p_property_id and x.date between p_start and v_end) then
    raise exception 'DATA_INDISPONIVEL';
  end if;

  v_listed := round(coalesce(v_property.price_per_day, v_property.price_per_hour)::numeric, 2) * v_days;
  if v_listed is null or v_listed <= 0 then raise exception 'ESPACO_INDISPONIVEL'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_property.host_id::text || ':promocao', 0));
  v_promo := (select count(*) from public.bookings x where x.host_id = v_property.host_id and x.promotion_applied
    and (x.status in ('confirmed', 'completed') or
      (x.status = 'pending' and ((x.payment_state = 'awaiting_first_payment' and x.hold_expires_at > now())
        or x.payment_state in ('deposit_paid', 'awaiting_balance', 'fully_paid', 'refund_pending'))))) < 3;
  v_guest_fee := round(v_listed * 0.08, 2);
  v_host_fee := case when v_promo then 0 else round(v_listed * 0.07, 2) end;
  v_total := v_listed + v_guest_fee;
  if p_expected_total is null or round(p_expected_total, 2) <> v_total then raise exception 'PRECO_ALTERADO'; end if;

  v_expires := now() + case when v_wait >= 8 then interval '24 hours' when v_wait >= 4 then interval '2 hours'
    when v_wait >= 1 then interval '30 minutes' else interval '15 minutes' end;

  insert into public.bookings(property_id, host_id, client_id, date, end_date, overnight, guests, status, payment_state, payment_plan, pricing_version,
    total_amount, guest_service_fee, platform_fee, host_amount, fee_rate, promotion_applied, first_payment_amount, balance_amount,
    hold_expires_at, payment_expires_at, service_starts_at, service_ends_at)
  values (p_property_id, v_property.host_id, p_client_id, p_start, v_end, v_overnight, p_guests, 'pending', 'awaiting_first_payment', 'full', 2,
    v_total, v_guest_fee, v_guest_fee + v_host_fee, v_listed - v_host_fee, round((v_guest_fee + v_host_fee) / v_total, 4), v_promo, v_total, 0,
    v_expires, v_expires,
    (p_start::timestamp + make_interval(hours => coalesce(v_property.hora_inicio, 8))) at time zone 'America/Maceio',
    (v_end::timestamp + make_interval(hours => coalesce(v_property.hora_fim, 22))) at time zone 'America/Maceio')
  returning id into v_booking_id;

  perform poolday_private.notify_booking('hold:client:' || v_booking_id, p_client_id, v_booking_id, 'payment',
    case when v_days > 1 then 'Datas reservadas temporariamente' else 'Data reservada temporariamente' end,
    'Conclua o pagamento dentro do prazo indicado para manter ' || case when v_days > 1 then 'os dias bloqueados.' else 'a data bloqueada.' end, '/reservas');
  perform poolday_private.notify_booking('hold:host:' || v_booking_id, v_property.host_id, v_booking_id, 'booking', 'Nova solicitação aguardando pagamento',
    case when v_days > 1 then 'Os ' || v_days || ' dias estão bloqueados' else 'A data está bloqueada' end || ' temporariamente enquanto o cliente realiza o pagamento.', '/anfitriao');
  return query select v_booking_id, v_expires;
exception when unique_violation then raise exception 'DATA_INDISPONIVEL';
end $function$;
revoke all on function public.create_booking_hold_v3(uuid, uuid, date, date, boolean, numeric, integer) from public, anon, authenticated;
grant execute on function public.create_booking_hold_v3(uuid, uuid, date, date, boolean, numeric, integer) to service_role;

-- A versão anterior passa a usar a mesma regra (um dia). Assim não existem duas contas diferentes.
create or replace function public.create_booking_hold_v2(p_property_id uuid, p_client_id uuid, p_date date, p_guests integer, p_expected_total numeric)
returns table(booking_id uuid, hold_expires_at timestamptz)
language sql set search_path to '' as $function$
  select * from public.create_booking_hold_v3(p_property_id, p_client_id, p_date, p_date, false, p_expected_total, p_guests);
$function$;

-- 7. Datas livres ---------------------------------------------------------------------
create or replace function public.get_unavailable_dates(p_property_id uuid)
returns table(unavailable_date date)
language sql stable security definer set search_path to '' as $function$
  select d.date from public.blocked_dates d where d.property_id = p_property_id and d.date >= current_date
  union
  select d.date from public.booking_days d join public.bookings b on b.id = d.booking_id
  where d.property_id = p_property_id and d.date >= current_date
    and (b.status = 'confirmed' or b.payment_state <> 'awaiting_first_payment' or b.hold_expires_at > now());
$function$;

create or replace function public.get_available_property_ids(p_date date)
returns table(property_id uuid)
language sql stable security definer set search_path to '' as $function$
  select p.id
  from public.properties p
  where p.is_active = true
    and p.moderation_status = 'approved'
    and p_date >= current_date
    and (coalesce(array_length(p.available_days, 1), 0) = 0 or extract(dow from p_date)::integer = any(p.available_days))
    and not exists (select 1 from public.blocked_dates d where d.property_id = p.id and d.date = p_date)
    and not exists (select 1 from public.booking_days d join public.bookings b on b.id = d.booking_id
      where d.property_id = p.id and d.date = p_date
        and (b.status = 'confirmed' or b.payment_state <> 'awaiting_first_payment' or b.hold_expires_at > now()));
$function$;

-- 8. "Não consegui entrar": vale em qualquer dia da reserva e até 12h do dia seguinte ao último -----
create or replace function public.report_no_access(p_booking_id uuid, p_actor uuid)
returns timestamptz
language plpgsql set search_path to '' as $function$
declare b public.bookings%rowtype; v_local timestamp := now() at time zone 'America/Maceio'; v_at timestamptz;
begin
  select * into b from public.bookings where id=p_booking_id for update;
  if not found then raise exception 'RESERVA_NAO_ENCONTRADA'; end if;
  if p_actor is distinct from b.client_id then raise exception 'FORBIDDEN'; end if;
  if b.status<>'confirmed' or b.paid_amount<=0 then raise exception 'RESERVA_NAO_CONFIRMADA'; end if;
  if not (v_local::date between b.date and b.end_date or (v_local::date=b.end_date+1 and extract(hour from v_local)<12)) then raise exception 'FORA_DO_PRAZO'; end if;
  v_at := coalesce(b.no_access_reported_at, now());
  update public.bookings set no_access_reported_at=v_at where id=b.id;
  insert into public.admin_events(event_key,kind,severity,title,detail,entity_id)
  values('no-access:'||b.id,'payment','urgent','Cliente não conseguiu entrar no espaço',
    'Registrado às '||to_char(v_at at time zone 'America/Maceio','DD/MM/YYYY HH24:MI')||'. Fale com as duas partes e veja a conversa da reserva.',b.id)
  on conflict(event_key) do nothing;
  perform poolday_private.notify_booking('no-access:host:'||b.id,b.host_id,b.id,'booking','O cliente não conseguiu entrar',
    'O cliente avisou que não conseguiu entrar no espaço. Responda agora na conversa da reserva. A equipe PoolDay foi avisada.','/anfitriao');
  return v_at;
end;
$function$;

-- 9. Avaliação só a partir do último dia -------------------------------------------------
alter policy "Criar avaliacao" on public.reviews with check (
  auth.uid() = reviewer_id and exists (
    select 1 from public.bookings b
    where b.id = reviews.booking_id and b.client_id = auth.uid() and b.status in ('confirmed', 'completed')
      and b.end_date <= (now() at time zone 'America/Maceio')::date));

-- 10. Painel do dono: a reserva continua em "próximas" até o último dia ----------------------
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
      'proximas', (select coalesce(jsonb_agg(x order by x.data), '[]') from (select b.date as data, b.end_date as fim, coalesce(pr.name, 'Espaço') as espaco, b.total_amount as total from public.bookings b left join public.properties pr on pr.id = b.property_id
          where b.end_date >= (now() at time zone 'America/Maceio')::date and b.status = 'confirmed' order by b.date limit 5) x)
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
