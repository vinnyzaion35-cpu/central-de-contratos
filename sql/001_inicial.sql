-- Tudo fica no esquema "caderno", fora do "public", para não aparecer na API automática do Supabase.
create schema if not exists caderno;

create table caderno.config (
  id smallint primary key default 1 check (id = 1),
  contratante_nome text not null check (length(contratante_nome) between 1 and 80),
  contratante_whatsapp text not null check (contratante_whatsapp ~ '^55[0-9]{10,11}$'),
  inicio date not null
);
create table caderno.precos (
  desde date primary key,
  merenda integer not null check (merenda between 0 and 1000000),
  almoco integer not null check (almoco between 0 and 1000000),
  janta integer not null check (janta between 0 and 1000000)
);
-- Só existem aqui os dias que ela confirmou.
create table caderno.dias (
  data date primary key,
  merenda integer not null check (merenda between 0 and 999),
  almoco integer not null check (almoco between 0 and 999),
  janta integer not null check (janta between 0 and 999),
  confirmado_em timestamptz not null default now()
);
create table caderno.aparelhos (
  id bigint generated always as identity primary key,
  chave text not null unique,
  papel text not null check (papel in ('dona', 'admin')),
  criado_em timestamptz not null default now(),
  revogado_em timestamptz
);
create table caderno.historico (
  id bigint generated always as identity primary key,
  data date not null,
  antes jsonb,
  depois jsonb not null,
  aparelho_id bigint references caderno.aparelhos (id),
  em timestamptz not null default now()
);
create index historico_em on caderno.historico (em desc);
create index historico_aparelho on caderno.historico (aparelho_id);
create table caderno.envios (
  id bigint generated always as identity primary key,
  mes text not null check (mes ~ '^20[0-9]{2}-[0-9]{2}$'),
  versao integer not null,
  ficha text not null unique,
  marca text not null,
  conteudo jsonb not null,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz,
  unique (mes, versao)
);
create table caderno.tentativas (
  id bigint generated always as identity primary key,
  origem text not null,
  em timestamptz not null default now()
);
create index tentativas_em on caderno.tentativas (em);
create table caderno.lembretes (
  endereco text primary key,
  p256dh text not null,
  auth text not null,
  aparelho_id bigint not null references caderno.aparelhos (id)
);
create index lembretes_aparelho on caderno.lembretes (aparelho_id);

alter table caderno.config enable row level security;
alter table caderno.precos enable row level security;
alter table caderno.dias enable row level security;
alter table caderno.aparelhos enable row level security;
alter table caderno.historico enable row level security;
alter table caderno.envios enable row level security;
alter table caderno.tentativas enable row level security;
alter table caderno.lembretes enable row level security;
