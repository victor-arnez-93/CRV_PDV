begin;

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
