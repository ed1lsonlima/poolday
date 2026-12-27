-- Pasta de fotos dos anúncios (dez/2026): cada pessoa envia só na própria pasta, só JPG, PNG ou WebP de até 10 MB,
-- e foto em uso por um espaço não pode ser apagada. As fotos que já existem não são alteradas, movidas nem apagadas.

update storage.buckets set file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id='property-images';

drop policy if exists "Upload de imagens" on storage.objects;
drop policy if exists "Anfitriao envia foto na propria pasta" on storage.objects;
create policy "Anfitriao envia foto na propria pasta" on storage.objects for insert to authenticated
  with check (bucket_id='property-images'
    and (storage.foldername(objects.name))[1]=(select auth.uid())::text
    and objects.name ~* '^[0-9a-f-]{36}/[a-z0-9_-]+[.](jpe?g|png|webp)$');

drop policy if exists "Deletar próprias imagens" on storage.objects;
drop policy if exists "Anfitriao apaga foto sem uso" on storage.objects;
create policy "Anfitriao apaga foto sem uso" on storage.objects for delete to authenticated
  using (bucket_id='property-images' and (storage.foldername(objects.name))[1]=(select auth.uid())::text
    and not exists (select 1 from public.properties p, unnest(p.images) foto where strpos(lower(foto),lower(objects.name))>0));
