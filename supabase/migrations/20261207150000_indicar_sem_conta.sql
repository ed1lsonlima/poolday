-- Indicar sem criar conta: a pessoa informa só nome, WhatsApp e e-mail e recebe o link na hora.
-- CPF e chave Pix deixam de ser pedidos na página; a administração combina o Pix pelo WhatsApp na hora de pagar.
-- Não apaga dados. A única linha que já existe em indicadores ganha um "id" igual ao user_id dela,
-- então tudo o que já aponta para ela (indicações, avisos, painel) continua igual.
begin;

-- 1. Indicador passa a ter um id próprio; a conta (user_id) vira opcional --------------------------
alter table public.indicadores add column if not exists id uuid;
update public.indicadores set id = user_id where id is null;
alter table public.indicadores alter column id set not null;
alter table public.indicadores alter column id set default gen_random_uuid();

alter table public.indicacoes drop constraint if exists indicacoes_indicador_id_fkey;
alter table public.indicadores drop constraint if exists indicadores_pkey;
alter table public.indicadores add constraint indicadores_pkey primary key (id);
alter table public.indicadores alter column user_id drop not null;
alter table public.indicadores drop constraint if exists indicadores_user_id_key;
alter table public.indicadores add constraint indicadores_user_id_key unique (user_id);
alter table public.indicacoes add constraint indicacoes_indicador_id_fkey
  foreign key (indicador_id) references public.indicadores(id) on delete restrict;

-- Sem conta, nome, WhatsApp e e-mail são obrigatórios (é por eles que a administração entra em contato).
alter table public.indicadores drop constraint if exists indicadores_contato_check;
alter table public.indicadores add constraint indicadores_contato_check
  check (user_id is not null or (nome is not null and whatsapp is not null and email is not null));
-- Um link por WhatsApp entre quem não tem conta.
create unique index if not exists indicadores_whatsapp_sem_conta_idx on public.indicadores (whatsapp) where user_id is null;

-- 2. Avisos no sino só para quem tem conta -----------------------------------------------------------
create or replace function poolday_private.avisar_indicador(p_user uuid, p_chave text, p_titulo text, p_texto text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (event_key, user_id, booking_id, kind, title, message, action_url)
  select p_chave, p_user, null, 'referral', p_titulo, p_texto, '/indique/painel'
  where exists (select 1 from public.profiles where id = p_user)
  on conflict (event_key) do nothing;
$$;

-- 3. Pegar o link: aberto para quem não tem conta ------------------------------------------------------
create or replace function public.pegar_link_indicacao(p_nome text, p_whatsapp text, p_email text,
  p_utm_source text default null, p_utm_medium text default null, p_utm_campaign text default null)
returns table (codigo text, nome text)
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.indicadores; v_codigo text; v_whats text; v_email text; v_prefixo text;
  v_cfg public.programa_indicacao; v_nome text := trim(coalesce(p_nome, ''));
begin
  v_whats := right(regexp_replace(coalesce(p_whatsapp, ''), '[^0-9]', '', 'g'), 11);
  v_email := lower(trim(coalesce(p_email, '')));
  if char_length(v_nome) not between 2 and 80 then raise exception 'NOME_INVALIDO'; end if;
  if v_whats !~ '^[1-9][0-9]9?[0-9]{8}$' then raise exception 'WHATSAPP_INVALIDO'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' or char_length(v_email) > 120 then raise exception 'EMAIL_INVALIDO'; end if;

  -- Quem já tem link recebe o mesmo de novo.
  if v_uid is not null then
    select * into v_row from public.indicadores i where i.user_id = v_uid;
  end if;
  if v_row.id is null then
    select * into v_row from public.indicadores i where i.user_id is null and i.whatsapp = v_whats;
  end if;
  if v_row.id is not null then
    if not v_row.ativo then raise exception 'LINK_BLOQUEADO'; end if;
    return query select v_row.codigo, coalesce(nullif(split_part(v_row.nome, ' ', 1), ''), v_nome);
    return;
  end if;

  select * into v_cfg from public.programa_indicacao;
  if not v_cfg.ativo or v_cfg.encerrado_em is not null then raise exception 'VAGAS_ENCERRADAS'; end if;
  if v_uid is not null and exists (select 1 from public.profiles where id = v_uid and suspended) then raise exception 'CONTA_SUSPENSA'; end if;
  -- Freio contra robô: no máximo 30 links novos sem conta a cada 10 minutos no site todo.
  if v_uid is null and (select count(*) from public.indicadores where user_id is null and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'TENTE_MAIS_TARDE';
  end if;

  v_prefixo := rpad(left(regexp_replace(upper(translate(v_nome, 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')), '[^A-Z]', '', 'g'), 3), 3, 'P');
  loop
    v_codigo := v_prefixo || (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1), '')
      from (select uuid_send(gen_random_uuid()) as b) x, generate_series(0, 3) i);
    exit when not exists (select 1 from public.indicadores i where i.codigo = v_codigo);
  end loop;
  insert into public.indicadores (id, user_id, codigo, nome, whatsapp, email, aceite_regras_em, utm_source, utm_medium, utm_campaign)
  values (coalesce(v_uid, gen_random_uuid()), v_uid, v_codigo, v_nome, v_whats, v_email, now(),
    nullif(left(trim(coalesce(p_utm_source, '')), 60), ''), nullif(left(trim(coalesce(p_utm_medium, '')), 60), ''),
    nullif(left(trim(coalesce(p_utm_campaign, '')), 100), ''))
  returning * into v_row;
  return query select v_row.codigo, split_part(v_row.nome, ' ', 1);
end;
$$;
revoke all on function public.pegar_link_indicacao(text, text, text, text, text, text) from public;
grant execute on function public.pegar_link_indicacao(text, text, text, text, text, text) to anon, authenticated;

-- 4. Funções que achavam o indicador pelo user_id passam a achar pelo id -------------------------------
-- (Para quem tem conta, id = user_id, então o resultado é o mesmo de antes.)

create or replace function poolday_private.autoindicacao(p_indicador uuid, p_anfitriao uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare i public.indicadores; h public.profiles; h_email text; h_cpf text; h_phone text; i_phone text; motivos text[] := array[]::text[];
begin
  select * into i from public.indicadores where id = p_indicador;
  select * into h from public.profiles where id = p_anfitriao;
  select lower(email) into h_email from auth.users where id = p_anfitriao;
  select cpf into h_cpf from public.documentos_anfitriao where user_id = p_anfitriao;
  h_phone := right(regexp_replace(coalesce(h.phone, ''), '[^0-9]', '', 'g'), 11);
  i_phone := right(regexp_replace(coalesce(i.whatsapp, ''), '[^0-9]', '', 'g'), 11);
  if p_indicador = p_anfitriao or i.user_id = p_anfitriao then motivos := array_append(motivos, 'mesma conta'); end if;
  if h_cpf is not null and (h_cpf = i.cpf or h_cpf = i.chave_pix) then motivos := array_append(motivos, 'mesmo CPF'); end if;
  if h_email is not null and (h_email = lower(i.email) or h_email = lower(i.chave_pix)) then motivos := array_append(motivos, 'mesmo e-mail'); end if;
  if char_length(h_phone) >= 10 and (h_phone = i_phone or '+55' || h_phone = i.chave_pix) then motivos := array_append(motivos, 'mesmo WhatsApp'); end if;
  return nullif(array_to_string(motivos, ', '), '');
end;
$$;

create or replace function public.registrar_indicacao(p_codigo text, p_clicado_em timestamptz default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_host public.profiles; v_ind public.indicadores; v_codigo text := upper(trim(coalesce(p_codigo, '')));
  v_property uuid; v_motivo text; v_cfg public.programa_indicacao;
begin
  if v_uid is null then return 'LOGIN_NECESSARIO'; end if;
  if v_codigo !~ '^[A-Z0-9]{6,12}$' then return 'CODIGO_INVALIDO'; end if;
  select * into v_host from public.profiles where id = v_uid;
  if not found or v_host.role <> 'host' or v_host.suspended then return 'NAO_E_ANFITRIAO'; end if;
  if exists (select 1 from public.indicacoes where anfitriao_id = v_uid) then return 'JA_REGISTRADA'; end if;
  if v_host.created_at < now() - interval '72 hours'
     or exists (select 1 from public.properties where host_id = v_uid and moderation_status = 'approved') then
    return 'CONTA_ANTIGA';
  end if;
  select * into v_ind from public.indicadores where codigo = v_codigo;
  if not found or not v_ind.ativo then return 'CODIGO_INVALIDO'; end if;
  select * into v_cfg from public.programa_indicacao;
  if not v_cfg.ativo then return 'PROGRAMA_DESLIGADO'; end if;

  v_motivo := poolday_private.autoindicacao(v_ind.id, v_uid);
  if v_motivo is not null then
    insert into public.admin_events (event_key, kind, severity, title, detail, entity_id)
    values ('autoindicacao:' || v_uid, 'referral_self', 'review', 'Tentativa de autoindicação bloqueada',
      'Dados iguais entre quem indicou e o anfitrião (' || v_motivo || '). Nenhuma indicação foi registrada.', v_uid)
    on conflict (event_key) do nothing;
    return 'AUTOINDICACAO';
  end if;

  select id into v_property from public.properties where host_id = v_uid order by created_at limit 1;
  insert into public.indicacoes (indicador_id, anfitriao_id, status, property_id, aguardando_em, clicado_em)
  values (v_ind.id, v_uid, case when v_property is null then 'cadastrou' else 'aguardando_aprovacao' end,
    v_property, case when v_property is null then null else now() end,
    case when p_clicado_em between now() - interval '60 days' and now() then p_clicado_em end)
  on conflict (anfitriao_id) do nothing;
  perform poolday_private.avisar_indicador(v_ind.id, 'indicacao-conta:' || v_uid, 'Alguém criou a conta pelo seu link',
    'Boa notícia: ' || coalesce(nullif(split_part(trim(v_host.name), ' ', 1), ''), 'o anfitrião') || ' criou a conta pelo seu link! Você recebe os '
    || poolday_private.reais(v_cfg.valor_centavos) || ' quando o espaço dele for cadastrado completo e aprovado pelo PoolDay. Por enquanto, ainda não há valor.');
  if (select count(*) from public.indicacoes where indicador_id = v_ind.id and created_at > now() - interval '24 hours') >= 3 then
    insert into public.admin_events (event_key, kind, severity, title, detail, entity_id)
    values ('indicador-rapido:' || v_ind.id || ':' || to_char(now(), 'YYYYMMDD'), 'referral_self', 'review', 'Muitos cadastros pelo mesmo link em 24 horas',
      'O indicador ' || coalesce(v_ind.nome, '') || ' trouxe 3 ou mais contas em menos de 24 horas.', v_ind.id)
    on conflict (event_key) do nothing;
  end if;
  return 'REGISTRADA';
end;
$$;

create or replace function poolday_private.avancar_indicacao() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ind public.indicacoes; v_indicador public.indicadores; v_cfg public.programa_indicacao; v_pagas integer; v_motivo text; v_nome text;
begin
  if new.moderation_status = 'pending' then
    update public.indicacoes set status = 'aguardando_aprovacao', property_id = coalesce(property_id, new.id),
      aguardando_em = coalesce(aguardando_em, now()), updated_at = now()
    where anfitriao_id = new.host_id and status = 'cadastrou' returning * into v_ind;
    if found then
      select * into v_indicador from public.indicadores where id = v_ind.indicador_id;
      select valor_centavos into v_pagas from public.programa_indicacao;
      perform poolday_private.avisar_indicador(v_ind.indicador_id, 'indicacao-analise:' || v_ind.id, 'Espaço indicado em análise',
        'O espaço que você indicou foi enviado e está em análise. Ainda não há valor: você recebe ' || poolday_private.reais(v_pagas) || ' se ele for aprovado.');
      insert into public.admin_events (event_key, kind, severity, title, detail, entity_id)
      values ('indicado-analise:' || new.id, 'referral', 'review', 'Espaço indicado aguardando aprovação',
        'Indicado por ' || coalesce(v_indicador.nome, 'indicador') || '. Use a checklist na aba Indicações antes de aprovar.', new.id)
      on conflict (event_key) do nothing;
    end if;
    return new;
  end if;
  if new.moderation_status <> 'approved' or (tg_op = 'UPDATE' and old.moderation_status = 'approved') then return new; end if;

  select * into v_ind from public.indicacoes
  where anfitriao_id = new.host_id and status in ('cadastrou', 'aguardando_aprovacao') for update;
  if not found then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('programa_indicacao', 0));
  select * into v_cfg from public.programa_indicacao for update;
  select * into v_indicador from public.indicadores where id = v_ind.indicador_id;
  select count(*) into v_pagas from public.indicacoes where status in ('a_pagar', 'paga') and valor_centavos > 0;
  v_motivo := poolday_private.autoindicacao(v_ind.indicador_id, v_ind.anfitriao_id);
  select coalesce(nullif(split_part(trim(name), ' ', 1), ''), 'o anfitrião') into v_nome from public.profiles where id = v_ind.anfitriao_id;

  if v_motivo is not null then
    update public.indicacoes set status = 'recusada', recusada_em = now(), property_id = new.id, updated_at = now(),
      recusa_motivo = 'Autoindicação: ' || v_motivo || '.' where id = v_ind.id;
  elsif not coalesce(v_indicador.ativo, false) then
    update public.indicacoes set status = 'recusada', recusada_em = now(), property_id = new.id, updated_at = now(),
      recusa_motivo = 'Link do indicador bloqueado.' where id = v_ind.id;
  elsif v_cfg.ativo and v_cfg.encerrado_em is null and v_pagas < v_cfg.vagas
     or (v_cfg.encerrado_em is not null and v_ind.created_at <= v_cfg.encerrado_em and now() <= v_cfg.encerrado_em + make_interval(days => v_cfg.tolerancia_dias)) then
    update public.indicacoes set status = 'a_pagar', aprovada_em = now(), property_id = new.id, valor_centavos = v_cfg.valor_centavos, updated_at = now()
    where id = v_ind.id;
    if v_cfg.encerrado_em is null and v_pagas + 1 >= v_cfg.vagas then
      update public.programa_indicacao set encerrado_em = now(), updated_at = now();
    end if;
    perform poolday_private.avisar_indicador(v_ind.indicador_id, 'indicacao-aprovada:' || v_ind.id, 'Espaço aprovado: você vai receber',
      'O espaço de ' || v_nome || ' foi aprovado. Você recebe ' || poolday_private.reais(v_cfg.valor_centavos) || ' no Pix em até 7 dias.');
    -- Quem indicou sem conta não tem sino: a administração é avisada para chamar no WhatsApp e combinar o Pix.
    if v_indicador.user_id is null then
      insert into public.admin_events (event_key, kind, severity, title, detail, entity_id)
      values ('indicacao-pagar:' || v_ind.id, 'referral', 'review', 'Indicação aprovada: combinar o Pix',
        'Chame ' || coalesce(v_indicador.nome, 'quem indicou') || ' no WhatsApp ' || coalesce(v_indicador.whatsapp, '') ||
        ' para pegar a chave Pix e pagar ' || poolday_private.reais(v_cfg.valor_centavos) || '.', v_ind.id)
      on conflict (event_key) do nothing;
    end if;
  else
    update public.indicacoes set status = 'sem_recompensa', aprovada_em = now(), property_id = new.id, valor_centavos = 0, updated_at = now(),
      recusa_motivo = 'O espaço foi aprovado depois que as vagas do programa acabaram.' where id = v_ind.id;
    perform poolday_private.avisar_indicador(v_ind.indicador_id, 'indicacao-sem-vaga:' || v_ind.id, 'Espaço aprovado, mas sem vaga',
      'O espaço de ' || v_nome || ' foi aprovado depois que as vagas do programa acabaram, por isso não há pagamento.');
  end if;
  return new;
end;
$$;

-- Ações da administração: iguais às de antes, só acham o indicador pelo id.
create or replace function public.admin_indicacao_acao(p_actor uuid, p_acao text, p_id uuid, p_texto text, p_pago_em date default null, p_dados jsonb default null)
returns void language plpgsql set search_path = '' as $$
declare v_before jsonb; v_after jsonb; v_texto text := trim(coalesce(p_texto, '')); v_ind public.indicacoes;
begin
  if not exists (select 1 from public.admin_members where user_id = p_actor) then raise exception 'FORBIDDEN'; end if;
  if char_length(v_texto) not between 5 and 500 then raise exception 'Informe a observação (5 a 500 caracteres)'; end if;

  if p_acao = 'configurar_programa' then
    select to_jsonb(c) into v_before from public.programa_indicacao c for update;
    update public.programa_indicacao set
      ativo = coalesce((p_dados->>'ativo')::boolean, ativo),
      valor_centavos = coalesce((p_dados->>'valor_centavos')::integer, valor_centavos),
      vagas = coalesce((p_dados->>'vagas')::integer, vagas),
      encerrado_em = case
        when coalesce((p_dados->>'ativo')::boolean, ativo) = false then coalesce(encerrado_em, now())
        when (select count(*) from public.indicacoes where status in ('a_pagar', 'paga') and valor_centavos > 0) < coalesce((p_dados->>'vagas')::integer, vagas) then null
        else encerrado_em end,
      updated_at = now()
    returning to_jsonb(programa_indicacao) into v_after;
  elsif p_acao in ('marcar_indicacao_paga', 'recusar_indicacao', 'invalidar_fraude', 'registrar_verificacao') then
    select * into v_ind from public.indicacoes where id = p_id for update;
    if not found then raise exception 'Indicação não encontrada'; end if;
    v_before := to_jsonb(v_ind);
    if p_acao = 'marcar_indicacao_paga' then
      if v_ind.status <> 'a_pagar' then raise exception 'Só indicações a pagar podem ser marcadas como pagas'; end if;
      if p_pago_em is null or p_pago_em > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Data de pagamento inválida'; end if;
      update public.indicacoes set status = 'paga', paga_em = (p_pago_em::timestamp + time '12:00') at time zone 'America/Sao_Paulo',
        pagamento_observacao = v_texto, updated_at = now() where id = p_id returning to_jsonb(indicacoes) into v_after;
      perform poolday_private.avisar_indicador(v_ind.indicador_id, 'indicacao-paga:' || p_id, 'Pix pago',
        'O PoolDay pagou ' || poolday_private.reais(v_ind.valor_centavos) || ' no seu Pix pela indicação. Obrigado!');
    elsif p_acao = 'recusar_indicacao' then
      if v_ind.status = 'paga' then raise exception 'Indicação já paga: use Invalidar por fraude'; end if;
      update public.indicacoes set status = 'recusada', recusada_em = now(), recusa_motivo = v_texto, valor_centavos = 0, updated_at = now()
      where id = p_id returning to_jsonb(indicacoes) into v_after;
      perform poolday_private.avisar_indicador(v_ind.indicador_id, 'indicacao-recusada:' || p_id, 'Indicação não aprovada', 'Motivo: ' || v_texto);
    elsif p_acao = 'invalidar_fraude' then
      update public.indicacoes set status = 'recusada', recusada_em = now(), recusa_motivo = 'Fraude: ' || v_texto, valor_centavos = 0, updated_at = now()
      where id = p_id returning to_jsonb(indicacoes) into v_after;
      update public.indicadores set ativo = false, desativado_motivo = 'Fraude: ' || v_texto, updated_at = now() where id = v_ind.indicador_id;
    else
      if jsonb_typeof(p_dados) <> 'object' then raise exception 'Checklist inválida'; end if;
      update public.indicacoes set verificacao = p_dados || jsonb_build_object('observacao', v_texto), verificado_em = now(), verificado_por = p_actor, updated_at = now()
      where id = p_id returning to_jsonb(indicacoes) into v_after;
    end if;
  elsif p_acao in ('desativar_indicador', 'reativar_indicador') then
    select to_jsonb(r) - 'chave_pix' - 'cpf' into v_before from public.indicadores r where id = p_id for update;
    if v_before is null then raise exception 'Indicador não encontrado'; end if;
    update public.indicadores set ativo = p_acao = 'reativar_indicador',
      desativado_motivo = case when p_acao = 'desativar_indicador' then v_texto end, updated_at = now()
    where id = p_id returning to_jsonb(indicadores) - 'chave_pix' - 'cpf' into v_after;
  else
    raise exception 'Ação inválida';
  end if;
  insert into public.admin_audit (actor_id, action, entity_id, reason, before_data, after_data)
  values (p_actor, p_acao, coalesce(p_id, '00000000-0000-0000-0000-000000000000'::uuid), v_texto, v_before, v_after);
end;
$$;

commit;
