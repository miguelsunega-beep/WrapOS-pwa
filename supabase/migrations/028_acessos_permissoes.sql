-- 028 — Acessos e permissões por pessoa (dez/2026)
--
-- Cada loja tem 1 dono (usuarios.role = 'OWNER', pode tudo, sempre) e
-- funcionários convidados por link, cada um com a lista de permissões que o
-- dono ligou (usuarios.permissoes). A tela esconde; ESTE arquivo é a trava:
-- as políticas de RLS passam a conferir a permissão de quem está logado, e
-- quem teve o acesso tirado (usuarios.ativo = false) não vê mais nada.
--
-- Escrita à mão (o Prisma não baixa o schema-engine neste ambiente).
-- Aplicada em produção antes do push do código (regra do CLAUDE.md).
-- Compatível com o app que já está no ar: hoje todo mundo é dono, e o dono
-- passa em todas as políticas.
--
-- Permissões (iguais a src/lib/permissoes.ts):
--   entrada, os, orcamentos, agenda, clientes, estoque,
--   valores, receber, financeiro, excluir, equipe, configuracoes
-- Dependências: orcamentos → os → valores; financeiro → receber → valores.

-- ═════════════════════════════════════════════════════════════════
-- 1. Colunas novas em usuarios + tabela de convites
-- ═════════════════════════════════════════════════════════════════
ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS ativo          boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS permissoes     text[]  NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "instaladorId" text;

CREATE TABLE IF NOT EXISTS public.convites (
  id              text        NOT NULL DEFAULT gen_random_uuid()::text,
  "lojaId"        text        NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
  token           text        NOT NULL UNIQUE,
  nome            text        NOT NULL,
  permissoes      text[]      NOT NULL DEFAULT '{}',
  "instaladorId"  text,
  "criadoPor"     text,
  "createdAt"     timestamptz NOT NULL DEFAULT now(),
  "expiraEm"      timestamptz NOT NULL DEFAULT now() + interval '7 days',
  "usadoEm"       timestamptz,
  "usadoPor"      text,
  "canceladoEm"   timestamptz,
  PRIMARY KEY ("lojaId", id)
);
ALTER TABLE public.convites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.convites FROM anon;

-- ═════════════════════════════════════════════════════════════════
-- 2. Quem está logado (SECURITY DEFINER: leem usuarios sem passar pela
--    RLS de usuarios — evita a recursão 42P17 nas políticas)
-- ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.app_loja_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u."lojaId" FROM usuarios u
  WHERE u."authUserId" = auth.uid()::text AND u.ativo
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.app_usuario_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id FROM usuarios u
  WHERE u."authUserId" = auth.uid()::text AND u.ativo
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.app_dono() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce((
    SELECT u.role = 'OWNER' FROM usuarios u
    WHERE u."authUserId" = auth.uid()::text AND u.ativo
    LIMIT 1
  ), false)
$$;

CREATE OR REPLACE FUNCTION public.app_pode(p_permissao text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce((
    SELECT u.role = 'OWNER' OR p_permissao = ANY (u.permissoes) FROM usuarios u
    WHERE u."authUserId" = auth.uid()::text AND u.ativo
    LIMIT 1
  ), false)
$$;

-- Usada no começo das funções de escrita: loja certa + pelo menos uma das permissões
CREATE OR REPLACE FUNCTION public.app_exigir(p_loja_id text, p_alguma text[]) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_loja_id IS NULL OR p_loja_id IS DISTINCT FROM app_loja_id() THEN
    RAISE EXCEPTION 'Você não tem acesso a essa loja.';
  END IF;
  IF coalesce(cardinality(p_alguma), 0) > 0
     AND NOT EXISTS (SELECT 1 FROM unnest(p_alguma) x WHERE app_pode(x)) THEN
    RAISE EXCEPTION 'Você não tem permissão pra isso. Fale com o dono da loja.';
  END IF;
END;
$$;

-- Limpa a lista e aplica as dependências (mesma regra de normalizar() no app)
CREATE OR REPLACE FUNCTION public.app_normalizar_permissoes(p text[]) RETURNS text[]
LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE
  todas CONSTANT text[] := ARRAY['entrada','os','orcamentos','agenda','clientes','estoque',
                                 'valores','receber','financeiro','excluir','equipe','configuracoes'];
  s     text[] := ARRAY(SELECT DISTINCT x FROM unnest(coalesce(p, '{}')) x WHERE x = ANY (todas));
  antes int    := -1;
BEGIN
  WHILE antes <> cardinality(s) LOOP
    antes := cardinality(s);
    IF 'orcamentos' = ANY (s) AND NOT 'os'      = ANY (s) THEN s := s || 'os'::text;      END IF;
    IF 'os'         = ANY (s) AND NOT 'valores' = ANY (s) THEN s := s || 'valores'::text; END IF;
    IF 'financeiro' = ANY (s) AND NOT 'receber' = ANY (s) THEN s := s || 'receber'::text; END IF;
    IF 'receber'    = ANY (s) AND NOT 'valores' = ANY (s) THEN s := s || 'valores'::text; END IF;
  END LOOP;
  RETURN ARRAY(SELECT t.x FROM unnest(todas) WITH ORDINALITY t(x, i) WHERE t.x = ANY (s) ORDER BY t.i);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.app_loja_id(), public.app_usuario_id(), public.app_dono(),
  public.app_pode(text), public.app_exigir(text, text[]), public.app_normalizar_permissoes(text[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_loja_id(), public.app_usuario_id(), public.app_dono(),
  public.app_pode(text), public.app_exigir(text, text[]), public.app_normalizar_permissoes(text[])
  TO authenticated;

-- ═════════════════════════════════════════════════════════════════
-- 3. Políticas por permissão (troca as FOR ALL "{tabela}_por_loja")
--    L = "lojaId" = (SELECT app_loja_id())   → só a própria loja, só ativo
--    P(x) = (SELECT app_pode('x'))           → dono sempre passa
-- ═════════════════════════════════════════════════════════════════

-- clientes / veiculos: todo mundo vê (nome no pátio); cadastra quem atende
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
DO $$
DECLARE
  v_def text;
  f     record;
BEGIN
  FOR f IN
    SELECT * FROM (VALUES
      ('public.concluir_os_atomica'::regproc,            'ARRAY[''receber'']::text[]'),
      ('public.registrar_pagamento_os_atomica'::regproc, 'ARRAY[''receber'']::text[]'),
      ('public.salvar_materiais_os_atomica'::regproc,    'NULL::text[]')
    ) AS t(fn, exige)
  LOOP
    v_def := pg_get_functiondef(f.fn);
    IF v_def LIKE '%app_exigir%' THEN CONTINUE; END IF;  -- já aplicado
    v_def := replace(v_def, E' LANGUAGE plpgsql\n', E' LANGUAGE plpgsql\n SECURITY DEFINER\n');
    v_def := regexp_replace(v_def, E'BEGIN\n', E'BEGIN\n  PERFORM public.app_exigir(p_loja_id, ' || f.exige || E');\n');
    EXECUTE v_def;
  END LOOP;
END;
$$;

-- 4b. Contadores de número (OS e orçamento)
CREATE OR REPLACE FUNCTION public.proximo_numero_os(loja_id_param text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v integer;
BEGIN
  PERFORM app_exigir(loja_id_param, ARRAY['entrada', 'os']);
  UPDATE lojas SET "proximoNumero" = "proximoNumero" + 1
  WHERE id = loja_id_param
  RETURNING "proximoNumero" - 1 INTO v;
  RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.proximo_numero_orcamento(loja_id_param text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v integer;
BEGIN
  PERFORM app_exigir(loja_id_param, ARRAY['orcamentos']);
  UPDATE lojas SET "proximoNumeroOrcamento" = "proximoNumeroOrcamento" + 1
  WHERE id = loja_id_param
  RETURNING "proximoNumeroOrcamento" - 1 INTO v;
  RETURN v;
END;
$$;

-- 4c. Convites e acessos (só o dono)
CREATE OR REPLACE FUNCTION public.criar_convite(p_nome text, p_permissoes text[], p_instalador_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_loja  text := app_loja_id();
  v_id    text := gen_random_uuid()::text;
  v_token text := replace(gen_random_uuid()::text, '-', '');
  v_expira timestamptz := now() + interval '7 days';
BEGIN
  IF NOT app_dono() THEN
    RAISE EXCEPTION 'Só o dono da loja pode convidar.';
  END IF;
  IF nullif(trim(p_nome), '') IS NULL THEN
    RAISE EXCEPTION 'Coloque o nome da pessoa.';
  END IF;
  IF (SELECT count(*) FROM convites c WHERE c."lojaId" = v_loja AND c."usadoEm" IS NULL
        AND c."canceladoEm" IS NULL AND c."expiraEm" > now()) >= 30 THEN
    RAISE EXCEPTION 'Já tem muitos convites abertos. Cancele os que não vai usar.';
  END IF;
  IF p_instalador_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM instaladores i WHERE i."lojaId" = v_loja AND i.id = p_instalador_id) THEN
    p_instalador_id := NULL;
  END IF;

  INSERT INTO convites (id, "lojaId", token, nome, permissoes, "instaladorId", "criadoPor", "expiraEm")
  VALUES (v_id, v_loja, v_token, trim(p_nome), app_normalizar_permissoes(p_permissoes),
          p_instalador_id, app_usuario_id(), v_expira);

  RETURN jsonb_build_object('id', v_id, 'token', v_token, 'expiraEm', v_expira);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancelar_convite(p_convite_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT app_dono() THEN
    RAISE EXCEPTION 'Só o dono da loja pode cancelar convite.';
  END IF;
  UPDATE convites SET "canceladoEm" = now()
  WHERE "lojaId" = app_loja_id() AND id = p_convite_id AND "usadoEm" IS NULL;
END;
$$;

-- Pública (o funcionário ainda não tem conta): só o necessário pra tela do convite
CREATE OR REPLACE FUNCTION public.ver_convite(p_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  c record;
BEGIN
  SELECT cv.*, l.nome AS loja_nome INTO c
  FROM convites cv JOIN lojas l ON l.id = cv."lojaId"
  WHERE cv.token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('situacao', 'inexistente');
  END IF;

  RETURN jsonb_build_object(
    'loja_nome',  coalesce((SELECT cf."nomeLoja" FROM configuracoes cf WHERE cf."lojaId" = c."lojaId" LIMIT 1), c.loja_nome),
    'nome',       c.nome,
    'permissoes', to_jsonb(c.permissoes),
    'situacao',   CASE
                    WHEN c."usadoEm"     IS NOT NULL THEN 'usado'
                    WHEN c."canceladoEm" IS NOT NULL THEN 'cancelado'
                    WHEN c."expiraEm" < now()        THEN 'vencido'
                    ELSE 'valido'
                  END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.alterar_acesso(p_usuario_id text, p_permissoes text[], p_ativo boolean, p_instalador_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_loja text := app_loja_id();
  v_alvo record;
BEGIN
  IF NOT app_dono() THEN
    RAISE EXCEPTION 'Só o dono da loja pode mudar os acessos.';
  END IF;
  SELECT * INTO v_alvo FROM usuarios WHERE id = p_usuario_id AND "lojaId" = v_loja;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pessoa não encontrada na sua loja.';
  END IF;
  IF v_alvo.role = 'OWNER' THEN
    RAISE EXCEPTION 'O acesso do dono não pode ser mudado.';
  END IF;
  IF p_instalador_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM instaladores i WHERE i."lojaId" = v_loja AND i.id = p_instalador_id) THEN
    p_instalador_id := NULL;
  END IF;

  UPDATE usuarios
  SET permissoes     = app_normalizar_permissoes(p_permissoes),
      ativo          = coalesce(p_ativo, ativo),
      "instaladorId" = p_instalador_id
  WHERE id = p_usuario_id AND "lojaId" = v_loja;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.criar_convite(text, text[], text), public.cancelar_convite(text),
  public.alterar_acesso(text, text[], boolean, text), public.ver_convite(text),
  public.proximo_numero_os(text), public.proximo_numero_orcamento(text),
  public.salvar_materiais_os_atomica(text, text, jsonb, jsonb, text),
  public.cancelar_os_atomica(text, text, text),
  public.ajustar_estoque_atomica(text, text, text, text, numeric, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.criar_convite(text, text[], text), public.cancelar_convite(text),
  public.alterar_acesso(text, text[], boolean, text), public.ver_convite(text),
  public.proximo_numero_os(text), public.proximo_numero_orcamento(text),
  public.salvar_materiais_os_atomica(text, text, jsonb, jsonb, text),
  public.cancelar_os_atomica(text, text, text),
  public.ajustar_estoque_atomica(text, text, text, text, numeric, text, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.ver_convite(text) TO anon;

-- 4d. Cadastro: além da loja nova (/cadastro), agora aceita convite
-- (/convite/:token). Convite inválido aborta o cadastro inteiro.
CREATE OR REPLACE FUNCTION public.handle_novo_usuario() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_nome_loja    text;
  v_nome_usuario text;
  v_loja_id      text;
  v_token        text;
  v_convite      record;
  v_usuario_id   text;
BEGIN
  v_nome_usuario := nullif(trim(new.raw_user_meta_data ->> 'nome_usuario'), '');

  -- Funcionário entrando por convite
  v_token := nullif(trim(new.raw_user_meta_data ->> 'convite'), '');
  IF v_token IS NOT NULL THEN
    SELECT * INTO v_convite FROM public.convites WHERE token = v_token FOR UPDATE;
    IF NOT FOUND OR v_convite."usadoEm" IS NOT NULL OR v_convite."canceladoEm" IS NOT NULL
       OR v_convite."expiraEm" < now() THEN
      RAISE EXCEPTION 'Convite inválido ou vencido';
    END IF;

    v_usuario_id := gen_random_uuid()::text;
    INSERT INTO public.usuarios (id, "authUserId", nome, email, role, "lojaId", permissoes, "instaladorId", ativo)
    VALUES (
      v_usuario_id,
      new.id::text,
      coalesce(v_nome_usuario, v_convite.nome, split_part(new.email, '@', 1)),
      new.email,
      'MANAGER',
      v_convite."lojaId",
      public.app_normalizar_permissoes(v_convite.permissoes),
      v_convite."instaladorId",
      true
    );
    UPDATE public.convites SET "usadoEm" = now(), "usadoPor" = v_usuario_id
    WHERE "lojaId" = v_convite."lojaId" AND id = v_convite.id;
    RETURN new;
  END IF;

  -- Loja nova (/cadastro) — igual à migration 024
  v_nome_loja := nullif(trim(new.raw_user_meta_data ->> 'nome_loja'), '');
  IF v_nome_loja IS NULL THEN
    RETURN new;
  END IF;

  v_loja_id := gen_random_uuid()::text;

  INSERT INTO public.lojas (id, nome, plano)
  VALUES (v_loja_id, v_nome_loja, 'free');

  INSERT INTO public.usuarios (id, "authUserId", nome, email, role, "lojaId")
  VALUES (
    gen_random_uuid()::text,
    new.id::text,
    coalesce(v_nome_usuario, split_part(new.email, '@', 1)),
    new.email,
    'OWNER',
    v_loja_id
  );

  INSERT INTO public.configuracoes (
    id, "lojaId", "nomeLoja", cidade, telefone, email,
    "corPrimaria", "numeroBoxes", "comissaoPadrao"
  )
  VALUES (
    gen_random_uuid()::text,
    v_loja_id,
    v_nome_loja,
    '',
    '',
    '',
    '#E94560',
    6,
    12
  );

  RETURN new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_novo_usuario() FROM PUBLIC, anon, authenticated;

-- ═════════════════════════════════════════════════════════════════
-- 5. Trava da OS: o que cada um pode mudar numa OS que já existe
--    • qualquer pessoa: etapa (status que não fecha a OS), material, box
--    • + Receber: concluir, pagamento, entrega
--    • + Montar OS: o resto (serviço, valor, prazo, cancelar, reabrir)
--    Dono e manutenção sem login (service role) passam direto.
-- ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.app_trava_os() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_livres  text[] := ARRAY['status', 'materiaisUsados', 'box'];
  v_receber boolean;
  v_os      boolean;
BEGIN
  IF auth.uid() IS NULL OR app_dono() THEN
    RETURN new;
  END IF;
  v_receber := app_pode('receber');
  v_os      := app_pode('os');
  IF v_receber THEN
    v_livres := v_livres || ARRAY['statusPagamento', 'dataFinalizacao', 'entregue', 'dataSaida', 'formaPagamento'];
  END IF;

  IF NOT v_os AND (to_jsonb(new) - v_livres) IS DISTINCT FROM (to_jsonb(old) - v_livres) THEN
    RAISE EXCEPTION 'Você não tem permissão pra mudar isso na OS. Fale com o dono da loja.';
  END IF;

  IF new.status IS DISTINCT FROM old.status THEN
    IF new.status = 'concluido' AND NOT v_receber THEN
      RAISE EXCEPTION 'Concluir a OS fica com quem recebe o pagamento.';
    END IF;
    IF (new.status = 'cancelado' OR old.status IN ('concluido', 'cancelado')) AND NOT v_os THEN
      RAISE EXCEPTION 'Você não tem permissão pra cancelar ou reabrir a OS.';
    END IF;
  END IF;

  IF NOT v_receber AND (new."statusPagamento" IS DISTINCT FROM old."statusPagamento"
                        OR new.entregue IS DISTINCT FROM old.entregue) THEN
    RAISE EXCEPTION 'Receber e entregar o carro fica com quem recebe o pagamento.';
  END IF;

  RETURN new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.app_trava_os() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS ordens_servico_trava_permissao ON public.ordens_servico;
CREATE TRIGGER ordens_servico_trava_permissao
  BEFORE UPDATE ON public.ordens_servico
  FOR EACH ROW EXECUTE FUNCTION public.app_trava_os();
