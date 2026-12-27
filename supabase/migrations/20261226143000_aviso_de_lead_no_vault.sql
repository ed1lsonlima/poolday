-- Aviso de anfitrião novo (dez/2026): a senha entre o banco e o site sai do código e passa a ser lida do Vault do Supabase.
-- ANTES de rodar: criar no Vault o segredo de nome poolday_lead_webhook_secret, com o mesmo valor de WEBHOOK_SECRET na Vercel.
-- O valor nunca deve ser escrito em arquivo, commit ou conversa.

do $$ begin
  if not exists(select 1 from vault.decrypted_secrets where name='poolday_lead_webhook_secret' and length(decrypted_secret)>=24) then
    raise exception 'Crie antes, no Vault, o segredo poolday_lead_webhook_secret (24 caracteres ou mais).';
  end if;
end $$;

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
