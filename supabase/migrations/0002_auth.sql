-- Qualitec · migração 0002 (alfa3): controle de tentativas de login
create table login_attempts(id bigint generated always as identity primary key, username text not null, ip text not null default '', at timestamptz not null default now());
create index on login_attempts(username, at); create index on login_attempts(ip, at);
alter table login_attempts enable row level security;
