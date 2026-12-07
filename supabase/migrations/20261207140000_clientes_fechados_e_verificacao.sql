-- 1) Site fechado para clientes (pré-lançamento) com lista de espera.
-- 2) Verificação do anfitrião dentro do site (documentos em pasta privada; só a administração vê).
-- Nada é apagado.

-- 1. Configuração do site -------------------------------------------------------------------------
create table if not exists public.site_config (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.site_config enable row level security;
revoke all on public.site_config from public, anon, authenticated;
grant all on public.site_config to service_role;
insert into public.site_config (chave, valor) values ('clientes_abertos', 'false'::jsonb) on conflict (chave) do nothing;

create or replace function public.clientes_abertos() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (valor #>> '{}')::boolean from public.site_config where chave = 'clientes_abertos'), true)
$$;
revoke all on function public.clientes_abertos() from public;
grant execute on function public.clientes_abertos() to anon, authenticated, service_role;

create table if not exists public.lista_espera (
  id bigserial primary key,
  nome text not null check (char_length(nome) between 2 and 80),
  whatsapp text not null unique check (whatsapp ~ '^[0-9]{10,13}$'),
  cidade text check (cidade is null or char_length(cidade) <= 80),
  created_at timestamptz not null default now()
);
alter table public.lista_espera enable row level security;
revoke all on public.lista_espera from public, anon, authenticated;
grant all on public.lista_espera to service_role;

create or replace function public.entrar_lista_espera(p_nome text, p_whatsapp text, p_cidade text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_nome text := left(trim(coalesce(p_nome, '')), 80);
        v_zap text := regexp_replace(coalesce(p_whatsapp, ''), '[^0-9]', '', 'g');
        v_cidade text := nullif(left(trim(coalesce(p_cidade, '')), 80), '');
begin
  if char_length(v_nome) < 2 then return 'NOME_INVALIDO'; end if;
  if v_zap !~ '^[0-9]{10,13}$' then return 'WHATSAPP_INVALIDO'; end if;
  if (select count(*) from public.lista_espera where created_at > now() - interval '1 minute') >= 30 then return 'TENTE_DEPOIS'; end if;
  insert into public.lista_espera (nome, whatsapp, cidade) values (v_nome, v_zap, v_cidade)
  on conflict (whatsapp) do update set nome = excluded.nome, cidade = coalesce(excluded.cidade, public.lista_espera.cidade);
  return 'OK';
end $$;
revoke all on function public.entrar_lista_espera(text, text, text) from public;
grant execute on function public.entrar_lista_espera(text, text, text) to anon, authenticated;

create or replace function public.admin_definir_clientes_abertos(p_actor uuid, p_abertos boolean, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb;
begin
  if not exists (select 1 from public.admin_members where user_id = p_actor) then raise exception 'ACESSO_NEGADO'; end if;
  select valor into v_antes from public.site_config where chave = 'clientes_abertos';
  insert into public.site_config (chave, valor, atualizado_em) values ('clientes_abertos', to_jsonb(p_abertos), now())
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
  insert into public.admin_audit (actor_id, action, entity_id, reason, before_data, after_data)
  values (p_actor, case when p_abertos then 'abrir_clientes' else 'fechar_clientes' end, null, p_motivo, jsonb_build_object('clientes_abertos', v_antes), jsonb_build_object('clientes_abertos', p_abertos));
end $$;
revoke all on function public.admin_definir_clientes_abertos(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_definir_clientes_abertos(uuid, boolean, text) to service_role;

-- 2. Verificação do anfitrião ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verificacao-anfitriao', 'verificacao-anfitriao', false, 52428800,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime','video/3gpp','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Cada anfitrião só envia e só vê arquivos da própria pasta (<id da conta>/...). Ninguém apaga ou troca pelo site.
drop policy if exists "Anfitriao envia os proprios documentos" on storage.objects;
create policy "Anfitriao envia os proprios documentos" on storage.objects for insert to authenticated
  with check (bucket_id = 'verificacao-anfitriao' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Anfitriao ve os proprios documentos" on storage.objects;
create policy "Anfitriao ve os proprios documentos" on storage.objects for select to authenticated
  using (bucket_id = 'verificacao-anfitriao' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table if not exists public.verificacao_envios (
  host_id uuid primary key references public.profiles(id) on delete cascade,
  doc_frente text not null,
  doc_verso text not null,
  selfie text not null,
  video text not null,
  chave_pix text not null check (char_length(chave_pix) between 3 and 140),
  status text not null default 'enviado' check (status in ('enviado', 'aprovado', 'recusado')),
  motivo text,
  enviado_em timestamptz not null default now(),
  analisado_em timestamptz,
  analisado_por uuid references auth.users(id)
);
alter table public.verificacao_envios enable row level security;
revoke all on public.verificacao_envios from public, anon, authenticated;
grant select on public.verificacao_envios to authenticated;
grant all on public.verificacao_envios to service_role;
drop policy if exists "Anfitriao ve a propria verificacao" on public.verificacao_envios;
create policy "Anfitriao ve a propria verificacao" on public.verificacao_envios for select to authenticated
  using (host_id = (select auth.uid()));

create or replace function public.enviar_verificacao(p_doc_frente text, p_doc_verso text, p_selfie text, p_video text, p_chave_pix text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_status text; v_arquivo text; v_pix text := trim(coalesce(p_chave_pix, ''));
begin
  if v_uid is null then return 'ENTRE_NA_CONTA'; end if;
  if not exists (select 1 from public.profiles where id = v_uid and role = 'host') then return 'SO_ANFITRIAO'; end if;
  select status into v_status from public.verificacao_envios where host_id = v_uid;
  if v_status in ('enviado', 'aprovado') then return 'JA_ENVIADO'; end if;
  if char_length(v_pix) < 3 or char_length(v_pix) > 140 then return 'PIX_INVALIDO'; end if;
  foreach v_arquivo in array array[p_doc_frente, p_doc_verso, p_selfie, p_video] loop
    if v_arquivo is null or split_part(v_arquivo, '/', 1) <> v_uid::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'verificacao-anfitriao' and o.name = v_arquivo) then
      return 'ARQUIVO_FALTANDO';
    end if;
  end loop;
  insert into public.verificacao_envios (host_id, doc_frente, doc_verso, selfie, video, chave_pix, status, motivo, enviado_em, analisado_em, analisado_por)
  values (v_uid, p_doc_frente, p_doc_verso, p_selfie, p_video, v_pix, 'enviado', null, now(), null, null)
  on conflict (host_id) do update set doc_frente = excluded.doc_frente, doc_verso = excluded.doc_verso, selfie = excluded.selfie, video = excluded.video,
    chave_pix = excluded.chave_pix, status = 'enviado', motivo = null, enviado_em = now(), analisado_em = null, analisado_por = null;
  insert into public.admin_events (event_key, kind, severity, title, detail, entity_id)
  values ('verificacao:' || v_uid || ':' || gen_random_uuid(), 'verification', 'review', 'Verificação de anfitrião para analisar',
    'Documentos, selfie e vídeo enviados pelo site. Confira na aba Pessoas.', v_uid)
  on conflict (event_key) do nothing;
  return 'OK';
end $$;
revoke all on function public.enviar_verificacao(text, text, text, text, text) from public, anon;
grant execute on function public.enviar_verificacao(text, text, text, text, text) to authenticated;

create or replace function public.admin_decidir_verificacao(p_actor uuid, p_host uuid, p_aprovar boolean, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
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
    case when p_aprovar then 'Seus documentos foram aprovados. Agora você é um anfitrião verificado no PoolDay.'
         else 'Sua verificação foi recusada: ' || p_motivo || ' Envie os arquivos de novo pelo painel.' end,
    '/anfitriao')
  on conflict (event_key) do nothing;
end $$;
revoke all on function public.admin_decidir_verificacao(uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_decidir_verificacao(uuid, uuid, boolean, text) to service_role;

-- A administração registra na auditoria quando abre os documentos de alguém.
create or replace function public.admin_registrar_visualizacao_documentos(p_actor uuid, p_host uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.admin_members where user_id = p_actor) then raise exception 'ACESSO_NEGADO'; end if;
  insert into public.admin_audit (actor_id, action, entity_id, reason) values (p_actor, 'ver_documentos_verificacao', p_host, 'Abriu os documentos da verificação para analisar.');
end $$;
revoke all on function public.admin_registrar_visualizacao_documentos(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_registrar_visualizacao_documentos(uuid, uuid) to service_role;
