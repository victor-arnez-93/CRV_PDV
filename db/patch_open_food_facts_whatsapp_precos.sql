begin;

-- Serializa a inclusão de um EAN-13 por empresa, inclusive entre terminais.
-- Cadastros antigos são conferidos quando recebem um código novo.
create or replace function public.crv_impedir_ean13_duplicado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ean text;
begin
  for ean in
    select distinct item.codigo
    from unnest(array[new.codigo::text, new.codigo_barras::text]) item(codigo)
    where item.codigo ~ '^[0-9]{13}$'
    order by item.codigo
  loop
    if tg_op = 'UPDATE' then
      if new.empresa_id is not distinct from old.empresa_id
        and (ean is not distinct from old.codigo::text or ean is not distinct from old.codigo_barras::text)
      then
        continue;
      end if;
    end if;

    perform pg_advisory_xact_lock(hashtextextended(new.empresa_id::text || ':produto-ean13:' || ean, 0));
    if exists (
      select 1 from public.produtos p
      where p.empresa_id = new.empresa_id
        and p.id is distinct from new.id
        and (p.codigo = ean or p.codigo_barras = ean)
    ) then
      raise exception using errcode = '23505', message = 'Código EAN-13 duplicado nesta empresa.';
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.crv_impedir_ean13_duplicado() from public, anon, authenticated;

drop trigger if exists crv_impedir_ean13_duplicado on public.produtos;
create trigger crv_impedir_ean13_duplicado
before insert or update of empresa_id, codigo, codigo_barras on public.produtos
for each row execute function public.crv_impedir_ean13_duplicado();

alter table public.clientes
  add column if not exists whatsapp_marketing_em timestamptz;

-- Um consentimento anterior só acompanha o mesmo número.
create or replace function public.crv_validar_consentimento_whatsapp()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  numero text := regexp_replace(coalesce(new.telefone, ''), '[^0-9]', '', 'g');
  numero_anterior text;
begin
  if new.whatsapp_marketing_em is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    numero_anterior := regexp_replace(coalesce(old.telefone, ''), '[^0-9]', '', 'g');
    if new.whatsapp_marketing_em is not distinct from old.whatsapp_marketing_em then
      if length(numero) in (10, 11) then numero := '55' || numero; end if;
      if length(numero_anterior) in (10, 11) then numero_anterior := '55' || numero_anterior; end if;
      if numero <> numero_anterior then new.whatsapp_marketing_em := null; end if;
      return new;
    end if;
  end if;

  if not (numero ~ '^[1-9][0-9][2-5][0-9]{7}$'
       or numero ~ '^[1-9][0-9]9[0-9]{8}$'
       or numero ~ '^55[1-9][0-9]([2-5][0-9]{7}|9[0-9]{8})$') then
    raise exception 'Informe um telefone brasileiro com DDD para autorizar mensagens.';
  end if;

  new.whatsapp_marketing_em := statement_timestamp();
  return new;
end;
$$;

drop trigger if exists crv_validar_consentimento_whatsapp on public.clientes;
create trigger crv_validar_consentimento_whatsapp
before insert or update of telefone, whatsapp_marketing_em on public.clientes
for each row execute function public.crv_validar_consentimento_whatsapp();

create table if not exists public.clientes_campanhas_whatsapp (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  id uuid not null,
  usuario_id uuid not null,
  tipo text not null check (tipo in ('promocao', 'campeonato', 'evento', 'show')),
  total integer not null check (total between 1 and 50),
  criado_em timestamptz not null default now(),
  concluido_em timestamptz,
  resultados jsonb not null default '[]'::jsonb,
  primary key (empresa_id, id)
);

alter table public.clientes_campanhas_whatsapp enable row level security;
revoke all on public.clientes_campanhas_whatsapp from public, anon, authenticated;
grant select on public.clientes_campanhas_whatsapp to authenticated;
grant select, insert, update on public.clientes_campanhas_whatsapp to service_role;

drop policy if exists crv_ler_campanhas_whatsapp on public.clientes_campanhas_whatsapp;
create policy crv_ler_campanhas_whatsapp on public.clientes_campanhas_whatsapp
for select to authenticated
using (
  usuario_id = (select auth.uid())
  and exists (
    select 1 from public.usuarios u
    where u.id = (select auth.uid()) and u.empresa_id = clientes_campanhas_whatsapp.empresa_id
  )
);

create or replace function public.crv_validar_custo_produto()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.preco is not distinct from old.preco
       and new.preco_custo is not distinct from old.preco_custo then
      return new;
    end if;
  end if;

  if coalesce(new.preco_custo, 0) > coalesce(new.preco, 0) then
    raise exception using errcode = '23514',
      message = 'O preço de custo deve ser menor ou igual ao preço de venda.';
  end if;

  return new;
end;
$$;

drop trigger if exists crv_validar_custo_produto on public.produtos;
create trigger crv_validar_custo_produto
before insert or update of preco, preco_custo on public.produtos
for each row execute function public.crv_validar_custo_produto();

alter table public.clientes
  add column if not exists whatsapp_marketing_revogado_em timestamptz;

-- Roda depois de crv_validar_consentimento_whatsapp, pela ordem dos nomes.
create or replace function public.crv_whatsapp_revogacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.whatsapp_marketing_revogado_em := null;
    return new;
  end if;

  if new.whatsapp_marketing_em is not null
    or regexp_replace(regexp_replace(coalesce(new.telefone, ''), '[^0-9]', '', 'g'), '^55([0-9]{10,11})$', '\1')
       <> regexp_replace(regexp_replace(coalesce(old.telefone, ''), '[^0-9]', '', 'g'), '^55([0-9]{10,11})$', '\1') then
    new.whatsapp_marketing_revogado_em := null;
  elsif old.whatsapp_marketing_em is not null then
    new.whatsapp_marketing_revogado_em := statement_timestamp();
  else
    new.whatsapp_marketing_revogado_em := old.whatsapp_marketing_revogado_em;
  end if;

  return new;
end;
$$;

drop trigger if exists crv_whatsapp_revogacao on public.clientes;
create trigger crv_whatsapp_revogacao
before insert or update of telefone, whatsapp_marketing_em, whatsapp_marketing_revogado_em on public.clientes
for each row execute function public.crv_whatsapp_revogacao();

create or replace function public.crv_confirmar_whatsapp_campanha(p_contatos jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_empresa_id uuid;
  v_total integer;
  v_confirmados integer;
begin
  if p_contatos is null or jsonb_typeof(p_contatos) <> 'array' then
    raise exception 'Informe os contatos com autorização confirmada.';
  end if;
  v_total := jsonb_array_length(p_contatos);
  if v_total not between 1 and 500 then
    raise exception 'Confirme entre 1 e 500 autorizações por vez.';
  end if;

  select u.empresa_id into v_empresa_id
  from public.usuarios u
  where u.id = (select auth.uid());
  if v_empresa_id is null then
    raise exception 'Empresa da sessão não encontrada.';
  end if;

  update public.clientes c
     set whatsapp_marketing_em = coalesce(c.whatsapp_marketing_em, statement_timestamp())
    from jsonb_to_recordset(p_contatos) as contato(id uuid, telefone text)
   where c.id = contato.id
     and c.empresa_id = v_empresa_id
     and c.telefone = contato.telefone
     and c.whatsapp_marketing_revogado_em is null;

  get diagnostics v_confirmados = row_count;
  if v_confirmados <> v_total then
    raise exception 'Um contato mudou ou foi descadastrado. Revise os destinatários.';
  end if;
  return v_confirmados;
end;
$$;

revoke all on function public.crv_confirmar_whatsapp_campanha(jsonb) from public, anon, authenticated;
grant execute on function public.crv_confirmar_whatsapp_campanha(jsonb) to authenticated;

alter table public.clientes_campanhas_whatsapp
  drop constraint if exists clientes_campanhas_whatsapp_tipo_check;
alter table public.clientes_campanhas_whatsapp
  add constraint clientes_campanhas_whatsapp_tipo_check
  check (tipo in ('promocao', 'campeonato', 'evento', 'show', 'outro'));

notify pgrst, 'reload schema';
commit;
