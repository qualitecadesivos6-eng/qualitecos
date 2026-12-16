-- Qualitec · esquema PostgreSQL (Supabase) · migração 0001
-- Acesso SOMENTE pelo backend (chave de serviço). RLS ligado e sem políticas = anon/authenticated não leem nada.

create table app_users(
  id bigint generated always as identity primary key,
  auth_id uuid unique,                       -- vínculo com Supabase Auth (preenchido na criação da conta)
  username text not null unique check (username = lower(username)),
  name text not null,
  role text not null default 'user' check (role in ('admin','user')),
  active boolean not null default true,
  can_share boolean not null default true,
  can_view_value boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now()
);

create table service_orders(
  id bigint generated always as identity primary key,   -- numeração única e sequencial da OS
  description text not null check (length(trim(description)) > 0),
  quantity int not null default 1 check (quantity > 0),
  value numeric(12,2) not null default 0 check (value >= 0),
  deadline date not null,
  location text not null default '',
  adhesive text not null check (adhesive in ('laminado','verniz','nenhum')),
  cut text not null check (cut in ('com','sem')),
  notes text not null default '',
  created_by bigint not null references app_users(id),
  created_at timestamptz not null default now(),
  status text not null default 'pendente' check (status in ('pendente','andamento','concluido')),
  assignee_id bigint references app_users(id),
  sched_date date,
  sched_time time,
  done_by bigint references app_users(id),
  done_at timestamptz,
  check ((sched_date is null) = (sched_time is null)),
  check (status = 'concluido' or (done_at is null and done_by is null))  -- conclusão só existe se concluída
);
create index on service_orders(deadline);
create index on service_orders(status);
create index on service_orders(assignee_id, sched_date);

create table shares(
  os_id bigint not null references service_orders(id) on delete cascade,
  user_id bigint not null references app_users(id),
  shared_by bigint not null references app_users(id),
  message text not null default '',
  created_at timestamptz not null default now(),
  primary key(os_id, user_id)
);
create index on shares(user_id);

create table notes(
  id bigint generated always as identity primary key,
  os_id bigint not null references service_orders(id) on delete cascade,
  user_id bigint not null references app_users(id),
  text text not null check (length(trim(text)) > 0),
  created_at timestamptz not null default now()
);
create index on notes(os_id);

create table history(
  id bigint generated always as identity primary key,
  os_id bigint not null references service_orders(id) on delete cascade,
  user_id bigint not null references app_users(id),
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index on history(os_id);
create index on history(user_id, id desc);

create table files(
  id bigint generated always as identity primary key,
  os_id bigint not null references service_orders(id) on delete cascade,
  user_id bigint not null references app_users(id),
  category text not null check (category in ('local','referencia','execucao','concluido','outros')),
  name text not null,
  storage_path text not null unique,         -- caminho no bucket privado do Supabase Storage
  size bigint not null check (size > 0),
  uploaded boolean not null default true,    -- false = importado do v0.3, arquivo ainda não enviado ao Storage
  created_at timestamptz not null default now()
);
create index on files(os_id);

create table settings(k text primary key, v text not null);
insert into settings(k,v) values ('red','1'),('orange','3'),('yellow','7'),('lead','60');

create table reminders(
  os_id bigint not null references service_orders(id) on delete cascade,
  kind text not null, key text not null,
  primary key(os_id, kind, key)
);

create table notifications(
  id bigint generated always as identity primary key,
  user_id bigint not null references app_users(id),
  os_id bigint references service_orders(id) on delete cascade,
  text text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on notifications(user_id, read, id desc);

-- Auditoria de ações administrativas (contas, permissões, configurações, logins relevantes)
create table audit_log(
  id bigint generated always as identity primary key,
  actor_id bigint references app_users(id),
  action text not null, detail text not null default '',
  created_at timestamptz not null default now()
);

alter table app_users enable row level security;
alter table service_orders enable row level security;
alter table shares enable row level security;
alter table notes enable row level security;
alter table history enable row level security;
alter table files enable row level security;
alter table settings enable row level security;
alter table reminders enable row level security;
alter table notifications enable row level security;
alter table audit_log enable row level security;
