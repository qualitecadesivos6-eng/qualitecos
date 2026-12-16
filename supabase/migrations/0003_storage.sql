-- Qualitec · migração 0003 (beta): bucket privado para anexos. Rodar no SQL Editor do Supabase.
-- Sem políticas em storage.objects: anon/authenticated não acessam nada; só o backend (chave de serviço) e links assinados.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values (
  'os-files','os-files', false, 15728640,
  array['image/jpeg','image/png','image/gif','image/webp','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/plain','text/csv','application/zip'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
