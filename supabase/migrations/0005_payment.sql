-- Qualitec · migração 0005: controle de pagamento das OS (visível só para o administrador) e exclusão de OS.
-- Segura e repetível: não apaga nem altera dados; as OS que já existem passam a ficar "não pagas" (paid = false).
-- Rodar no SQL Editor do Supabase (ou `psql`) depois das migrações 0001–0004.
alter table service_orders add column if not exists paid boolean not null default false;
alter table service_orders add column if not exists paid_at timestamptz;
alter table service_orders add column if not exists paid_by bigint references app_users(id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'service_orders_paid_check') then
    alter table service_orders add constraint service_orders_paid_check check (paid or (paid_at is null and paid_by is null));
  end if;
end $$;
create index if not exists service_orders_paid_idx on service_orders(paid);
