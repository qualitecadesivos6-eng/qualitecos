-- Qualitec · migração 0004: prioridade das OS (urgente / media / baixa) e índice por data de criação.
-- Segura e repetível: não apaga nem altera dados; as OS que já existem passam a ter 'media' (valor padrão da coluna).
-- Rodar no SQL Editor do Supabase (ou `psql`) depois das migrações 0001–0003.
alter table service_orders add column if not exists priority text not null default 'media';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'service_orders_priority_check') then
    alter table service_orders add constraint service_orders_priority_check check (priority in ('urgente','media','baixa'));
  end if;
end $$;
create index if not exists service_orders_priority_idx on service_orders(priority);
create index if not exists service_orders_created_at_idx on service_orders(created_at);  -- indicadores do mês
