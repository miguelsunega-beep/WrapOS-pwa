-- ============================================================================
-- ⚠️ DESDE A MIGRATION 028 (16/12/2026) AS POLICIES "*_por_loja" ABAIXO NÃO
-- EXISTEM MAIS. Foram trocadas por policies por comando e por permissão
-- (app_loja_id/app_pode/app_dono). A fonte da verdade atual é a seção
-- "migration 028" no FIM deste arquivo. O resto fica como histórico.
-- ============================================================================
-- ============================================================================
-- supabase/policies.sql — fonte da verdade das políticas de RLS do WrapOS
-- ============================================================================
--
-- Este arquivo é a ÚNICA documentação versionada das políticas de Row Level
-- Security (RLS) do projeto.
--
-- PADRÃO CONFIRMADO EM PRODUÇÃO (não é suposição): a policy "clientes_por_loja",
-- já aplicada em produção, foi inspecionada e usa exatamente esta expressão —
--
--   alter policy "clientes_por_loja"
--   on "public"."clientes"
--   to public
--   using (
--     ("lojaId" IN ( SELECT usuarios."lojaId"
--      FROM usuarios
--      WHERE (usuarios."authUserId" = (auth.uid())::text)))
--   );
--
-- — comando ALL (sem separar SELECT/INSERT/UPDATE/DELETE), role "public"
-- (não "authenticated"), com auth.uid() castado explicitamente para ::text
-- antes de comparar com authUserId (sem o cast a comparação quebra, já que
-- auth.uid() retorna uuid e authUserId é text), e a subquery resolve o
-- lojaId do usuário logado via usuarios."lojaId" (não filtra authUserId
-- direto na tabela de destino). A convenção de nome já usada no projeto é
-- "{tabela}_por_loja": clientes_por_loja, veiculos_por_loja e
-- ordens_por_loja já existem em produção com esse mesmo padrão — abaixo
-- eles estão documentados com a mesma expressão confirmada, e as 8 tabelas
-- novas (Fase 1.1) replicam literalmente o mesmo padrão.
--
-- Exceção 1 (nome/coluna): a tabela "lojas" não tem coluna "lojaId" (é a
-- própria tabela raiz) — sua policy, "lojas_por_usuario", também foi
-- inspecionada e confirmada em produção, e compara "id" (não "lojaId") com
-- o lojaId do usuário logado:
--
--   alter policy "lojas_por_usuario"
--   on "public"."lojas"
--   to public
--   using (
--     (id IN ( SELECT usuarios."lojaId"
--      FROM usuarios
--      WHERE (usuarios."authUserId" = (auth.uid())::text)))
--   );
--
-- Exceção 2 (recursão): a policy "usuarios_por_loja" NÃO segue o padrão de
-- subquery acima. Uma subquery que lê da própria "usuarios" dentro da
-- policy de "usuarios" reavalia a RLS de "usuarios" de novo, causando
-- recursão infinita (Postgres 42P17 — "infinite recursion detected in
-- policy for relation usuarios"). Esse bug esteve neste arquivo (a versão
-- antiga replicava o padrão de subquery aqui também) e foi confirmado
-- rodando a query contra um banco novo (projeto DEV) — todo login quebrava
-- com HTTP 500 ao consultar "usuarios". A policy real de produção, agora
-- confirmada, compara "authUserId" direto com auth.uid(), sem subquery:
--
--   alter policy "usuarios_por_loja"
--   on "public"."usuarios"
--   to public
--   using (
--     ("authUserId" = (auth.uid())::text)
--   );
--
-- Com essa confirmação, as 13 tabelas do projeto têm policy com padrão
-- verificado em produção — nenhuma pendente.
--
-- IMPORTANTE: aplicar este arquivo NÃO é automático. Não existe migration
-- runner rodando isso contra o banco. Sempre que uma policy mudar (aqui ou
-- no painel do Supabase), atualize os dois lados manualmente:
--   1. Rode o SQL relevante no SQL Editor do Supabase.
--   2. Atualize este arquivo para refletir exatamente o que foi aplicado.
--
-- Estado atual (2026-07-01): as 13 tabelas (5 originais + 8 novas da Fase 1.1)
-- têm policy documentada aqui com padrão confirmado em produção — nenhuma
-- pendente. RLS já foi habilitado manualmente via Dashboard nas 8 tabelas
-- novas (agendamentos, instaladores, lancamentos_financeiro, produtos,
-- garantias, metas, configuracoes, servicos); as instruções
-- ALTER TABLE ... ENABLE ROW LEVEL SECURITY seguem aqui em todas as tabelas
-- apenas por completude/idempotência — rodá-las de novo não quebra nada.
--
-- INCIDENTE (2026-07-06, aplicação da migration 007 em produção): ao aplicar
-- a PK composta de agendamentos/instaladores/garantias/metas/configuracoes/
-- servicos no projeto de produção ("wrapos pwa latest version",
-- lasafrkmjfjkjhrleogo), descobrimos (comparando pg_policies entre DEV e
-- produção antes do deploy) que essas 6 tabelas tinham RLS HABILITADO mas
-- ZERO policies criadas em produção — só a parte de schema/PK de migrations
-- anteriores tinha sido aplicada lá, sem replicar este arquivo junto. RLS
-- habilitado sem nenhuma policy NEGA todo acesso por padrão (não é um buraco
-- de segurança), mas teria quebrado silenciosamente a leitura/escrita das 6
-- telas correspondentes no primeiro deploy real. Corrigido rodando as 6
-- policies abaixo diretamente em produção (mesmo texto de sempre,
-- {tabela}_por_loja). LIÇÃO PARA O FUTURO: schema (migrations/*.sql) e RLS
-- (este arquivo) são dois processos manuais separados que podem
-- dessincronizar entre DEV e produção — antes de considerar qualquer deploy
-- de migration em produção como seguro, checar explicitamente se as
-- policies das tabelas afetadas já existem lá (ex: consultando pg_policies),
-- não assumir que aplicar o schema é suficiente.
-- ============================================================================


-- ── lojas ────────────────────────────────────────────────────────────────
-- Padrão confirmado em produção. Único caso que difere das demais tabelas:
-- compara "id" (a própria linha da loja) com o lojaId do usuário, já que
-- "lojas" não tem coluna "lojaId" (é a tabela raiz do multi-tenant).
ALTER TABLE lojas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lojas_por_usuario" ON "public"."lojas";
CREATE POLICY "lojas_por_usuario"
ON "public"."lojas"
FOR ALL
TO public
USING (
  ("id" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── usuarios ─────────────────────────────────────────────────────────────
-- Segunda exceção estrutural (além de lojas_por_usuario): NÃO usa o padrão
-- de subquery das demais tabelas. Uma subquery que lê da própria "usuarios"
-- dentro da policy de "usuarios" reavalia a RLS de "usuarios" de novo, e de
-- novo, causando recursão infinita (erro Postgres 42P17 — "infinite
-- recursion detected in policy for relation usuarios"). Bug confirmado
-- rodando essa query contra um banco novo (projeto DEV): a versão antiga
-- deste arquivo tinha o padrão de subquery aqui e quebrava todo login.
-- A policy real de produção compara "authUserId" direto com auth.uid(),
-- sem subquery nem SELECT em "usuarios".
--
-- WITH CHECK (false) adicionado na migration 023 (2026-09-13, cadastro
-- self-serve): sem WITH CHECK, o Postgres reusava o USING acima também pra
-- validar INSERT/UPDATE — como o USING só checa authUserId (não lojaId nem
-- role), qualquer usuário autenticado conseguia se auto-inserir com o
-- lojaId de QUALQUER loja existente e role OWNER, ou um usuário já vinculado
-- podia trocar seu próprio lojaId/role por UPDATE. Achado durante a
-- investigação do cadastro self-serve, corrigido junto (nenhum código do
-- app faz INSERT/UPDATE em usuarios — só SELECT — então travar os dois não
-- quebra nada existente). A única escrita em "usuarios" a partir de agora é
-- via handle_novo_usuario() (SECURITY DEFINER, roda como postgres, que tem
-- rolbypassrls=true — ignora esta policy por completo).
ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "usuarios_por_loja" ON "public"."usuarios";
CREATE POLICY "usuarios_por_loja"
ON "public"."usuarios"
FOR ALL
TO public
USING (
  ("authUserId" = (auth.uid())::text)
)
WITH CHECK (false);


-- ── clientes ─────────────────────────────────────────────────────────────
-- Padrão confirmado em produção (referência exata usada para replicar as demais).
ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "clientes_por_loja" ON "public"."clientes";
CREATE POLICY "clientes_por_loja"
ON "public"."clientes"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── veiculos ─────────────────────────────────────────────────────────────
-- Convenção confirmada: veiculos_por_loja já existe em produção.
ALTER TABLE veiculos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "veiculos_por_loja" ON "public"."veiculos";
CREATE POLICY "veiculos_por_loja"
ON "public"."veiculos"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── ordens_servico ───────────────────────────────────────────────────────
-- Convenção confirmada: a policy chama "ordens_por_loja" (não
-- "ordens_servico_por_loja"), já existe em produção.
ALTER TABLE ordens_servico ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ordens_por_loja" ON "public"."ordens_servico";
CREATE POLICY "ordens_por_loja"
ON "public"."ordens_servico"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── agendamentos (nova — Fase 1.1) ──────────────────────────────────────
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE agendamentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agendamentos_por_loja" ON "public"."agendamentos";
CREATE POLICY "agendamentos_por_loja"
ON "public"."agendamentos"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── instaladores (nova — Fase 1.1) ──────────────────────────────────────
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE instaladores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "instaladores_por_loja" ON "public"."instaladores";
CREATE POLICY "instaladores_por_loja"
ON "public"."instaladores"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── lancamentos_financeiro (nova — Fase 1.1) ────────────────────────────
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE lancamentos_financeiro ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lancamentos_financeiro_por_loja" ON "public"."lancamentos_financeiro";
CREATE POLICY "lancamentos_financeiro_por_loja"
ON "public"."lancamentos_financeiro"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── produtos (nova — Fase 1.1) ───────────────────────────────────────────
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE produtos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "produtos_por_loja" ON "public"."produtos";
CREATE POLICY "produtos_por_loja"
ON "public"."produtos"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── garantias (nova — Fase 1.1) ──────────────────────────────────────────
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE garantias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "garantias_por_loja" ON "public"."garantias";
CREATE POLICY "garantias_por_loja"
ON "public"."garantias"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── metas (nova — Fase 1.1) ──────────────────────────────────────────────
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE metas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "metas_por_loja" ON "public"."metas";
CREATE POLICY "metas_por_loja"
ON "public"."metas"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── configuracoes (nova — Fase 1.1) ──────────────────────────────────────
-- 1:1 com loja ("lojaId" é único), mesma regra de isolamento se aplica.
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE configuracoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "configuracoes_por_loja" ON "public"."configuracoes";
CREATE POLICY "configuracoes_por_loja"
ON "public"."configuracoes"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── servicos (nova — Fase 1.1) ───────────────────────────────────────────
-- RLS já habilitado via Dashboard; falta aplicar a policy abaixo.
ALTER TABLE servicos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "servicos_por_loja" ON "public"."servicos";
CREATE POLICY "servicos_por_loja"
ON "public"."servicos"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── movimentacoes_estoque (migration 019) ───────────────────────────────
-- Mesmo padrão de sempre, aplicado já na própria migration 019 (não é uma
-- tabela pré-existente com RLS pendente, como aconteceu na migration 007) —
-- replicado aqui só pra manter este arquivo como fonte da verdade completa.
ALTER TABLE movimentacoes_estoque ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "movimentacoes_estoque_por_loja" ON "public"."movimentacoes_estoque";
CREATE POLICY "movimentacoes_estoque_por_loja"
ON "public"."movimentacoes_estoque"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ── orcamentos (migration 026) ──────────────────────────────────────────
-- Mesmo padrão de sempre, aplicado já na própria migration 026 — replicado
-- aqui só pra manter este arquivo como fonte da verdade completa.
ALTER TABLE orcamentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "orcamentos_por_loja" ON "public"."orcamentos";
CREATE POLICY "orcamentos_por_loja"
ON "public"."orcamentos"
FOR ALL
TO public
USING (
  ("lojaId" IN ( SELECT usuarios."lojaId"
   FROM usuarios
   WHERE (usuarios."authUserId" = (auth.uid())::text)))
);


-- ════════════════════════════════════════════════════════════════════════
-- migration 028 (16/12/2026) — ESTADO ATUAL, aplicado e testado em produção
-- Funções auxiliares (SECURITY DEFINER, sem recursão em usuarios):
--   app_loja_id()  → loja do usuário logado (só se ativo)
--   app_pode(p)    → dono OU p em usuarios.permissoes (só se ativo)
--   app_dono()     → role = OWNER e ativo
-- Escritas em usuarios/convites: só pelas funções criar_convite,
-- cancelar_convite, alterar_acesso e pela trigger handle_novo_usuario.
-- Campos de dinheiro/serviço da OS: trava extra na trigger
-- ordens_servico_trava_permissao (app_trava_os).
-- ════════════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS clientes_por_loja ON public.clientes;
CREATE POLICY clientes_ver     ON public.clientes FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY clientes_criar   ON public.clientes FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('clientes')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os')) OR (SELECT app_pode('agenda'))));
CREATE POLICY clientes_editar  ON public.clientes FOR UPDATE TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('clientes')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os')) OR (SELECT app_pode('agenda'))))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('clientes')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os')) OR (SELECT app_pode('agenda'))));
CREATE POLICY clientes_excluir ON public.clientes FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('excluir')));

DROP POLICY IF EXISTS veiculos_por_loja ON public.veiculos;
CREATE POLICY veiculos_ver     ON public.veiculos FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY veiculos_criar   ON public.veiculos FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('clientes')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os')) OR (SELECT app_pode('agenda'))));
CREATE POLICY veiculos_editar  ON public.veiculos FOR UPDATE TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('clientes')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os')) OR (SELECT app_pode('agenda'))))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('clientes')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os')) OR (SELECT app_pode('agenda'))));
CREATE POLICY veiculos_excluir ON public.veiculos FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('excluir')));

-- ordens_servico: todo mundo vê e mexe na etapa/material (a trigger da
-- seção 5 confere o que cada um pode mudar); cria quem dá entrada ou monta OS
DROP POLICY IF EXISTS ordens_por_loja ON public.ordens_servico;
CREATE POLICY ordens_ver     ON public.ordens_servico FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY ordens_criar   ON public.ordens_servico FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('entrada')) OR (SELECT app_pode('os'))));
CREATE POLICY ordens_editar  ON public.ordens_servico FOR UPDATE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id())) WITH CHECK ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY ordens_excluir ON public.ordens_servico FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('excluir')));

-- agendamentos: todo mundo vê (Início/pátio); marca quem tem agenda (ou dá entrada)
DROP POLICY IF EXISTS agendamentos_por_loja ON public.agendamentos;
CREATE POLICY agendamentos_ver     ON public.agendamentos FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY agendamentos_criar   ON public.agendamentos FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('agenda')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os'))));
CREATE POLICY agendamentos_editar  ON public.agendamentos FOR UPDATE TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('agenda')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os'))))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('agenda')) OR (SELECT app_pode('entrada')) OR (SELECT app_pode('os'))));
CREATE POLICY agendamentos_excluir ON public.agendamentos FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('agenda')));

-- orcamentos: só quem faz orçamento
DROP POLICY IF EXISTS orcamentos_por_loja ON public.orcamentos;
CREATE POLICY orcamentos_por_permissao ON public.orcamentos FOR ALL TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('orcamentos')))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('orcamentos')));

-- lancamentos_financeiro: só quem tem Financeiro (receber OS passa pelas
-- funções de pagamento da seção 4, que conferem 'receber')
DROP POLICY IF EXISTS lancamentos_financeiro_por_loja ON public.lancamentos_financeiro;
CREATE POLICY lancamentos_por_permissao ON public.lancamentos_financeiro FOR ALL TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('financeiro')))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('financeiro')));

-- garantias: todo mundo vê; a conclusão grava pela função; à mão, quem monta OS
DROP POLICY IF EXISTS garantias_por_loja ON public.garantias;
CREATE POLICY garantias_ver    ON public.garantias FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY garantias_mexer  ON public.garantias FOR ALL TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('os')))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('os')));

-- produtos: todo mundo vê (material da OS); mexe quem tem Estoque; apaga quem pode excluir
DROP POLICY IF EXISTS produtos_por_loja ON public.produtos;
CREATE POLICY produtos_ver     ON public.produtos FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY produtos_criar   ON public.produtos FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('estoque')));
CREATE POLICY produtos_editar  ON public.produtos FOR UPDATE TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('estoque')))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('estoque')));
CREATE POLICY produtos_excluir ON public.produtos FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('excluir')));

-- movimentacoes_estoque: histórico do estoque; ninguém edita
DROP POLICY IF EXISTS movimentacoes_estoque_por_loja ON public.movimentacoes_estoque;
CREATE POLICY movimentacoes_ver     ON public.movimentacoes_estoque FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('estoque')));
CREATE POLICY movimentacoes_criar   ON public.movimentacoes_estoque FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('estoque')));
CREATE POLICY movimentacoes_excluir ON public.movimentacoes_estoque FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('excluir')));

-- metas: todo mundo lê; mexe quem cuida da Equipe ou das Configurações
DROP POLICY IF EXISTS metas_por_loja ON public.metas;
CREATE POLICY metas_ver   ON public.metas FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY metas_mexer ON public.metas FOR ALL TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('equipe')) OR (SELECT app_pode('configuracoes'))))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('equipe')) OR (SELECT app_pode('configuracoes'))));

-- configuracoes: todo mundo lê (nome, logo, taxas); muda quem tem Configurações
DROP POLICY IF EXISTS configuracoes_por_loja ON public.configuracoes;
CREATE POLICY configuracoes_ver     ON public.configuracoes FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY configuracoes_criar   ON public.configuracoes FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('configuracoes')));
CREATE POLICY configuracoes_editar  ON public.configuracoes FOR UPDATE TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('configuracoes')))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('configuracoes')));
CREATE POLICY configuracoes_excluir ON public.configuracoes FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_dono()));

-- instaladores: todo mundo vê; mexe quem cuida da Equipe
DROP POLICY IF EXISTS instaladores_por_loja ON public.instaladores;
CREATE POLICY instaladores_ver   ON public.instaladores FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY instaladores_mexer ON public.instaladores FOR ALL TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('equipe')))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('equipe')));

-- servicos: todo mundo vê; cadastra quem configura a loja ou monta OS (modelos na Nova OS)
DROP POLICY IF EXISTS servicos_por_loja ON public.servicos;
CREATE POLICY servicos_ver     ON public.servicos FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
CREATE POLICY servicos_criar   ON public.servicos FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('configuracoes')) OR (SELECT app_pode('os'))));
CREATE POLICY servicos_editar  ON public.servicos FOR UPDATE TO authenticated
  USING      ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('configuracoes')) OR (SELECT app_pode('os'))))
  WITH CHECK ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_pode('configuracoes')) OR (SELECT app_pode('os'))));
CREATE POLICY servicos_excluir ON public.servicos FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('configuracoes')));

-- lojas: todo mundo da loja lê; só o dono muda. Os contadores de OS e
-- orçamento sobem pelas funções da seção 4.
DROP POLICY IF EXISTS lojas_por_usuario ON public.lojas;
CREATE POLICY lojas_ver    ON public.lojas FOR SELECT TO authenticated
  USING (id = (SELECT app_loja_id()));
CREATE POLICY lojas_editar ON public.lojas FOR UPDATE TO authenticated
  USING (id = (SELECT app_loja_id()) AND (SELECT app_dono()))
  WITH CHECK (id = (SELECT app_loja_id()) AND (SELECT app_dono()));

-- usuarios: cada um lê o próprio cadastro (mesmo desativado, pra ver o aviso)
-- e os colegas da loja. Ninguém escreve direto: só as funções da seção 4.
DROP POLICY IF EXISTS usuarios_por_loja ON public.usuarios;
CREATE POLICY usuarios_ver ON public.usuarios FOR SELECT TO authenticated
  USING ("authUserId" = (SELECT auth.uid())::text OR "lojaId" = (SELECT app_loja_id()));

-- convites: só o dono vê os da loja dele; escrita só pelas funções
CREATE POLICY convites_ver ON public.convites FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_dono()));

-- ═════════════════════════════════════════════════════════════════
-- 4. Funções de escrita
-- ═════════════════════════════════════════════════════════════════

-- 4a. Receber pagamento e concluir passam a rodar como dono da função
-- (precisam enxergar os lançamentos pra não duplicar receita, mesmo pra quem
-- não tem Financeiro) e conferem 'receber' logo no começo. Material da OS:
-- qualquer pessoa ativa da loja. O corpo de cada função fica igual: só ganha
-- SECURITY DEFINER e a conferência na 1ª linha depois do BEGIN.


-- ── historico (migration 029, 16/12/2026) ───────────────────────────────
-- Só leitura pela API: o dono vê tudo da loja, os outros só o histórico das
-- OS. Ninguém grava, edita ou apaga (sem policy de escrita + REVOKE); quem
-- grava são os gatilhos app_hist_* (SECURITY DEFINER). Limpeza de 12 meses
-- pelo pg_cron (job 'limpar-historico-12-meses').
ALTER TABLE public.historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historico FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.historico FROM authenticated;
GRANT SELECT ON public.historico TO authenticated;
DROP POLICY IF EXISTS historico_ver ON public.historico;
CREATE POLICY historico_ver ON public.historico FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_dono()) OR "alvoTipo" = 'os'));


-- ── checklists (migration 031) ───────────────────────────────────
-- Todo mundo ativo da loja vê e preenche; só o conteúdo é gravável (quem e
-- quando são do banco). Apagar é só com a permissão "Excluir" (migration 032).
ALTER TABLE public.checklists ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checklists FROM anon, authenticated;
GRANT SELECT ON public.checklists TO authenticated;
GRANT INSERT ("lojaId", "osId", dados) ON public.checklists TO authenticated;
GRANT UPDATE (dados) ON public.checklists TO authenticated;
GRANT ALL ON public.checklists TO service_role;   -- só o servidor (a suíte e2e e o painel)

DROP POLICY IF EXISTS checklists_ver ON public.checklists;
CREATE POLICY checklists_ver ON public.checklists FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
DROP POLICY IF EXISTS checklists_criar ON public.checklists;
CREATE POLICY checklists_criar ON public.checklists FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()));
DROP POLICY IF EXISTS checklists_editar ON public.checklists;
CREATE POLICY checklists_editar ON public.checklists FOR UPDATE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id())) WITH CHECK ("lojaId" = (SELECT app_loja_id()));
GRANT DELETE ON public.checklists TO authenticated;
DROP POLICY IF EXISTS checklists_excluir ON public.checklists;
CREATE POLICY checklists_excluir ON public.checklists FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('excluir')));

-- ── fotos do checklist, balde `checklist` (migration 031) ──────────────────────────────────────────────────────────────
-- Balde privado, um arquivo por foto: loja/os/nome.jpg (o app encolhe pra 1280px
-- antes de subir). O checklist guarda só o nome. Vê e manda quem é da loja; foto
-- que já faz parte de um checklist salvo não sai mais pela API, nem dá pra trocar
-- (não há regra de UPDATE). Só some do balde a que foi tirada e descartada.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('checklist', 'checklist', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 1048576, allowed_mime_types = ARRAY['image/jpeg'];

DROP POLICY IF EXISTS checklist_fotos_ver ON storage.objects;
CREATE POLICY checklist_fotos_ver ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'checklist' AND (storage.foldername(name))[1] = (SELECT public.app_loja_id()));
DROP POLICY IF EXISTS checklist_fotos_mandar ON storage.objects;
CREATE POLICY checklist_fotos_mandar ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'checklist' AND (storage.foldername(name))[1] = (SELECT public.app_loja_id())
    AND EXISTS (SELECT 1 FROM public.ordens_servico o
                 WHERE o."lojaId" = (storage.foldername(objects.name))[1] AND o.id = (storage.foldername(objects.name))[2])
  );
DROP POLICY IF EXISTS checklist_fotos_descartar ON storage.objects;
CREATE POLICY checklist_fotos_descartar ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'checklist' AND (storage.foldername(name))[1] = (SELECT public.app_loja_id())
    AND NOT EXISTS (SELECT 1 FROM public.checklists c
                     WHERE c."lojaId" = (storage.foldername(objects.name))[1] AND c."osId" = (storage.foldername(objects.name))[2]
                       AND strpos(c.dados::text, storage.filename(objects.name)) > 0)
  );
