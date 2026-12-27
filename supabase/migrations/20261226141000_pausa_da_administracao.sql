-- Pausa feita pela administração (dez/2026): o anfitrião não consegue mais reativar o espaço sozinho.
-- A pausa do próprio anfitrião continua livre. Quem libera é o Adm, ao aprovar de novo.
-- As fotos do anúncio passam a vir só da pasta do próprio anfitrião, para ninguém trocar a imagem por fora depois da análise.
-- Nenhum dado é apagado.

alter table public.properties add column if not exists pausado_pela_adm boolean not null default false;

create or replace function public.admin_action(p_actor uuid, p_action text, p_id uuid, p_reason text)
returns void language plpgsql set search_path to '' as $function$
declare v_before jsonb; v_after jsonb;
begin
 if not exists(select 1 from public.admin_members where user_id=p_actor) then raise exception 'FORBIDDEN'; end if;
 if length(trim(p_reason))<5 or length(p_reason)>1000 then raise exception 'Informe o motivo (5 a 1000 caracteres)'; end if;
 if p_action in ('approve_property','reject_property','pause_property') then
  select to_jsonb(p) into v_before from public.properties p where id=p_id for update;
  if v_before is null then raise exception 'Espaço não encontrado'; end if;
  if p_action='approve_property' and exists(select 1 from public.profiles where id=(v_before->>'host_id')::uuid and suspended) then raise exception 'Anfitrião suspenso'; end if;
  update public.properties set moderation_status=case when p_action='approve_property' then 'approved' when p_action='reject_property' then 'rejected' else moderation_status end,
   pausado_pela_adm=case when p_action='pause_property' then true when p_action='approve_property' then false else pausado_pela_adm end,
   is_active=p_action='approve_property', moderation_note=p_reason where id=p_id returning to_jsonb(properties) into v_after;
 elsif p_action in ('suspend_user','restore_user','verify_user','unverify_user') then
  if exists(select 1 from public.admin_members where user_id=p_id) then raise exception 'A conta proprietária é protegida'; end if;
  select to_jsonb(p) into v_before from public.profiles p where id=p_id for update;
  if v_before is null then raise exception 'Usuário não encontrado'; end if;
  update public.profiles set suspended=case when p_action='suspend_user' then true when p_action='restore_user' then false else suspended end,
   verified=case when p_action='verify_user' then true when p_action='unverify_user' then false else verified end where id=p_id returning to_jsonb(profiles) into v_after;
  if p_action='suspend_user' then update public.properties set is_active=false where host_id=p_id; end if;
 elsif p_action='resolve_event' then
  select to_jsonb(e) into v_before from public.admin_events e where id=p_id for update;
  if v_before is null then raise exception 'Alerta não encontrado'; end if;
  update public.admin_events set resolved_at=now(),resolved_by=p_actor where id=p_id returning to_jsonb(admin_events) into v_after;
 else raise exception 'Ação inválida'; end if;
 insert into public.admin_audit(actor_id,action,entity_id,reason,before_data,after_data) values(p_actor,p_action,p_id,p_reason,v_before,v_after);
end $function$;
revoke all on function public.admin_action(uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.admin_action(uuid,text,uuid,text) to service_role;

create or replace function public.guard_property()
returns trigger language plpgsql security definer set search_path to '' as $function$
declare trusted boolean := coalesce(current_setting('role',true)='service_role' or
 (current_setting('role',true) in ('none','') and session_user in ('postgres','supabase_admin')),false);
begin
 if not trusted then
  if new.host_id is distinct from auth.uid() or not exists(select 1 from public.profiles where id=new.host_id and not suspended and role='host') then raise exception 'Conta não autorizada a publicar'; end if;
  if TG_OP='INSERT' then new.moderation_status:='pending'; new.moderation_note:=null; new.is_active:=false; new.pausado_pela_adm:=false;
  else
   if new.host_id is distinct from old.host_id or new.id is distinct from old.id or new.created_at is distinct from old.created_at or new.moderation_status is distinct from old.moderation_status or new.moderation_note is distinct from old.moderation_note or new.pausado_pela_adm is distinct from old.pausado_pela_adm then raise exception 'Campos protegidos'; end if;
   if old.pausado_pela_adm and new.is_active then raise exception 'ESPACO_PAUSADO_PELA_ADM'; end if;
   if (to_jsonb(new)-array['is_active','moderation_status','moderation_note']) is distinct from (to_jsonb(old)-array['is_active','moderation_status','moderation_note']) then
    new.moderation_status:='pending'; new.is_active:=false;
    if old.price_per_day>0 and abs(new.price_per_day-old.price_per_day)/old.price_per_day>=0.5 then
     insert into public.admin_events(kind,severity,title,detail,entity_id) values('price_change','review','Alteração de preço acima de 50%',old.price_per_day||' → '||new.price_per_day,new.id);
    end if;
   end if;
  end if;
  if (TG_OP='INSERT' or new.images is distinct from old.images) and exists(select 1 from unnest(new.images) foto
    where foto is null or foto !~* ('^https://cifrlixgdguhyigaanpb[.]supabase[.]co/storage/v1/object/public/property-images/'||new.host_id::text||'/[a-z0-9_-]+[.](jpe?g|png|webp)$')) then
   raise exception 'FOTO_INVALIDA';
  end if;
  if new.moderation_status<>'approved' then new.is_active:=false; end if;
 end if;
 if TG_OP='INSERT' or (TG_OP='UPDATE' and new.moderation_status='pending' and old.moderation_status<>'pending') then
  insert into public.admin_events(kind,title,entity_id) values('property','Espaço aguardando aprovação: '||new.name,new.id);
 end if;
 if (TG_OP='INSERT' or new.description is distinct from old.description) and new.description ~* '(https?://|wa[.]me|@[a-z0-9_]|[0-9][ ()+.-]*[0-9][ ()+.-]*[0-9][ ()+.-]*[0-9][ ()+.-]*[0-9][ ()+.-]*[0-9][ ()+.-]*[0-9][ ()+.-]*[0-9])' then
  insert into public.admin_events(kind,severity,title,entity_id) values('contact','review','Possível contato externo no anúncio',new.id);
 end if;
 return new;
end $function$;
revoke all on function public.guard_property() from public, anon, authenticated;
