-- Taxa dividida (dez/2026). Vale só para reservas novas; nenhum dado é apagado ou alterado.
-- - Cliente: 8% somados à diária anunciada, em toda reserva.
-- - Anfitrião: 0% nas 3 primeiras reservas; depois, 7% descontados da diária.
-- Exemplo com diária de R$ 500, a partir da 4ª: cliente paga 540, anfitrião recebe 465, PoolDay recebe 75.
-- platform_fee guarda a soma das duas taxas: é o valor enviado ao Mercado Pago em marketplace_fee.
-- fee_rate guarda quanto essa soma representa do total pago (usado nos cancelamentos).

create or replace function public.create_booking_hold_v2(p_property_id uuid, p_client_id uuid, p_date date, p_guests integer, p_expected_total numeric)
 returns table(booking_id uuid, hold_expires_at timestamp with time zone)
 language plpgsql
 set search_path to ''
as $function$
declare
  v_hold record;
  v_booking public.bookings%rowtype;
  v_promo_count integer;
  v_promo boolean;
  v_listed numeric(10,2);
  v_total numeric(10,2);
  v_guest_fee numeric(10,2);
  v_host_fee numeric(10,2);
  v_fee numeric(10,2);
  v_first numeric(10,2);
begin
  perform pg_advisory_xact_lock(hashtextextended(p_client_id::text||':datas-presas',0));
  if (select count(*) from public.bookings x where x.client_id=p_client_id and x.status='pending'
      and x.payment_state='awaiting_first_payment' and x.hold_expires_at>now()) >= 2 then
    raise exception 'LIMITE_DATAS_PRESAS';
  end if;
  if exists(select 1 from public.properties p join public.host_verifications v on v.host_id=p.host_id join public.profiles h on h.id=p.host_id
      where p.id=p_property_id and v.due_at<=now() and not h.verified) then
    raise exception 'VERIFICACAO_PENDENTE';
  end if;

  select * into v_hold from public.create_booking_hold(p_property_id,p_client_id,p_date,p_guests);
  select * into v_booking from public.bookings where id=v_hold.booking_id for update;
  perform pg_advisory_xact_lock(hashtextextended(v_booking.host_id::text||':promocao',0));

  select count(*) into v_promo_count from public.bookings x
  where x.host_id=v_booking.host_id and x.id<>v_booking.id and x.promotion_applied
    and (x.status in ('confirmed','completed') or
      (x.status='pending' and ((x.payment_state='awaiting_first_payment' and x.hold_expires_at>now())
        or x.payment_state in ('deposit_paid','awaiting_balance','fully_paid','refund_pending'))));

  v_promo := v_promo_count < 3;
  v_listed := round(v_booking.total_amount,2);
  v_guest_fee := round(v_listed*0.08,2);
  v_host_fee := case when v_promo then 0.00 else round(v_listed*0.07,2) end;
  v_fee := v_guest_fee+v_host_fee;
  v_total := v_listed+v_guest_fee;
  if p_expected_total is null or round(p_expected_total,2) <> v_total then
    raise exception 'PRECO_ALTERADO';
  end if;
  v_first := v_total;

  update public.bookings set
    pricing_version=2,
    payment_plan='full',
    balance_due_at=null,
    balance_payment_expires_at=null,
    guest_service_fee=v_guest_fee,
    total_amount=v_total,
    platform_fee=v_fee,
    host_amount=v_listed-v_host_fee,
    fee_rate=round(v_fee/v_total,4),
    promotion_applied=v_promo,
    first_payment_amount=v_first,
    balance_amount=v_total-v_first,
    payment_expires_at=v_booking.hold_expires_at
  where id=v_booking.id;
  return query select v_hold.booking_id,v_hold.hold_expires_at;
end;
$function$;

create or replace function public.quote_booking_v2(p_property_id uuid)
 returns table(listed_price numeric, guest_service_fee numeric, total_amount numeric, promotion_applied boolean)
 language plpgsql
 set search_path to ''
as $function$
declare
  v_property public.properties%rowtype;
  v_promo_count integer;
  v_price numeric(10,2);
  v_guest_fee numeric(10,2);
  v_promo boolean;
begin
  select * into v_property from public.properties where id=p_property_id and is_active and moderation_status='approved';
  if not found then raise exception 'ESPACO_INDISPONIVEL'; end if;
  select count(*) into v_promo_count from public.bookings x
  where x.host_id=v_property.host_id and x.promotion_applied
    and (x.status in ('confirmed','completed') or
      (x.status='pending' and ((x.payment_state='awaiting_first_payment' and x.hold_expires_at>now())
        or x.payment_state in ('deposit_paid','awaiting_balance','fully_paid','refund_pending'))));
  v_promo := v_promo_count < 3;
  v_price := round(coalesce(v_property.price_per_day,v_property.price_per_hour)::numeric,2);
  v_guest_fee := round(v_price*0.08,2);
  return query select v_price,v_guest_fee,v_price+v_guest_fee,v_promo;
end;
$function$;
