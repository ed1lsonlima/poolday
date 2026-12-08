-- Recuperar o link de indicação só com o WhatsApp (para quem abre a página em outro navegador).
-- Devolve só o código do link, que já é público por natureza. Não cria nem altera nada.
create or replace function public.recuperar_link_indicacao(p_whatsapp text)
returns text
language sql stable security definer set search_path = '' as $$
  select i.codigo from public.indicadores i
  where i.ativo
    and i.whatsapp = right(regexp_replace(coalesce(p_whatsapp, ''), '[^0-9]', '', 'g'), 11)
    and char_length(right(regexp_replace(coalesce(p_whatsapp, ''), '[^0-9]', '', 'g'), 11)) >= 10
  order by i.user_id is null, i.created_at
  limit 1;
$$;
revoke all on function public.recuperar_link_indicacao(text) from public;
grant execute on function public.recuperar_link_indicacao(text) to anon, authenticated;
