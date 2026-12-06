-- ============================================================================
-- OBSOLETO desde 06/12/2026 — NAO RODAR.
-- A decisao mudou: cada vendedor mantem a propria carteira abaixo de 90 dias sem
-- compra, e so os clientes com 90+ dias vao para o Daniel (regra de carteira no
-- app, sem mexer nas vendas). Este script passaria TODAS as vendas para o Daniel
-- e desativaria os outros logins. Mantido apenas como historico.
-- ============================================================================
-- Vendedor unico: todas as vendas e a carteira passam para Daniel Bahia,
-- e o login dos demais vendedores e desativado.
-- Rodar no SQL Editor do Supabase do CRM, uma parte por vez.

-- ===========================================================================
-- PARTE 1 - PREVIA (so leitura). Confira antes de rodar a parte 2.
-- ===========================================================================

-- Deve retornar exatamente 1 linha. Anote o uniplus_id: ele vai no .env.local
-- do Hennder Sync como UNIPLUS_SYNC_SINGLE_SELLER_ID.
select id, uniplus_id, nome, inativo
from public.crm_vendedores
where nome ilike '%daniel%bahia%';

-- Quantos registros mudam de vendedor.
with daniel as (
  select id from public.crm_vendedores where nome ilike '%daniel%bahia%'
)
select 'vendas' as tabela, count(*) as registros
  from public.crm_vendas where vendedor_id is distinct from (select id from daniel)
union all
select 'alertas de recompra', count(*)
  from public.crm_alertas_recompra where vendedor_responsavel_id is distinct from (select id from daniel)
union all
select 'oportunidades', count(*)
  from public.crm_oportunidades where vendedor_responsavel_id is distinct from (select id from daniel)
union all
select 'agenda', count(*)
  from public.crm_agenda_eventos where vendedor_id is distinct from (select id from daniel)
union all
select 'historico de contatos', count(*)
  from public.crm_historico_contatos where vendedor_id is distinct from (select id from daniel)
union all
select 'score (vendedor preferencial)', count(*)
  from public.crm_score_cliente where vendedor_preferencial_id is distinct from (select id from daniel);

-- Usuarios: quem fica ativo e quem perde o login.
select u.nome, u.email, u.perfil, v.nome as vendedor_vinculado, u.ativo as ativo_hoje,
  case
    when u.perfil <> 'vendedor' then 'continua (administrador/supervisor)'
    when v.nome ilike '%daniel%bahia%' then 'continua (vendedor unico)'
    when u.ativo then 'SERA DESATIVADO'
    else 'ja estava inativo'
  end as resultado
from public.crm_usuarios u
left join public.crm_vendedores v on v.id = u.vendedor_id
order by resultado, u.nome;

-- ===========================================================================
-- PARTE 2 - APLICAR. Tudo ou nada: se algo falhar, nada e alterado.
-- ===========================================================================

do $$
declare
  v_daniel uuid;
  v_encontrados integer;
begin
  select count(*) into v_encontrados
  from public.crm_vendedores
  where nome ilike '%daniel%bahia%';

  if v_encontrados <> 1 then
    raise exception 'Esperado 1 vendedor "Daniel Bahia", encontrados %. Nada foi alterado.', v_encontrados;
  end if;

  select id into v_daniel
  from public.crm_vendedores
  where nome ilike '%daniel%bahia%';

  update public.crm_vendedores set inativo = false where id = v_daniel and inativo;

  update public.crm_vendas
  set vendedor_id = v_daniel
  where vendedor_id is distinct from v_daniel;

  update public.crm_alertas_recompra
  set vendedor_responsavel_id = v_daniel
  where vendedor_responsavel_id is distinct from v_daniel;

  update public.crm_oportunidades
  set vendedor_responsavel_id = v_daniel
  where vendedor_responsavel_id is distinct from v_daniel;

  update public.crm_agenda_eventos
  set vendedor_id = v_daniel
  where vendedor_id is distinct from v_daniel;

  -- Guarda quem fez o contato antes de passar o registro para a carteira do Daniel.
  update public.crm_historico_contatos h
  set responsavel_nome = coalesce(nullif(trim(h.responsavel_nome), ''), v.nome),
      vendedor_id = v_daniel
  from public.crm_vendedores v
  where v.id = h.vendedor_id
    and h.vendedor_id <> v_daniel;

  update public.crm_historico_contatos
  set vendedor_id = v_daniel
  where vendedor_id is null;

  update public.crm_score_cliente
  set vendedor_preferencial_id = v_daniel
  where vendedor_preferencial_id is distinct from v_daniel;

  update public.crm_usuarios
  set ativo = false
  where perfil = 'vendedor'
    and vendedor_id is distinct from v_daniel
    and ativo;
end $$;

-- Conferencia: todas as contagens devem ser 0 e so o Daniel deve ter login de vendedor ativo.
select
  (select count(*) from public.crm_vendas v
     join public.crm_vendedores s on s.id = v.vendedor_id
     where s.nome not ilike '%daniel%bahia%') as vendas_de_outros,
  (select count(*) from public.crm_vendas where vendedor_id is null) as vendas_sem_vendedor,
  (select string_agg(u.nome, ', ') from public.crm_usuarios u
     where u.perfil = 'vendedor' and u.ativo) as vendedores_com_login_ativo;
