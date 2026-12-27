-- Segurança do pagamento (dez/2026): a reserva só é confirmada sozinha quando a taxa do PoolDay veio junto.
-- Pagamento sem taxa, ou com taxa menor, fica registrado, gera alerta urgente no Adm e a reserva continua pendente.
-- Reembolso e contestação têm taxa 0 e seguem sendo registrados. Nenhum dado é apagado.

alter table public.payment_ledger add column if not exists taxa_conferida boolean;
comment on column public.payment_ledger.taxa_conferida is 'true: veio com a taxa do PoolDay; false: aprovado sem a taxa certa; null: ainda não aprovado.';
update public.payment_ledger set taxa_conferida=true where taxa_conferida is null and status='approved';

create or replace function public.record_installment_payment(p_payment jsonb)
returns void language plpgsql set search_path to '' as $function$
declare b public.bookings%rowtype; previous public.payment_ledger%rowtype;
  v_status text:=p_payment->>'status'; v_id text:=p_payment->>'payment_id'; v_stage text:=p_payment->>'payment_stage';
  v_time timestamptz:=(p_payment->>'provider_updated_at')::timestamptz; v_amount numeric:=(p_payment->>'amount')::numeric;
  v_refund numeric:=(p_payment->>'refunded_amount')::numeric; v_expected numeric; v_paid numeric;
  v_fee numeric:=(p_payment->>'platform_fee')::numeric; v_expected_fee numeric; v_fee_ok boolean;
  v_disputed boolean; v_external boolean;
begin
  if v_id is null or v_id!~'^[0-9]{1,30}$' or v_stage is null or v_stage not in ('deposit','balance','full') or v_time is null
    or p_payment->>'payment_created_at' is null or v_amount is null or v_amount<=0 or v_refund is null or v_refund<0 or v_refund>v_amount then raise exception 'Pagamento inválido'; end if;
  perform pg_advisory_xact_lock(hashtextextended('payment:'||v_id,0));
  select * into previous from public.payment_ledger where payment_id=v_id;
  if found and (previous.booking_id<>(p_payment->>'booking_id')::uuid or previous.amount<>v_amount or previous.payment_stage<>v_stage) then raise exception 'Identidade do pagamento divergente'; end if;
  -- Aviso repetido não faz nada, a não ser que o anterior tenha ficado sem a taxa e ela só tenha aparecido agora.
  if found and (previous.provider_updated_at>v_time
    or (previous.provider_updated_at=v_time and not (previous.taxa_conferida is false and previous.platform_fee is distinct from v_fee))) then return; end if;

  select * into b from public.bookings where id=(p_payment->>'booking_id')::uuid;
  if not found then raise exception 'Reserva não encontrada'; end if;
  perform pg_advisory_xact_lock(hashtextextended(b.property_id::text||':'||b.date::text,0));
  select * into b from public.bookings where id=b.id for update;
  v_expected:=case when v_stage='balance' then b.balance_amount else b.first_payment_amount end;
  if round(v_amount,2)<>round(v_expected,2) then raise exception 'Valor do pagamento divergente'; end if;

  -- Mesma conta de prepare_booking_installment_v2, que define a taxa cobrada no Mercado Pago.
  v_expected_fee:=case
    when b.pricing_version is distinct from 2 then round(v_expected*b.fee_rate,2)
    when v_stage='balance' then b.platform_fee-round(b.platform_fee*b.first_payment_amount/b.total_amount,2)
    when v_stage='deposit' then round(b.platform_fee*b.first_payment_amount/b.total_amount,2)
    else b.platform_fee end;
  v_fee_ok:=case
    when v_status='approved' and v_refund=0 then coalesce(v_fee>=v_expected_fee,false)
    when v_status='approved' then coalesce(previous.taxa_conferida,false)
    else previous.taxa_conferida end;

  insert into public.payment_ledger(payment_id,booking_id,host_id,status,amount,refunded_amount,platform_fee,provider_fee,host_net,payment_created_at,provider_updated_at,payment_stage,preference_id,taxa_conferida)
  values(v_id,b.id,b.host_id,v_status,v_amount,v_refund,v_fee,(p_payment->>'provider_fee')::numeric,(p_payment->>'host_net')::numeric,
    (p_payment->>'payment_created_at')::timestamptz,v_time,v_stage,p_payment->>'preference_id',v_fee_ok)
  on conflict(payment_id) do update set status=excluded.status,refunded_amount=excluded.refunded_amount,platform_fee=excluded.platform_fee,
    provider_fee=excluded.provider_fee,host_net=excluded.host_net,provider_updated_at=excluded.provider_updated_at,
    taxa_conferida=excluded.taxa_conferida,updated_at=now();

  -- Só conta como pago o que veio com a taxa: é esse valor que libera endereço e conversa.
  select coalesce(sum(amount-refunded_amount) filter(where status='approved' and taxa_conferida),0) into v_paid from public.payment_ledger where booking_id=b.id;
  update public.bookings set paid_amount=least(total_amount,v_paid) where id=b.id;

  if v_status='approved' and v_refund=0 and not v_fee_ok then
    insert into public.admin_events(event_key,kind,severity,title,detail,entity_id)
    values('fee-missing:'||v_id,'payment_conflict','urgent','Pagamento sem a taxa do PoolDay',
      'O Mercado Pago aprovou o pagamento '||v_id||', mas a taxa recebida foi R$ '||to_char(coalesce(v_fee,0),'FM999999990D00')||' e o esperado era R$ '||to_char(coalesce(v_expected_fee,0),'FM999999990D00')
      ||'. Este pagamento não confirmou a reserva. Confira no Mercado Pago e fale com o cliente e o anfitrião.',b.id) on conflict(event_key) do nothing;
    if b.status='pending' then
      perform poolday_private.notify_booking('fee-missing:client:'||v_id,b.client_id,b.id,'payment','Pagamento em conferência',
        'Seu pagamento foi aprovado e está em conferência. Não pague de novo. Se precisar, fale com o suporte do PoolDay.','/reservas');
    end if;
  elsif v_status='approved' and v_refund=0 and b.status='pending' then
    if v_stage='deposit' and b.payment_state='awaiting_first_payment' then
      update public.bookings set payment_state='deposit_paid',deposit_payment_id=v_id,payment_id=coalesce(payment_id,v_id),paid_amount=least(total_amount,v_paid) where id=b.id;
      perform poolday_private.notify_booking('deposit:client:'||v_id,b.client_id,b.id,'payment','Entrada confirmada',
        'Recebemos 50% da reserva. O restante deverá ser pago até o prazo mostrado em Minhas Reservas.','/reservas');
      perform poolday_private.notify_booking('deposit:host:'||v_id,b.host_id,b.id,'payment','Entrada da reserva confirmada',
        'A data continua bloqueada. O cliente ainda precisa pagar o saldo restante.','/anfitriao');
    elsif (v_stage='balance' and b.payment_state in ('deposit_paid','awaiting_balance')) or (v_stage='full' and b.payment_state='awaiting_first_payment') then
      update public.bookings set status='confirmed',payment_state='fully_paid',paid_amount=least(total_amount,v_paid),
        payment_id=coalesce(payment_id,v_id),balance_payment_id=case when v_stage='balance' then v_id else balance_payment_id end where id=b.id;
      perform poolday_private.notify_booking('paid:client:'||v_id,b.client_id,b.id,'payment','Reserva confirmada',
        'O pagamento total foi confirmado. O endereço e as instruções do espaço já estão disponíveis.','/reservas');
      perform poolday_private.notify_booking('paid:host:'||v_id,b.host_id,b.id,'payment','Reserva totalmente paga',
        'O pagamento foi confirmado e a diária está garantida.','/anfitriao');
    end if;
  elsif v_status='approved' and v_refund=0 and b.status<>'pending' then
    insert into public.admin_events(event_key,kind,severity,title,detail,entity_id)
    values('late-payment:'||v_id,'payment_conflict','urgent','Pagamento aprovado após encerramento da reserva',
      'Conferir pagamento e realizar eventual reembolso no Mercado Pago.',b.id) on conflict(event_key) do nothing;
  end if;

  if v_status in ('rejected','refunded','charged_back','in_mediation') or v_refund>0 then
    v_disputed := v_status in ('charged_back','in_mediation');
    -- Toda devolução feita pelo PoolDay passa antes por refund_pending ou cancelled.
    v_external := not v_disputed and (v_status='refunded' or v_refund>0) and b.payment_state<>'refund_pending' and b.status<>'cancelled';
    insert into public.admin_events(event_key,kind,severity,title,detail,entity_id)
    values('payment:'||v_id||':'||v_status||':'||v_refund,'payment',case when v_disputed or v_external then 'urgent' else 'review' end,
      case when v_disputed then 'Cliente contestou o pagamento' when v_external then 'Devolução feita fora do PoolDay' else 'Pagamento precisa de atenção' end,
      case when v_external then 'O valor foi devolvido direto no Mercado Pago, e a reserva continua ativa. Pode ser negociação por fora.' else v_status end,b.id) on conflict(event_key) do nothing;
  end if;
end;
$function$;
revoke all on function public.record_installment_payment(jsonb) from public, anon, authenticated;
grant execute on function public.record_installment_payment(jsonb) to service_role;
