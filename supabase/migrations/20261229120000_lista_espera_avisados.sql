-- Lista de espera: guarda quando cada pessoa foi avisada pelo WhatsApp, uma marca para cada tipo de mensagem.
-- Quem já está na lista começa sem marca. Nada é apagado e ninguém recebe mensagem por causa disto.
alter table public.lista_espera
  add column procura_avisado_em timestamptz,
  add column abertura_avisado_em timestamptz;

-- Só o Adm marca ou desmarca, sempre pelo servidor. O registro da auditoria não repete nome nem telefone.
create function public.admin_marcar_lista_espera(p_actor uuid, p_id bigint, p_modelo text, p_avisado boolean)
returns void
language plpgsql set search_path to '' as $function$
declare
  v_antes public.lista_espera%rowtype;
  v_quando timestamptz;
begin
  if not exists (select 1 from public.admin_members where user_id = p_actor) then raise exception 'FORBIDDEN'; end if;
  if p_modelo is null or p_modelo not in ('procura', 'abertura') or p_avisado is null then raise exception 'DADOS_INVALIDOS'; end if;
  select * into v_antes from public.lista_espera where id = p_id for update;
  if not found then raise exception 'PESSOA_NAO_ENCONTRADA'; end if;
  v_quando := case when p_modelo = 'procura' then v_antes.procura_avisado_em else v_antes.abertura_avisado_em end;
  -- Dois toques seguidos não mudam a data nem repetem o registro.
  if (v_quando is not null) = p_avisado then return; end if;

  update public.lista_espera set
    procura_avisado_em = case when p_modelo = 'procura' then case when p_avisado then now() end else procura_avisado_em end,
    abertura_avisado_em = case when p_modelo = 'abertura' then case when p_avisado then now() end else abertura_avisado_em end
  where id = p_id;
  insert into public.admin_audit(actor_id, action, reason, before_data, after_data)
  values (p_actor, 'marcar_lista_espera',
    case when p_avisado then 'Marcou como avisado' else 'Desfez a marca de avisado' end || ' na lista de espera: '
      || case when p_modelo = 'procura' then 'saber o que procura.' else 'reservas abertas.' end,
    jsonb_build_object('lista_espera_id', p_id, 'modelo', p_modelo, 'avisado_em', v_quando),
    jsonb_build_object('lista_espera_id', p_id, 'modelo', p_modelo, 'avisado_em', case when p_avisado then now() end));
end $function$;
revoke all on function public.admin_marcar_lista_espera(uuid, bigint, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_marcar_lista_espera(uuid, bigint, text, boolean) to service_role;
