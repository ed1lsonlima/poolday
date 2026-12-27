-- Aviso de anfitrião novo (dez/2026): a senha entre o banco e o site sai do código.
-- O próprio banco cria uma senha aleatória e guarda no Vault, sem ninguém ver nem copiar.
-- O site não guarda a senha: ele pergunta ao banco se a que chegou está certa.
-- A variável WEBHOOK_SECRET da Vercel deixa de ser usada. Nenhum dado é apagado.

do $$ begin
  if not exists(select 1 from vault.decrypted_secrets where name='poolday_lead_webhook_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),
      'poolday_lead_webhook_secret','Senha do aviso de anfitrião novo (criada pelo banco)');
  end if;
end $$;

-- Só o servidor do site pode perguntar.
create or replace function public.conferir_segredo_lead(p_segredo text) returns boolean
language sql stable security definer set search_path to '' as $function$
  select coalesce((select pg_catalog.sha256(pg_catalog.convert_to(p_segredo,'UTF8'))=pg_catalog.sha256(pg_catalog.convert_to(decrypted_secret,'UTF8'))
    from vault.decrypted_secrets where name='poolday_lead_webhook_secret'),false);
$function$;
revoke all on function public.conferir_segredo_lead(text) from public, anon, authenticated;
grant execute on function public.conferir_segredo_lead(text) to service_role;

create or replace function public.notificar_lead_anfitriao() returns trigger
language plpgsql security definer set search_path to '' as $function$
declare v_segredo text;
begin
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name='poolday_lead_webhook_secret';
  if v_segredo is null then raise warning 'Aviso de lead sem segredo no Vault'; return new; end if;
  perform net.http_post(
    url := 'https://www.pooldaybr.com/api/notificar-lead',
    headers := jsonb_build_object('Content-Type','application/json','x-poolday-secret',v_segredo),
    body := jsonb_build_object('record',to_jsonb(new)));
  return new;
exception when others then
  -- Nunca deixa a notificação derrubar o cadastro do lead.
  raise warning 'Falha ao notificar lead: %', sqlerrm;
  return new;
end $function$;
revoke all on function public.notificar_lead_anfitriao() from public, anon, authenticated;
