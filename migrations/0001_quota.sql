-- One shared row across all function instances. No API key material is stored.
create table provider_quota (
  provider text primary key,
  calls timestamptz[] not null default '{}',
  paused_until timestamptz
);
insert into provider_quota(provider) values ('groq');
