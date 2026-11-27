create extension if not exists pgcrypto;

-- Numeros WhatsApp Business da loja conectados via coexistencia (app + Cloud API).
create table if not exists public.crm_whatsapp_numeros (
  id uuid primary key default gen_random_uuid(),
  phone_number_id text not null unique,
  numero text not null,
  nome_exibicao text,
  vendedor_id uuid references public.crm_vendedores(id) on delete set null,
  ativo boolean not null default true,
  ultimo_evento_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_whatsapp_conversas (
  id uuid primary key default gen_random_uuid(),
  numero_id uuid not null references public.crm_whatsapp_numeros(id) on delete cascade,
  contato_wa_id text not null,
  contato_nome text,
  cliente_id uuid references public.crm_clientes(id) on delete set null,
  vendedor_id uuid references public.crm_vendedores(id) on delete set null,
  ultima_mensagem_em timestamptz,
  ultima_direcao text check (ultima_direcao is null or ultima_direcao in ('entrada', 'saida')),
  ultima_previa text,
  ultima_entrada_em timestamptz,
  ultima_saida_em timestamptz,
  aguardando_desde timestamptz,
  total_mensagens integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (numero_id, contato_wa_id)
);

create table if not exists public.crm_whatsapp_mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.crm_whatsapp_conversas(id) on delete cascade,
  wa_message_id text not null unique,
  direcao text not null check (direcao in ('entrada', 'saida')),
  origem text not null check (origem in ('cliente', 'app', 'api')),
  tipo text not null,
  texto text,
  midia jsonb,
  status text,
  status_em timestamptz,
  erro text,
  enviada_em timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_crm_whatsapp_numeros_vendedor
  on public.crm_whatsapp_numeros(vendedor_id);
create index if not exists idx_crm_whatsapp_conversas_ultima
  on public.crm_whatsapp_conversas(ultima_mensagem_em desc);
create index if not exists idx_crm_whatsapp_conversas_vendedor
  on public.crm_whatsapp_conversas(vendedor_id, ultima_mensagem_em desc);
create index if not exists idx_crm_whatsapp_conversas_cliente
  on public.crm_whatsapp_conversas(cliente_id);
create index if not exists idx_crm_whatsapp_conversas_aguardando
  on public.crm_whatsapp_conversas(aguardando_desde)
  where aguardando_desde is not null;
create index if not exists idx_crm_whatsapp_mensagens_conversa
  on public.crm_whatsapp_mensagens(conversa_id, enviada_em desc);

drop trigger if exists trg_crm_whatsapp_numeros_updated_at on public.crm_whatsapp_numeros;
create trigger trg_crm_whatsapp_numeros_updated_at before update on public.crm_whatsapp_numeros
for each row execute function public.crm_set_updated_at();

drop trigger if exists trg_crm_whatsapp_conversas_updated_at on public.crm_whatsapp_conversas;
create trigger trg_crm_whatsapp_conversas_updated_at before update on public.crm_whatsapp_conversas
for each row execute function public.crm_set_updated_at();

-- Chave de comparacao: DDD + 8 ultimos digitos. Ignora o 55 e o nono digito,
-- que o WhatsApp as vezes omite no wa_id.
create or replace function public.crm_telefone_chave(p_telefone text)
returns text
language sql
immutable
as $$
  with digitos as (
    select regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g') as d
  ),
  nacional as (
    select case
      when length(d) in (12, 13) and left(d, 2) = '55' then substr(d, 3)
      when length(d) = 12 and left(d, 1) = '0' then substr(d, 2)
      else d
    end as d
    from digitos
  )
  select case
    when length(d) in (10, 11) then left(d, 2) || right(d, 8)
    else null
  end
  from nacional;
$$;

create or replace function public.crm_whatsapp_registrar_mensagem(p_evento jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_numero public.crm_whatsapp_numeros%rowtype;
  v_conversa public.crm_whatsapp_conversas%rowtype;
  v_mensagem_id uuid;
  v_chave text := public.crm_telefone_chave(p_evento->>'contactWaId');
  v_cliente_id uuid;
  v_enviada_em timestamptz := (p_evento->>'sentAt')::timestamptz;
  v_direcao text := p_evento->>'direction';
  v_previa text := left(coalesce(nullif(p_evento->>'text', ''), p_evento->>'preview', ''), 280);
begin
  insert into public.crm_whatsapp_numeros (phone_number_id, numero, ultimo_evento_em)
  values (p_evento->>'phoneNumberId', coalesce(p_evento->>'displayPhoneNumber', ''), now())
  on conflict (phone_number_id) do update
    set ultimo_evento_em = now(),
        numero = case when excluded.numero <> '' then excluded.numero else crm_whatsapp_numeros.numero end
  returning * into v_numero;

  select * into v_conversa
  from public.crm_whatsapp_conversas
  where numero_id = v_numero.id and contato_wa_id = p_evento->>'contactWaId';

  if not found then
    if v_chave is not null then
      select c.id into v_cliente_id
      from public.crm_clientes c
      where v_chave in (
        public.crm_telefone_chave(c.whatsapp),
        public.crm_telefone_chave(c.celular),
        public.crm_telefone_chave(c.telefone)
      )
      order by c.inativo asc, c.data_ultima_compra desc nulls last
      limit 1;
    end if;

    insert into public.crm_whatsapp_conversas (numero_id, contato_wa_id, contato_nome, cliente_id, vendedor_id)
    values (v_numero.id, p_evento->>'contactWaId', nullif(p_evento->>'contactName', ''), v_cliente_id, v_numero.vendedor_id)
    on conflict (numero_id, contato_wa_id) do update set updated_at = now()
    returning * into v_conversa;
  end if;

  insert into public.crm_whatsapp_mensagens (
    conversa_id, wa_message_id, direcao, origem, tipo, texto, midia, status, enviada_em
  )
  values (
    v_conversa.id,
    p_evento->>'waMessageId',
    v_direcao,
    p_evento->>'origin',
    coalesce(p_evento->>'type', 'unknown'),
    nullif(p_evento->>'text', ''),
    p_evento->'media',
    case when v_direcao = 'saida' then 'sent' else null end,
    v_enviada_em
  )
  on conflict (wa_message_id) do nothing
  returning id into v_mensagem_id;

  -- Reentrega do webhook: a Meta reenvia eventos ate receber 200.
  if v_mensagem_id is null then
    return jsonb_build_object('conversaId', v_conversa.id, 'duplicada', true);
  end if;

  update public.crm_whatsapp_conversas
  set
    total_mensagens = total_mensagens + 1,
    contato_nome = coalesce(nullif(p_evento->>'contactName', ''), contato_nome),
    vendedor_id = coalesce(vendedor_id, v_numero.vendedor_id),
    ultima_mensagem_em = greatest(coalesce(ultima_mensagem_em, v_enviada_em), v_enviada_em),
    ultima_direcao = case
      when ultima_mensagem_em is null or v_enviada_em >= ultima_mensagem_em then v_direcao
      else ultima_direcao
    end,
    ultima_previa = case
      when ultima_mensagem_em is null or v_enviada_em >= ultima_mensagem_em then v_previa
      else ultima_previa
    end,
    ultima_entrada_em = case
      when v_direcao = 'entrada' then greatest(coalesce(ultima_entrada_em, v_enviada_em), v_enviada_em)
      else ultima_entrada_em
    end,
    ultima_saida_em = case
      when v_direcao = 'saida' then greatest(coalesce(ultima_saida_em, v_enviada_em), v_enviada_em)
      else ultima_saida_em
    end,
    aguardando_desde = case
      when v_direcao = 'entrada'
        and aguardando_desde is null
        and (ultima_saida_em is null or v_enviada_em > ultima_saida_em)
        then v_enviada_em
      when v_direcao = 'saida'
        and aguardando_desde is not null
        and v_enviada_em >= aguardando_desde
        then null
      else aguardando_desde
    end
  where id = v_conversa.id;

  return jsonb_build_object('conversaId', v_conversa.id, 'mensagemId', v_mensagem_id, 'duplicada', false);
end;
$$;

create or replace function public.crm_whatsapp_atualizar_status(
  p_wa_message_id text,
  p_status text,
  p_status_em timestamptz,
  p_erro text default null
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.crm_whatsapp_mensagens
  set status = p_status,
      status_em = p_status_em,
      erro = coalesce(p_erro, erro)
  where wa_message_id = p_wa_message_id
    and (status_em is null or p_status_em >= status_em);
$$;

revoke all on function public.crm_whatsapp_registrar_mensagem(jsonb) from public, anon, authenticated;
revoke all on function public.crm_whatsapp_atualizar_status(text, text, timestamptz, text) from public, anon, authenticated;

alter table public.crm_whatsapp_numeros enable row level security;
alter table public.crm_whatsapp_conversas enable row level security;
alter table public.crm_whatsapp_mensagens enable row level security;

drop policy if exists crm_whatsapp_numeros_leitura on public.crm_whatsapp_numeros;
create policy crm_whatsapp_numeros_leitura on public.crm_whatsapp_numeros
for select to authenticated
using (
  public.crm_usuario_perfil() in ('administrador', 'supervisor')
  or vendedor_id = public.crm_usuario_vendedor_id()
);

drop policy if exists crm_whatsapp_conversas_leitura on public.crm_whatsapp_conversas;
create policy crm_whatsapp_conversas_leitura on public.crm_whatsapp_conversas
for select to authenticated
using (
  public.crm_usuario_perfil() in ('administrador', 'supervisor')
  or vendedor_id = public.crm_usuario_vendedor_id()
);

drop policy if exists crm_whatsapp_mensagens_leitura on public.crm_whatsapp_mensagens;
create policy crm_whatsapp_mensagens_leitura on public.crm_whatsapp_mensagens
for select to authenticated
using (
  exists (
    select 1
    from public.crm_whatsapp_conversas c
    where c.id = conversa_id
      and (
        public.crm_usuario_perfil() in ('administrador', 'supervisor')
        or c.vendedor_id = public.crm_usuario_vendedor_id()
      )
  )
);

comment on table public.crm_whatsapp_numeros is 'Numeros WhatsApp Business da loja conectados por coexistencia e o vendedor responsavel.';
comment on table public.crm_whatsapp_conversas is 'Uma conversa por numero da loja e contato, com resumo para a caixa de entrada.';
comment on table public.crm_whatsapp_mensagens is 'Mensagens recebidas e ecos enviados pelo app, gravadas pelo webhook da Meta.';
comment on column public.crm_whatsapp_conversas.aguardando_desde is 'Primeira mensagem do cliente ainda sem resposta do vendedor.';
