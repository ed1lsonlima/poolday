-- Área do dono sem o código do aplicativo autenticador, a pedido do dono (dez/2026).
-- Continua exigindo: estar em admin_members, conta não suspensa, sessão ativa e login feito pelo Google.
-- Login com e-mail e senha não abre a administração. O autenticador cadastrado não é apagado,
-- então dá para voltar a exigir o código depois. Nenhum dado é alterado.

create or replace function poolday_private.admin_session_valid(p_user_id uuid, p_session_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select current_setting('role',true)='service_role' and exists(
    select 1 from public.admin_members m
    join public.profiles p on p.id=m.user_id and not p.suspended
    join auth.sessions s on s.user_id=m.user_id and (s.not_after is null or s.not_after>now())
    join auth.mfa_amr_claims c on c.session_id=s.id and c.authentication_method='oauth'
    where m.user_id=p_user_id and s.id=p_session_id);
$$;

create or replace function poolday_private.painel_autorizado()
returns boolean language sql stable security definer set search_path to '' as $$
  select exists(
    select 1 from public.admin_members m
    join public.profiles p on p.id=m.user_id and not p.suspended
    join auth.sessions s on s.user_id=m.user_id and (s.not_after is null or s.not_after>now())
    join auth.mfa_amr_claims c on c.session_id=s.id and c.authentication_method='oauth'
    where m.user_id=auth.uid() and s.id::text=coalesce(auth.jwt()->>'session_id',''));
$$;
