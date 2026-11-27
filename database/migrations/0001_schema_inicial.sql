-- Hennder CRM - schema completo para PostgreSQL local (sem Supabase).
-- Consolida as migracoes de supabase/migrations ate 202611020001.
-- Diferencas em relacao ao Supabase:
--   * sem o esquema auth, sem RLS e sem os papeis anon/authenticated:
--     o acesso e controlado pela aplicacao, que usa um unico usuario do banco;
--   * crm_usuarios guarda o hash da senha (senha_hash) para o login local.

create extension if not exists pg_trgm;

create or replace function public.crm_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cadastros vindos do Uniplus
-- ---------------------------------------------------------------------------

create table if not exists public.crm_clientes (
  id uuid primary key default gen_random_uuid(),
  uniplus_id bigint unique,
  codigo text,
  nome text not null,
  razao_social text,
  cpf_cnpj text,
  telefone text,
  celular text,
  whatsapp text,
  email text,
  endereco text,
  bairro text,
  cidade_id bigint,
  estado_id bigint,
  cep text,
  data_cadastro timestamptz,
  data_ultima_compra timestamptz,
  inativo boolean not null default false,
  categoria_cliente_id bigint,
  classificacao_cliente_id bigint,
  ciclo_compras integer,
  qualidade_cadastro_score integer not null default 0 check (qualidade_cadastro_score between 0 and 100),
  qualidade_cadastro_status text check (
    qualidade_cadastro_status is null
    or qualidade_cadastro_status in ('ruim', 'regular', 'bom', 'excelente')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_vendedores (
  id uuid primary key default gen_random_uuid(),
  uniplus_id bigint unique,
  nome text not null,
  email text,
  celular text,
  whatsapp text,
  supervisor boolean not null default false,
  inativo boolean not null default false,
  perfil_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_produtos (
  id uuid primary key default gen_random_uuid(),
  uniplus_id bigint unique,
  codigo text,
  nome text not null,
  tipo text,
  departamento text,
  fabricante_id bigint,
  fornecedor text,
  preco numeric(14, 2),
  data_ultima_venda timestamptz,
  data_ultima_compra timestamptz,
  tipo_produto text,
  utiliza_crm boolean not null default false,
  recompra_ativa boolean not null default false,
  dias_recompra_padrao integer check (dias_recompra_padrao is null or dias_recompra_padrao > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_vendas (
  id uuid primary key default gen_random_uuid(),
  uniplus_id bigint unique,
  cliente_id uuid not null references public.crm_clientes(id),
  vendedor_id uuid references public.crm_vendedores(id),
  data_venda timestamptz not null,
  data_inclusao timestamptz,
  data_alteracao timestamptz,
  valor_total numeric(14, 2) not null default 0,
  valor_desconto numeric(14, 2) not null default 0,
  status text,
  aprovado boolean,
  cancelada boolean not null default false,
  data_cancelamento timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_itens_venda (
  id uuid primary key default gen_random_uuid(),
  uniplus_id bigint unique,
  venda_id uuid not null references public.crm_vendas(id) on delete cascade,
  produto_id uuid not null references public.crm_produtos(id),
  codigo_produto text,
  nome_produto text not null,
  quantidade numeric(14, 3) not null check (quantidade > 0),
  valor_estimado numeric(14, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_catalogo_produtos (
  id uuid primary key default gen_random_uuid(),
  uniplus_id bigint not null unique,
  codigo text,
  nome text not null,
  nome_busca text not null,
  estoque numeric(16, 3),
  preco_venda numeric(14, 2),
  inativo boolean not null default false,
  sincronizado_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Regras e inteligencia comercial
-- ---------------------------------------------------------------------------

create table if not exists public.crm_regras_recompra (
  id uuid primary key default gen_random_uuid(),
  tipo_regra text not null check (
    tipo_regra in ('produto', 'departamento', 'palavra_chave', 'manual_cliente_produto')
  ),
  produto_id uuid references public.crm_produtos(id),
  departamento text,
  palavra_chave text,
  dias_recompra integer not null check (dias_recompra > 0),
  prioridade integer not null default 1,
  ativo boolean not null default true,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (tipo_regra = 'produto' and produto_id is not null)
    or (tipo_regra = 'departamento' and departamento is not null)
    or (tipo_regra = 'palavra_chave' and palavra_chave is not null)
    or tipo_regra = 'manual_cliente_produto'
  )
);

create table if not exists public.crm_alertas_recompra (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.crm_clientes(id),
  produto_id uuid not null references public.crm_produtos(id),
  venda_id uuid not null references public.crm_vendas(id),
  item_venda_id uuid not null references public.crm_itens_venda(id),
  vendedor_responsavel_id uuid references public.crm_vendedores(id),
  data_compra timestamptz not null,
  data_prevista_recompra date not null,
  dias_recompra integer not null check (dias_recompra > 0),
  status text not null default 'pendente' check (
    status in ('pendente', 'contatado', 'convertido', 'perdido', 'ignorado')
  ),
  prioridade text not null default 'media' check (prioridade in ('alta', 'media', 'baixa')),
  origem text not null check (
    origem in ('regra_produto', 'regra_departamento', 'historico_cliente', 'manual', 'ia')
  ),
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cliente_id, produto_id, venda_id, item_venda_id)
);

create table if not exists public.crm_historico_contatos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.crm_clientes(id),
  vendedor_id uuid references public.crm_vendedores(id),
  alerta_id uuid references public.crm_alertas_recompra(id),
  tipo_contato text not null check (
    tipo_contato in ('whatsapp', 'telefone', 'visita', 'presencial', 'email')
  ),
  data_contato timestamptz not null default now(),
  mensagem text,
  resultado text check (
    resultado is null
    or resultado in ('sem_resposta', 'interessado', 'comprou', 'nao_interessado', 'atualizar_cadastro', 'remarcar')
  ),
  observacao text,
  proximo_contato date,
  responsavel_nome text,
  created_at timestamptz not null default now()
);

create table if not exists public.crm_oportunidades (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.crm_clientes(id),
  venda_id uuid references public.crm_vendas(id),
  produto_origem_id uuid references public.crm_produtos(id),
  produto_sugerido_nome text not null,
  motivo text,
  confianca integer check (confianca between 0 and 100),
  status text not null default 'aberta' check (
    status in ('aberta', 'em_contato', 'convertida', 'descartada')
  ),
  vendedor_responsavel_id uuid references public.crm_vendedores(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_score_cliente (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null unique references public.crm_clientes(id) on delete cascade,
  vendedor_preferencial_id uuid references public.crm_vendedores(id),
  total_compras integer not null default 0,
  valor_total_compras numeric(14, 2) not null default 0,
  ticket_medio numeric(14, 2) not null default 0,
  dias_sem_compra integer,
  frequencia_media_dias numeric(10, 2),
  score_recompra integer not null default 0 check (score_recompra between 0 and 100),
  score_relacionamento integer not null default 0 check (score_relacionamento between 0 and 100),
  score_cadastro integer not null default 0 check (score_cadastro between 0 and 100),
  potencial_perdido numeric(14, 2) not null default 0,
  risco_perda text check (
    risco_perda is null or risco_perda in ('ativo', 'atencao', 'risco', 'perdido')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Auditoria do Hennder Sync
-- ---------------------------------------------------------------------------

create table if not exists public.crm_vendas_ignoradas (
  id uuid primary key default gen_random_uuid(),
  uniplus_venda_id bigint,
  motivo text not null check (
    motivo in (
      'cliente_nao_identificado',
      'venda_cancelada',
      'venda_nao_faturada',
      'vendedor_nao_cadastrado',
      'item_sem_produto',
      'cliente_inativo',
      'dados_incompletos'
    )
  ),
  dados jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.crm_sincronizacoes (
  id uuid primary key default gen_random_uuid(),
  origem text not null,
  status text not null check (status in ('iniciada', 'concluida', 'erro')),
  inicio timestamptz not null default now(),
  fim timestamptz,
  total_lidos integer not null default 0,
  total_importados integer not null default 0,
  total_ignorados integer not null default 0,
  erro text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Usuarios e operacao
-- ---------------------------------------------------------------------------

create table if not exists public.crm_usuarios (
  id uuid primary key default gen_random_uuid(),
  -- Id do usuario no Supabase Auth; mantido apenas para dados importados.
  auth_user_id uuid unique,
  nome text not null,
  email text not null unique,
  senha_hash text,
  perfil text not null check (perfil in ('administrador', 'supervisor', 'vendedor')),
  vendedor_id uuid references public.crm_vendedores(id),
  ativo boolean not null default true,
  mensagem_whatsapp text,
  ultimo_login_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (perfil <> 'vendedor' or vendedor_id is not null)
);

create table if not exists public.crm_agenda_eventos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo text not null check (tipo in ('Ligacao', 'Visita', 'Retorno', 'Recompra')),
  data_evento date not null,
  hora_evento time not null,
  cliente_id uuid references public.crm_clientes(id),
  vendedor_id uuid references public.crm_vendedores(id),
  concluido boolean not null default false,
  observacao text,
  created_by uuid references public.crm_usuarios(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Notificacoes (sino e Web Push)
-- ---------------------------------------------------------------------------

create table if not exists public.crm_notificacoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (
    tipo in (
      'retorno_hoje',
      'retorno_atrasado',
      'recompra_hoje',
      'recompra_atrasada',
      'agenda_hoje',
      'alerta_manual',
      'venda_recuperada',
      'resumo_diario',
      'sync_erro',
      'teste'
    )
  ),
  titulo text not null,
  descricao text not null,
  tom text not null default 'cyan' check (tom in ('red', 'amber', 'cyan', 'emerald')),
  destino_view text,
  cliente_id uuid references public.crm_clientes(id) on delete cascade,
  vendedor_id uuid references public.crm_vendedores(id) on delete cascade,
  entidade_tipo text,
  entidade_id text,
  dedupe_key text not null unique,
  disponivel_em timestamptz not null default now(),
  expira_em timestamptz,
  enviar_push boolean not null default true,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.crm_notificacao_destinatarios (
  id uuid primary key default gen_random_uuid(),
  notificacao_id uuid not null references public.crm_notificacoes(id) on delete cascade,
  usuario_id uuid not null references public.crm_usuarios(id) on delete cascade,
  vendedor_id uuid references public.crm_vendedores(id) on delete cascade,
  lida_em timestamptz,
  limpa_em timestamptz,
  enviada_push_em timestamptz,
  erro_push text,
  created_at timestamptz not null default now(),
  unique (notificacao_id, usuario_id)
);

create table if not exists public.crm_push_assinaturas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.crm_usuarios(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  ativo boolean not null default true,
  ultimo_uso_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Conversas WhatsApp (coexistencia com o app WhatsApp Business)
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- Indices
-- ---------------------------------------------------------------------------

create index if not exists idx_crm_vendas_data_venda on public.crm_vendas(data_venda);
create index if not exists idx_crm_vendas_cliente_id on public.crm_vendas(cliente_id);
create index if not exists idx_crm_vendas_vendedor_id on public.crm_vendas(vendedor_id);
create index if not exists idx_crm_itens_venda_venda_id on public.crm_itens_venda(venda_id);
create index if not exists idx_crm_itens_venda_produto_id on public.crm_itens_venda(produto_id);
create index if not exists idx_crm_alertas_data_prevista on public.crm_alertas_recompra(data_prevista_recompra);
create index if not exists idx_crm_alertas_status on public.crm_alertas_recompra(status);
create index if not exists idx_crm_alertas_vendedor on public.crm_alertas_recompra(vendedor_responsavel_id);
create index if not exists idx_crm_alertas_venda on public.crm_alertas_recompra(venda_id);
create index if not exists idx_crm_contatos_cliente_data on public.crm_historico_contatos(cliente_id, data_contato desc);
create index if not exists idx_crm_oportunidades_status on public.crm_oportunidades(status);
create index if not exists idx_crm_oportunidades_venda on public.crm_oportunidades(venda_id);
create index if not exists idx_crm_vendas_ignoradas_uniplus on public.crm_vendas_ignoradas(uniplus_venda_id);
create index if not exists idx_crm_sincronizacoes_origem_inicio on public.crm_sincronizacoes(origem, inicio desc);
create index if not exists idx_crm_agenda_data on public.crm_agenda_eventos(data_evento, hora_evento);
create index if not exists idx_crm_agenda_vendedor on public.crm_agenda_eventos(vendedor_id);
create index if not exists idx_crm_catalogo_produtos_nome_busca_trgm
  on public.crm_catalogo_produtos using gin (nome_busca gin_trgm_ops);
create index if not exists idx_crm_catalogo_produtos_nome on public.crm_catalogo_produtos(nome);
create index if not exists idx_crm_catalogo_produtos_codigo on public.crm_catalogo_produtos(codigo);
create index if not exists idx_crm_notificacoes_disponivel on public.crm_notificacoes(disponivel_em desc);
create index if not exists idx_crm_notificacao_dest_usuario
  on public.crm_notificacao_destinatarios(usuario_id, limpa_em, created_at desc);
create index if not exists idx_crm_push_assinaturas_usuario on public.crm_push_assinaturas(usuario_id, ativo);
create index if not exists idx_crm_whatsapp_numeros_vendedor on public.crm_whatsapp_numeros(vendedor_id);
create index if not exists idx_crm_whatsapp_conversas_ultima on public.crm_whatsapp_conversas(ultima_mensagem_em desc);
create index if not exists idx_crm_whatsapp_conversas_vendedor
  on public.crm_whatsapp_conversas(vendedor_id, ultima_mensagem_em desc);
create index if not exists idx_crm_whatsapp_conversas_cliente on public.crm_whatsapp_conversas(cliente_id);
create index if not exists idx_crm_whatsapp_conversas_aguardando
  on public.crm_whatsapp_conversas(aguardando_desde) where aguardando_desde is not null;
create index if not exists idx_crm_whatsapp_mensagens_conversa
  on public.crm_whatsapp_mensagens(conversa_id, enviada_em desc);

-- ---------------------------------------------------------------------------
-- Qualidade cadastral calculada no banco
-- ---------------------------------------------------------------------------

create or replace function public.crm_calcular_qualidade_cadastro()
returns trigger
language plpgsql
as $$
declare
  score integer := 0;
begin
  if nullif(trim(new.nome), '') is not null then score := score + 15; end if;
  if nullif(trim(new.cpf_cnpj), '') is not null then score := score + 15; end if;
  if nullif(trim(new.telefone), '') is not null or nullif(trim(new.celular), '') is not null then score := score + 20; end if;
  if nullif(trim(new.whatsapp), '') is not null then score := score + 20; end if;
  if nullif(trim(new.email), '') is not null then score := score + 10; end if;
  if new.cidade_id is not null then score := score + 10; end if;
  if nullif(trim(new.bairro), '') is not null then score := score + 5; end if;
  if nullif(trim(new.endereco), '') is not null then score := score + 5; end if;

  new.qualidade_cadastro_score := score;
  new.qualidade_cadastro_status := case
    when score >= 90 then 'excelente'
    when score >= 70 then 'bom'
    when score >= 40 then 'regular'
    else 'ruim'
  end;
  return new;
end;
$$;

drop trigger if exists trg_crm_clientes_qualidade on public.crm_clientes;
create trigger trg_crm_clientes_qualidade
before insert or update of nome, cpf_cnpj, telefone, celular, whatsapp, email, cidade_id, bairro, endereco
on public.crm_clientes
for each row execute function public.crm_calcular_qualidade_cadastro();

-- updated_at automatico em todas as tabelas que possuem a coluna.
do $$
declare
  tabela text;
begin
  foreach tabela in array array[
    'crm_clientes', 'crm_vendedores', 'crm_produtos', 'crm_vendas', 'crm_itens_venda',
    'crm_catalogo_produtos', 'crm_regras_recompra', 'crm_alertas_recompra', 'crm_oportunidades',
    'crm_score_cliente', 'crm_usuarios', 'crm_agenda_eventos', 'crm_push_assinaturas',
    'crm_whatsapp_numeros', 'crm_whatsapp_conversas'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', 'trg_' || tabela || '_updated_at', tabela);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.crm_set_updated_at()',
      'trg_' || tabela || '_updated_at',
      tabela
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Funcoes do WhatsApp
-- ---------------------------------------------------------------------------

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
as $$
  update public.crm_whatsapp_mensagens
  set status = p_status,
      status_em = p_status_em,
      erro = coalesce(p_erro, erro)
  where wa_message_id = p_wa_message_id
    and (status_em is null or p_status_em >= status_em);
$$;

-- ---------------------------------------------------------------------------
-- Documentacao
-- ---------------------------------------------------------------------------

comment on table public.crm_vendas_ignoradas is 'Auditoria de registros do Uniplus descartados pelas regras de importacao.';
comment on table public.crm_sincronizacoes is 'Execucoes idempotentes da sincronizacao somente leitura do Uniplus.';
comment on column public.crm_alertas_recompra.origem is 'Camada que definiu a recorrencia: produto, departamento, historico, manual ou IA.';
comment on table public.crm_usuarios is 'Usuarios do CRM com login local.';
comment on column public.crm_usuarios.senha_hash is 'Hash scrypt da senha no formato scrypt$N$r$p$sal$hash (base64url).';
comment on column public.crm_usuarios.mensagem_whatsapp is 'Modelo individual de mensagem do WhatsApp. Aceita {vendedor} e {cliente}.';
comment on table public.crm_agenda_eventos is 'Tarefas e compromissos editaveis do CRM.';
comment on table public.crm_notificacoes is 'Eventos comerciais persistidos para sino e push do Hennder CRM.';
comment on table public.crm_notificacao_destinatarios is 'Estado individual por usuario: leitura, limpeza e envio push.';
comment on table public.crm_push_assinaturas is 'Assinaturas Web Push por aparelho/navegador autorizado.';
comment on table public.crm_whatsapp_numeros is 'Numeros WhatsApp Business da loja conectados por coexistencia e o vendedor responsavel.';
comment on table public.crm_whatsapp_conversas is 'Uma conversa por numero da loja e contato, com resumo para a caixa de entrada.';
comment on table public.crm_whatsapp_mensagens is 'Mensagens recebidas e ecos enviados pelo app, gravadas pelo webhook da Meta.';
comment on column public.crm_whatsapp_conversas.aguardando_desde is 'Primeira mensagem do cliente ainda sem resposta do vendedor.';
