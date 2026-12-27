-- Verificação do anfitrião mais simples, a pedido do dono (dez/2026):
-- prazo de 15 dias e só um vídeo de até 1 minuto da piscina + chave Pix. Sem foto de documento nem selfie.
-- Nada é apagado: as colunas antigas continuam existindo, só deixam de ser obrigatórias.

alter table public.verificacao_envios alter column doc_frente drop not null;
alter table public.verificacao_envios alter column doc_verso drop not null;
alter table public.verificacao_envios alter column selfie drop not null;

create or replace function public.enviar_verificacao_video(p_video text, p_chave_pix text) returns text
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_status text; v_pix text := trim(coalesce(p_chave_pix, ''));
begin
  if v_uid is null then return 'ENTRE_NA_CONTA'; end if;
  if not exists (select 1 from public.profiles where id = v_uid and role = 'host') then return 'SO_ANFITRIAO'; end if;
  select status into v_status from public.verificacao_envios where host_id = v_uid;
  if v_status in ('enviado', 'aprovado') then return 'JA_ENVIADO'; end if;
  if char_length(v_pix) < 3 or char_length(v_pix) > 140 then return 'PIX_INVALIDO'; end if;
  if p_video is null or split_part(p_video, '/', 1) <> v_uid::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'verificacao-anfitriao' and o.name = p_video) then
    return 'ARQUIVO_FALTANDO';
  end if;
  insert into public.verificacao_envios (host_id, video, chave_pix, status, enviado_em)
  values (v_uid, p_video, v_pix, 'enviado', now())
  on conflict (host_id) do update set doc_frente = null, doc_verso = null, selfie = null, video = excluded.video,
    chave_pix = excluded.chave_pix, status = 'enviado', motivo = null, enviado_em = now(), analisado_em = null, analisado_por = null;
  insert into public.admin_events (event_key, kind, severity, title, detail, entity_id)
  values ('verificacao:' || v_uid || ':' || gen_random_uuid(), 'verification', 'review', 'Verificação de anfitrião para analisar',
    'Vídeo da piscina enviado pelo site. Confira no início da administração.', v_uid)
  on conflict (event_key) do nothing;
  return 'OK';
end $$;
revoke all on function public.enviar_verificacao_video(text, text) from public, anon;
grant execute on function public.enviar_verificacao_video(text, text) to authenticated;

create or replace function poolday_private.start_host_verification() returns trigger
language plpgsql security definer set search_path to '' as $$
declare v_due timestamptz := now() + interval '15 days';
begin
  if exists(select 1 from public.properties where host_id = new.host_id and id <> new.id) then return new; end if;
  if exists(select 1 from public.profiles where id = new.host_id and verified) then return new; end if;
  insert into public.host_verifications(host_id, due_at) values (new.host_id, v_due) on conflict (host_id) do nothing;
  if found then
    perform poolday_private.notify_booking('verify:host:' || new.host_id, new.host_id, null, 'verification',
      'Falta um vídeo da sua piscina',
      'Envie pelo painel um vídeo de até 1 minuto até ' || to_char(v_due at time zone 'America/Maceio', 'DD/MM/YYYY') || '. Depois desse prazo, seu espaço para de receber novas reservas.',
      '/anfitriao');
  end if;
  return new;
end $$;

create or replace function public.admin_decidir_verificacao(p_actor uuid, p_host uuid, p_aprovar boolean, p_motivo text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_antes jsonb;
begin
  if not exists (select 1 from public.admin_members where user_id = p_actor) then raise exception 'ACESSO_NEGADO'; end if;
  select to_jsonb(v) - 'chave_pix' into v_antes from public.verificacao_envios v where host_id = p_host and status = 'enviado' for update;
  if v_antes is null then raise exception 'NADA_PARA_ANALISAR'; end if;
  update public.verificacao_envios set status = case when p_aprovar then 'aprovado' else 'recusado' end,
    motivo = case when p_aprovar then null else p_motivo end, analisado_em = now(), analisado_por = p_actor
  where host_id = p_host;
  if p_aprovar then update public.profiles set verified = true where id = p_host; end if;
  update public.admin_events set resolved_at = now(), resolved_by = p_actor
  where entity_id = p_host and kind = 'verification' and resolved_at is null;
  insert into public.admin_audit (actor_id, action, entity_id, reason, before_data, after_data)
  values (p_actor, case when p_aprovar then 'aprovar_verificacao' else 'recusar_verificacao' end, p_host, p_motivo, v_antes,
    jsonb_build_object('status', case when p_aprovar then 'aprovado' else 'recusado' end));
  insert into public.notifications (event_key, user_id, kind, title, message, action_url)
  values ('verificacao-decisao:' || p_host || ':' || gen_random_uuid(), p_host, 'account',
    case when p_aprovar then 'Conta verificada' else 'Verificação recusada' end,
    case when p_aprovar then 'Seu vídeo foi aprovado. Agora você é um anfitrião verificado no PoolDay.'
         else 'Sua verificação foi recusada: ' || p_motivo || ' Envie o vídeo de novo pelo painel.' end,
    '/anfitriao')
  on conflict (event_key) do nothing;
end $$;
revoke all on function public.admin_decidir_verificacao(uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_decidir_verificacao(uuid, uuid, boolean, text) to service_role;

-- Quem já está com prazo correndo também passa a ter 15 dias, contados do primeiro espaço. Só aumenta, nunca diminui.
update public.host_verifications set due_at = created_at + interval '15 days'
where due_at < created_at + interval '15 days';
