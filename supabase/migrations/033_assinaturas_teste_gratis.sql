-- 033 — Teste grátis por loja, códigos e planos (dez/2026)
--
-- • Loja nova (/cadastro) ganha 15 dias de teste, ou os dias do código que
--   digitou. O dono do WrapOS cria os códigos e muda o prazo de cada loja.
-- • Acabou o teste e não tem plano: a loja continua LENDO tudo, mas o banco
--   recusa gravação (a tela mostra os planos).
-- • Loja sem linha em "assinaturas" (ou com "testeAte" vazio) = sem prazo nenhum. É o caso de TODAS as
--   lojas que já existiam antes desta migration: nada muda pra elas.
--
-- Nenhuma função ou policy antiga é alterada: tudo aqui é tabela, função e
-- gatilho novo. Escrita à mão (o Prisma não baixa o engine neste ambiente).

-- ═════════════════════════════════════════════════════════════════
-- 1. Tabelas
-- ═════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.assinaturas (
  "lojaId"    text        PRIMARY KEY REFERENCES public.lojas(id) ON DELETE CASCADE,
  -- Último dia de teste (o dia inteiro conta, horário de Brasília).
  -- NULL = loja que já existia: se um dia tirar o plano dela, volta a ficar sem prazo
  "testeAte"  date,
  plano       text        CHECK (plano IN ('solo', 'equipe', 'loja')),
  codigo      text,
  "criadoEm"  timestamptz NOT NULL DEFAULT now(),
  "mudouEm"   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.codigos_teste (
  codigo        text        PRIMARY KEY CHECK (codigo ~ '^[A-Z0-9]{3,24}$'),
  dias          int         NOT NULL CHECK (dias BETWEEN 1 AND 365),
  para          text        NOT NULL,
  "criadoEm"    timestamptz NOT NULL DEFAULT now(),
  "valeAte"     timestamptz NOT NULL DEFAULT now() + interval '30 days',
  "usadoEm"     timestamptz,
  "usadoPor"    text        REFERENCES public.lojas(id) ON DELETE SET NULL,
  "canceladoEm" timestamptz
);

-- Quem administra o WrapOS (não é o dono de uma loja). Só se mexe pelo SQL Editor.
CREATE TABLE IF NOT EXISTS public.administradores (
  "authUserId" text PRIMARY KEY
);

-- Sem policy = ninguém lê nem grava direto pela API; só as funções abaixo
ALTER TABLE public.assinaturas     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.codigos_teste   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.administradores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assinaturas, public.codigos_teste, public.administradores FROM anon, authenticated;

-- ═════════════════════════════════════════════════════════════════
-- 2. Regras
-- ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.app_hoje_br() RETURNS date
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date
$$;

-- Quantas pessoas o plano aceita (NULL = sem limite)
CREATE OR REPLACE FUNCTION public.app_limite_pessoas(p_plano text) RETURNS int
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE p_plano WHEN 'solo' THEN 1 WHEN 'equipe' THEN 5 END
$$;

CREATE OR REPLACE FUNCTION public.app_teste_encerrado(p_loja text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM assinaturas a
    WHERE a."lojaId" = p_loja AND a.plano IS NULL AND a."testeAte" < app_hoje_br()
  )
$$;

CREATE OR REPLACE FUNCTION public.app_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM administradores d WHERE d."authUserId" = auth.uid()::text)
$$;

-- O que o app pergunta ao abrir
CREATE OR REPLACE FUNCTION public.minha_assinatura() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a record;
BEGIN
  SELECT * INTO a FROM assinaturas WHERE "lojaId" = app_loja_id();
  IF NOT FOUND OR (a.plano IS NULL AND a."testeAte" IS NULL) THEN
    RETURN jsonb_build_object('situacao', 'livre', 'dias', NULL, 'testeAte', NULL, 'plano', NULL, 'admin', app_admin());
  END IF;
  RETURN jsonb_build_object(
    'situacao', CASE WHEN a.plano IS NOT NULL THEN 'ativa'
                     WHEN a."testeAte" < app_hoje_br() THEN 'encerrada'
                     ELSE 'teste' END,
    'dias',     CASE WHEN a.plano IS NULL THEN a."testeAte" - app_hoje_br() END,
    'testeAte', CASE WHEN a.plano IS NULL THEN a."testeAte" END,
    'plano',    a.plano,
    'admin',    app_admin()
  );
END;
$$;

-- ═════════════════════════════════════════════════════════════════
-- 3. Loja nova entra com prazo de teste
--    Gatilho em "usuarios" (e não em handle_novo_usuario) pra não mexer na
--    função de cadastro. Só vale pra quem veio do /cadastro (nome_loja).
-- ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.app_iniciar_teste() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_meta   jsonb;
  v_codigo text;
  v_dias   int := 15;
BEGIN
  SELECT u.raw_user_meta_data INTO v_meta FROM auth.users u WHERE u.id::text = new."authUserId";
  IF nullif(trim(v_meta ->> 'nome_loja'), '') IS NULL OR nullif(trim(v_meta ->> 'convite'), '') IS NOT NULL THEN
    RETURN new;
  END IF;

  v_codigo := nullif(upper(regexp_replace(coalesce(v_meta ->> 'codigo_teste', ''), '[^A-Za-z0-9]', '', 'g')), '');
  IF v_codigo IS NOT NULL THEN
    UPDATE codigos_teste c SET "usadoEm" = now(), "usadoPor" = new."lojaId"
    WHERE c.codigo = v_codigo AND c."usadoEm" IS NULL AND c."canceladoEm" IS NULL AND c."valeAte" > now()
    RETURNING c.dias INTO v_dias;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Código de teste inválido ou vencido';
    END IF;
  END IF;

  INSERT INTO assinaturas ("lojaId", "testeAte", codigo)
  VALUES (new."lojaId", app_hoje_br() + v_dias, v_codigo)
  ON CONFLICT ("lojaId") DO NOTHING;
  RETURN new;
END;
$$;
DROP TRIGGER IF EXISTS usuarios_inicia_teste ON public.usuarios;
CREATE TRIGGER usuarios_inicia_teste
  AFTER INSERT ON public.usuarios
  FOR EACH ROW WHEN (new.role = 'OWNER')
  EXECUTE FUNCTION public.app_iniciar_teste();

-- Pública: a tela de cadastro confere o código antes de criar a conta
CREATE OR REPLACE FUNCTION public.ver_codigo_teste(p_codigo text) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.dias FROM codigos_teste c
  WHERE c.codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'))
    AND c."usadoEm" IS NULL AND c."canceladoEm" IS NULL AND c."valeAte" > now()
$$;

-- ═════════════════════════════════════════════════════════════════
-- 4. Teste encerrado = só consulta
--    Um gatilho por comando (barato) em cada tabela que a loja grava. Vale
--    também pras funções SECURITY DEFINER, porque olha quem está logado.
--    Sem login (service role, cadastro, pg_cron) passa direto.
-- ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.app_trava_teste() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND app_teste_encerrado(app_loja_id()) THEN
    RAISE EXCEPTION 'O teste grátis acabou. Assine um plano pra continuar.';
  END IF;
  RETURN NULL;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['clientes','veiculos','ordens_servico','agendamentos','orcamentos',
                           'lancamentos_financeiro','garantias','produtos','movimentacoes_estoque',
                           'metas','configuracoes','instaladores','servicos','convites','lojas',
                           'checklists']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_trava_teste', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I
                    FOR EACH STATEMENT EXECUTE FUNCTION public.app_trava_teste()', t || '_trava_teste', t);
  END LOOP;
END;
$$;

-- Fotos do checklist (031): sobem direto pro balde, fora das tabelas acima, e o
-- Supabase não deixa criar gatilho em storage.objects. Regra RESTRICTIVE: soma com
-- as da 031 sem mexer nelas. Ver as fotos continua liberado.
CREATE OR REPLACE FUNCTION public.app_minha_loja_encerrada() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT app_teste_encerrado(app_loja_id())
$$;
REVOKE EXECUTE ON FUNCTION public.app_minha_loja_encerrada() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_minha_loja_encerrada() TO authenticated;

DROP POLICY IF EXISTS checklist_fotos_trava_mandar ON storage.objects;
CREATE POLICY checklist_fotos_trava_mandar ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id <> 'checklist' OR NOT (SELECT public.app_minha_loja_encerrada()));
DROP POLICY IF EXISTS checklist_fotos_trava_descartar ON storage.objects;
CREATE POLICY checklist_fotos_trava_descartar ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (bucket_id <> 'checklist' OR NOT (SELECT public.app_minha_loja_encerrada()));

-- ═════════════════════════════════════════════════════════════════
-- 5. Limite de pessoas do plano (no teste não tem limite)
-- ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.app_trava_pessoas() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_limite int;
  v_total  int;
BEGIN
  IF tg_table_name = 'usuarios' THEN
    IF NOT new.ativo OR (tg_op = 'UPDATE' AND old.ativo) THEN RETURN new; END IF;
  END IF;

  -- FOR UPDATE: dois convites ao mesmo tempo não passam os dois
  SELECT app_limite_pessoas(a.plano) INTO v_limite FROM assinaturas a WHERE a."lojaId" = new."lojaId" FOR UPDATE;
  IF v_limite IS NULL THEN RETURN new; END IF;

  SELECT count(*) INTO v_total FROM usuarios u WHERE u."lojaId" = new."lojaId" AND u.ativo;
  -- Convite aberto já guarda lugar
  IF tg_table_name = 'convites' THEN
    v_total := v_total + (SELECT count(*) FROM convites c WHERE c."lojaId" = new."lojaId"
      AND c."usadoEm" IS NULL AND c."canceladoEm" IS NULL AND c."expiraEm" > now());
  END IF;
  IF v_total >= v_limite THEN
    RAISE EXCEPTION '%', CASE WHEN v_limite = 1
      THEN 'O plano Solo é pra uma pessoa. Pra chamar a equipe, mude de plano.'
      ELSE format('Seu plano vai até %s pessoas. Pra chamar mais gente, mude de plano.', v_limite) END;
  END IF;
  RETURN new;
END;
$$;
DROP TRIGGER IF EXISTS convites_limite_pessoas ON public.convites;
CREATE TRIGGER convites_limite_pessoas BEFORE INSERT ON public.convites
  FOR EACH ROW EXECUTE FUNCTION public.app_trava_pessoas();
DROP TRIGGER IF EXISTS usuarios_limite_pessoas ON public.usuarios;
CREATE TRIGGER usuarios_limite_pessoas BEFORE INSERT OR UPDATE OF ativo ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.app_trava_pessoas();

-- ═════════════════════════════════════════════════════════════════
-- 6. Painel do WrapOS (só administrador)
-- ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.app_exigir_admin() RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT app_admin() THEN RAISE EXCEPTION 'Só o administrador do WrapOS pode fazer isso.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_listar_lojas() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM app_exigir_admin();
  RETURN coalesce((
    SELECT jsonb_agg(x ORDER BY x."criadaEm" DESC) FROM (
      SELECT l.id, l.nome, l."createdAt" AS "criadaEm",
             d.nome AS dono, d.email,
             CASE WHEN a.plano IS NOT NULL THEN 'ativa' WHEN a."testeAte" IS NULL THEN 'livre'
                  WHEN a."testeAte" < app_hoje_br() THEN 'encerrada' ELSE 'teste' END AS situacao,
             CASE WHEN a.plano IS NULL THEN a."testeAte" - app_hoje_br() END AS dias,
             a.plano, a.codigo,
             (SELECT count(*) FROM usuarios u WHERE u."lojaId" = l.id AND u.ativo) AS pessoas,
             (SELECT count(*) FROM ordens_servico o WHERE o."lojaId" = l.id) AS "totalOS",
             (SELECT max(o."dataCriacao")::date FROM ordens_servico o WHERE o."lojaId" = l.id) AS "ultimaOS"
      FROM lojas l
      LEFT JOIN assinaturas a ON a."lojaId" = l.id
      LEFT JOIN LATERAL (SELECT u.nome, u.email FROM usuarios u
                         WHERE u."lojaId" = l.id AND u.role = 'OWNER' ORDER BY u."createdAt" LIMIT 1) d ON true
    ) x
  ), '[]'::jsonb);
END;
$$;

-- Dá mais dias. Teste já vencido recomeça a contar de hoje.
CREATE OR REPLACE FUNCTION public.admin_dar_dias(p_loja text, p_dias int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM app_exigir_admin();
  IF p_dias IS NULL OR p_dias NOT BETWEEN 1 AND 365 THEN RAISE EXCEPTION 'Escolha de 1 a 365 dias.'; END IF;
  UPDATE assinaturas SET "testeAte" = greatest("testeAte", app_hoje_br()) + p_dias, "mudouEm" = now()
  WHERE "lojaId" = p_loja AND plano IS NULL AND "testeAte" IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Essa loja não está em teste.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_encerrar_teste(p_loja text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM app_exigir_admin();
  UPDATE assinaturas SET "testeAte" = app_hoje_br() - 1, "mudouEm" = now()
  WHERE "lojaId" = p_loja AND plano IS NULL AND "testeAte" IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Essa loja não está em teste.'; END IF;
END;
$$;

-- Liga o plano (pagou) ou tira (p_plano NULL: volta pro prazo que tinha, ou pra sem prazo)
CREATE OR REPLACE FUNCTION public.admin_definir_plano(p_loja text, p_plano text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_pessoas int;
BEGIN
  PERFORM app_exigir_admin();
  IF p_plano IS NOT NULL AND p_plano NOT IN ('solo', 'equipe', 'loja') THEN RAISE EXCEPTION 'Plano desconhecido.'; END IF;
  IF p_plano IS NULL THEN
    UPDATE assinaturas SET plano = NULL, "mudouEm" = now() WHERE "lojaId" = p_loja;
    RETURN;
  END IF;
  -- Mesma trava dos convites: ninguém entra enquanto o plano muda
  PERFORM 1 FROM assinaturas WHERE "lojaId" = p_loja FOR UPDATE;
  SELECT count(*) INTO v_pessoas FROM usuarios u WHERE u."lojaId" = p_loja AND u.ativo;
  IF v_pessoas > app_limite_pessoas(p_plano) THEN
    RAISE EXCEPTION 'Essa loja tem % pessoas usando. Escolha um plano maior.', v_pessoas;
  END IF;
  INSERT INTO assinaturas ("lojaId", "testeAte", plano) VALUES (p_loja, NULL, p_plano)
  ON CONFLICT ("lojaId") DO UPDATE SET plano = excluded.plano, "mudouEm" = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_criar_codigo(p_para text, p_dias int) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_base   text;
  v_codigo text;
  i        int := 1;
BEGIN
  PERFORM app_exigir_admin();
  IF nullif(trim(p_para), '') IS NULL THEN RAISE EXCEPTION 'Escreva pra quem é o código.'; END IF;
  IF p_dias IS NULL OR p_dias NOT BETWEEN 1 AND 365 THEN RAISE EXCEPTION 'Escolha de 1 a 365 dias.'; END IF;

  -- "Dennin Estética" + 90 = DENNIN90
  v_base := upper(translate(split_part(trim(p_para), ' ', 1),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'));
  v_base := left(regexp_replace(v_base, '[^A-Z0-9]', '', 'g'), 12);
  IF length(v_base) < 2 THEN v_base := 'WRAP'; END IF;
  v_codigo := v_base || p_dias;
  LOOP
    BEGIN
      INSERT INTO codigos_teste (codigo, dias, para) VALUES (v_codigo, p_dias, trim(p_para));
      RETURN v_codigo;
    EXCEPTION WHEN unique_violation THEN
      i := i + 1;
      v_codigo := v_base || p_dias || 'X' || i;
    END;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_cancelar_codigo(p_codigo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM app_exigir_admin();
  UPDATE codigos_teste SET "canceladoEm" = now() WHERE codigo = p_codigo AND "usadoEm" IS NULL;
END;
$$;

-- Só os que ainda podem ser usados
CREATE OR REPLACE FUNCTION public.admin_listar_codigos() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM app_exigir_admin();
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object('codigo', c.codigo, 'dias', c.dias, 'para', c.para, 'valeAte', c."valeAte")
                     ORDER BY c."criadoEm" DESC)
    FROM codigos_teste c WHERE c."usadoEm" IS NULL AND c."canceladoEm" IS NULL AND c."valeAte" > now()
  ), '[]'::jsonb);
END;
$$;

-- ═════════════════════════════════════════════════════════════════
-- 7. Quem pode chamar o quê
-- ═════════════════════════════════════════════════════════════════
REVOKE EXECUTE ON FUNCTION
  public.app_hoje_br(), public.app_limite_pessoas(text), public.app_teste_encerrado(text), public.app_admin(),
  public.app_exigir_admin(), public.app_iniciar_teste(), public.app_trava_teste(), public.app_trava_pessoas(),
  public.minha_assinatura(), public.ver_codigo_teste(text), public.admin_listar_lojas(),
  public.admin_dar_dias(text, int), public.admin_encerrar_teste(text), public.admin_definir_plano(text, text),
  public.admin_criar_codigo(text, int), public.admin_cancelar_codigo(text), public.admin_listar_codigos()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.minha_assinatura(), public.admin_listar_lojas(), public.admin_dar_dias(text, int),
  public.admin_encerrar_teste(text), public.admin_definir_plano(text, text), public.admin_criar_codigo(text, int),
  public.admin_cancelar_codigo(text), public.admin_listar_codigos()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.ver_codigo_teste(text) TO anon, authenticated;
