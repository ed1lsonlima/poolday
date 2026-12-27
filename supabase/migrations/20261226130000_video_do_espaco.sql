-- Vídeo opcional no anúncio (dez/2026).
-- 1) pasta pública só para vídeos já reduzidos pelo site (MP4 de até 30 MB);
-- 2) o anúncio só aceita vídeo dessa pasta e do próprio anfitrião (nunca link de fora);
-- 3) o vídeo só chega à página pública quando o anúncio é aprovado, como as fotos.
-- Nenhum dado existente é alterado ou apagado.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-videos', 'property-videos', true, 31457280, array['video/mp4'])
on conflict (id) do nothing;

drop policy if exists "Anfitriao envia video do proprio espaco" on storage.objects;
create policy "Anfitriao envia video do proprio espaco" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-videos'
    and (storage.foldername(objects.name))[1] = (select auth.uid())::text
    and objects.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]mp4$'
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'host' and not p.suspended));

drop policy if exists "Anfitriao ve os proprios videos" on storage.objects;
create policy "Anfitriao ve os proprios videos" on storage.objects for select to authenticated
  using (bucket_id = 'property-videos' and (storage.foldername(objects.name))[1] = (select auth.uid())::text);

-- Vídeo em uso por um anúncio não pode ser apagado nem trocado por fora: só editando o anúncio, que volta para análise.
drop policy if exists "Anfitriao apaga video sem uso" on storage.objects;
create policy "Anfitriao apaga video sem uso" on storage.objects for delete to authenticated
  using (bucket_id = 'property-videos' and (storage.foldername(objects.name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.properties p where p.video_url like '%/property-videos/' || objects.name));

alter table public.properties drop constraint if exists video_do_proprio_anfitriao;
alter table public.properties add constraint video_do_proprio_anfitriao check (
  video_url is null
  or video_url ~ ('^https://cifrlixgdguhyigaanpb[.]supabase[.]co/storage/v1/object/public/property-videos/' || host_id::text || '/[0-9a-f-]{36}[.]mp4$'));

alter table public.property_listings add column if not exists video_url text;

create or replace function poolday_private.sync_property_video() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  update public.property_listings set video_url = new.video_url where id = new.id and video_url is distinct from new.video_url;
  return new;
end $$;
revoke all on function poolday_private.sync_property_video() from public;

-- Roda depois de sync_property_listing (ordem alfabética), em qualquer mudança, inclusive na aprovação.
drop trigger if exists zz_sync_property_video on public.properties;
create trigger zz_sync_property_video after insert or update on public.properties
  for each row execute function poolday_private.sync_property_video();
