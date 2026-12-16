-- 029 — Histórico (log) do que a equipe faz no sistema (dez/2026)
--
-- Gravado pelo próprio banco, por gatilhos nas tabelas: o app não precisa
-- lembrar de registrar nada e ninguém consegue editar nem apagar pela API.
-- Quem fez = usuário logado (auth.uid()); sem login (rotina do banco) = "Sistema".
-- Um erro ao registrar NUNCA trava a ação da loja: cada gatilho engole o
-- próprio erro (RAISE WARNING) e a OS/recebimento/etc. segue normal.
-- Guardado por 12 meses; uma rotina mensal (pg_cron) apaga o que passou disso.
-- Leitura: o dono vê tudo da loja; os outros só o histórico das OS.

CREATE TABLE IF NOT EXISTS public.historico (
  "lojaId"     text        NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
  id           bigint      GENERATED ALWAYS AS IDENTITY,
  "criadoEm"   timestamptz NOT NULL DEFAULT now(),
  "usuarioId"  text,
  quem         text        NOT NULL,
  tipo         text        NOT NULL,   -- os | dinheiro | orcamento | cliente | estoque | acesso
  acao         text        NOT NULL,   -- código; o texto é montado no app (src/lib/historico.ts)
  "alvoTipo"   text,                   -- os | orcamento | cliente | produto | lancamento | usuario | convite
  "alvoId"     text,
  "alvoRotulo" text,                   -- 'OS #142', 'Orçamento #31', nome do cliente/produto/pessoa
  detalhe      text,                   -- cliente · carro · placa (pra busca)
  dados        jsonb       NOT NULL DEFAULT '{}',
  grave        boolean     NOT NULL DEFAULT false,
  PRIMARY KEY ("lojaId", id)
);
CREATE INDEX IF NOT EXISTS historico_loja_data ON public.historico ("lojaId", "criadoEm" DESC);
CREATE INDEX IF NOT EXISTS historico_alvo ON public.historico ("lojaId", "alvoTipo", "alvoId", "criadoEm" DESC);

ALTER TABLE public.historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historico FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.historico FROM authenticated;
GRANT SELECT ON public.historico TO authenticated;

DROP POLICY IF EXISTS historico_ver ON public.historico;
CREATE POLICY historico_ver ON public.historico FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND ((SELECT app_dono()) OR "alvoTipo" = 'os'));

-- ── Grava um evento (só os gatilhos chamam) ────────────────────────────
CREATE OR REPLACE FUNCTION public.app_registrar(
  p_loja_id text, p_tipo text, p_acao text,
  p_alvo_tipo text, p_alvo_id text, p_alvo_rotulo text, p_detalhe text,
  p_dados jsonb, p_grave boolean DEFAULT false,
  p_quem text DEFAULT NULL, p_usuario_id text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_id   text := p_usuario_id;
  v_nome text := p_quem;
BEGIN
  IF p_loja_id IS NULL THEN RETURN; END IF;
  IF v_nome IS NULL AND auth.uid() IS NOT NULL THEN
    SELECT u.id, u.nome INTO v_id, v_nome
    FROM usuarios u WHERE u."authUserId" = auth.uid()::text LIMIT 1;
  END IF;
  INSERT INTO historico ("lojaId", "usuarioId", quem, tipo, acao, "alvoTipo", "alvoId", "alvoRotulo", detalhe, dados, grave)
  VALUES (p_loja_id, v_id, coalesce(v_nome, 'Sistema'), p_tipo, p_acao, p_alvo_tipo, p_alvo_id,
          p_alvo_rotulo, nullif(p_detalhe, ''), coalesce(p_dados, '{}'::jsonb), coalesce(p_grave, false));
END;
$$;

-- número seguro a partir de texto do JSON (nunca dá erro)
CREATE OR REPLACE FUNCTION public.app_num(p text) RETURNS numeric
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN p ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' THEN p::numeric ELSE 0 END
$$;

-- ── OS ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_hist_os() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  o       ordens_servico;
  v_rot   text;
  v_det   text;
  v_acao  text;
  v_itens jsonb;
BEGIN
  BEGIN
    IF TG_OP = 'DELETE' THEN o := OLD; ELSE o := NEW; END IF;
    v_rot := 'OS #' || o.numero;
    SELECT concat_ws(' · ', nullif(c.nome, ''), nullif(trim(concat_ws(' ', v.marca, v.modelo)), ''), nullif(v.placa, ''))
      INTO v_det
      FROM (SELECT 1) x
      LEFT JOIN clientes c ON c."lojaId" = o."lojaId" AND c.id = o."clienteId"
      LEFT JOIN veiculos v ON v."lojaId" = o."lojaId" AND v.id = o."veiculoId";

    IF TG_OP = 'INSERT' THEN
      PERFORM app_registrar(o."lojaId", 'os', CASE WHEN o.status = 'checkin' THEN 'os_checkin' ELSE 'os_criada' END,
        'os', o.id, v_rot, v_det, jsonb_build_object('valor', o."valorTotal"));

    ELSIF TG_OP = 'DELETE' THEN
      PERFORM app_registrar(o."lojaId", 'os', 'os_excluida', 'os', o.id, v_rot, v_det,
        jsonb_build_object('valor', o."valorTotal"), true);

    ELSE
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_acao := CASE
          WHEN NEW.status = 'concluido' THEN 'os_concluida'
          WHEN NEW.status = 'cancelado' THEN 'os_cancelada'
          WHEN OLD.status IN ('concluido', 'cancelado') THEN 'os_reaberta'
          ELSE 'os_etapa'
        END;
        PERFORM app_registrar(NEW."lojaId", 'os', v_acao, 'os', NEW.id, v_rot, v_det,
          jsonb_build_object('antes', OLD.status, 'depois', NEW.status), NEW.status = 'cancelado');
      END IF;

      IF NEW.servicos IS DISTINCT FROM OLD.servicos OR NEW."valorTotal" IS DISTINCT FROM OLD."valorTotal" THEN
        PERFORM app_registrar(NEW."lojaId", 'os', 'os_servicos', 'os', NEW.id, v_rot, v_det,
          jsonb_build_object('antes', OLD.servicos, 'depois', NEW.servicos,
                             'totalAntes', OLD."valorTotal", 'totalDepois', NEW."valorTotal"));
      END IF;

      IF NEW."materiaisUsados" IS DISTINCT FROM OLD."materiaisUsados" THEN
        WITH
          a AS (
            SELECT coalesce(nullif(x->>'produtoId', ''), 'n:' || coalesce(x->>'nome', '')) AS k,
                   max(x->>'produtoId') AS pid, max(x->>'nome') AS nome, sum(app_num(x->>'quantidade')) AS q
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(OLD."materiaisUsados") = 'array' THEN OLD."materiaisUsados" ELSE '[]'::jsonb END) x
            GROUP BY 1),
          b AS (
            SELECT coalesce(nullif(x->>'produtoId', ''), 'n:' || coalesce(x->>'nome', '')) AS k,
                   max(x->>'produtoId') AS pid, max(x->>'nome') AS nome, sum(app_num(x->>'quantidade')) AS q
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW."materiaisUsados") = 'array' THEN NEW."materiaisUsados" ELSE '[]'::jsonb END) x
            GROUP BY 1)
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'produto', coalesce(nullif(p.nome, ''), nullif(coalesce(b.nome, a.nome), ''), 'Material'),
                 'unidade', CASE WHEN p."tipoControle" = 'bobina' THEN 'metro' ELSE coalesce(p.unidade, '') END,
                 'antes', coalesce(a.q, 0), 'depois', coalesce(b.q, 0))), '[]'::jsonb)
          INTO v_itens
          FROM a FULL JOIN b ON a.k = b.k
          LEFT JOIN produtos p ON p."lojaId" = NEW."lojaId" AND p.id = coalesce(b.pid, a.pid)
         WHERE coalesce(a.q, 0) <> coalesce(b.q, 0);
        IF jsonb_array_length(v_itens) > 0 THEN
          PERFORM app_registrar(NEW."lojaId", 'os', 'os_material', 'os', NEW.id, v_rot, v_det,
            jsonb_build_object('itens', v_itens));
        END IF;
      END IF;

      IF NEW."dataSaidaPrevista" IS DISTINCT FROM OLD."dataSaidaPrevista" THEN
        PERFORM app_registrar(NEW."lojaId", 'os', 'os_entrega', 'os', NEW.id, v_rot, v_det,
          jsonb_build_object('antes', OLD."dataSaidaPrevista", 'depois', NEW."dataSaidaPrevista"));
      END IF;

      IF NEW."instaladorId" IS DISTINCT FROM OLD."instaladorId" THEN
        PERFORM app_registrar(NEW."lojaId", 'os', 'os_responsavel', 'os', NEW.id, v_rot, v_det,
          jsonb_build_object(
            'antes',  (SELECT i.nome FROM instaladores i WHERE i."lojaId" = NEW."lojaId" AND i.id = OLD."instaladorId"),
            'depois', (SELECT i.nome FROM instaladores i WHERE i."lojaId" = NEW."lojaId" AND i.id = NEW."instaladorId")));
      END IF;

      IF NEW.entregue IS TRUE AND OLD.entregue IS NOT TRUE THEN
        PERFORM app_registrar(NEW."lojaId", 'os', 'os_entregue', 'os', NEW.id, v_rot, v_det, '{}'::jsonb);
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (os): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- ── Dinheiro ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_hist_lancamento() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  l     lancamentos_financeiro;
  v_num integer;
BEGIN
  BEGIN
    IF TG_OP = 'DELETE' THEN l := OLD; ELSE l := NEW; END IF;
    IF l."osId" IS NOT NULL THEN
      SELECT os.numero INTO v_num FROM ordens_servico os WHERE os."lojaId" = l."lojaId" AND os.id = l."osId";
    END IF;

    IF TG_OP = 'INSERT' THEN
      IF l."osId" IS NOT NULL THEN
        -- só o recebimento; despesa de material e taxa da maquininha saem sozinhas junto e já aparecem na OS
        IF l.tipo = 'entrada' THEN
          PERFORM app_registrar(l."lojaId", 'dinheiro', 'recebimento', 'os', l."osId",
            CASE WHEN v_num IS NOT NULL THEN 'OS #' || v_num END, NULL,
            jsonb_build_object('valor', l.valor, 'forma', l."formaPagamento"));
        END IF;
      ELSE
        PERFORM app_registrar(l."lojaId", 'dinheiro', 'lancamento_criado', 'lancamento', l.id, NULL, NULL,
          jsonb_build_object('tipo', l.tipo, 'categoria', l.categoria, 'descricao', l.descricao,
                             'valor', l.valor, 'forma', l."formaPagamento"));
      END IF;

    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.valor IS DISTINCT FROM OLD.valor OR NEW.descricao IS DISTINCT FROM OLD.descricao OR NEW.tipo IS DISTINCT FROM OLD.tipo THEN
        PERFORM app_registrar(NEW."lojaId", 'dinheiro', 'lancamento_editado', 'lancamento', NEW.id,
          CASE WHEN v_num IS NOT NULL THEN 'OS #' || v_num END, NULL,
          jsonb_build_object('tipo', NEW.tipo, 'descricao', NEW.descricao, 'descricaoAntes', OLD.descricao,
                             'antes', OLD.valor, 'depois', NEW.valor));
      END IF;

    ELSE
      IF NOT (l."osId" IS NOT NULL AND l.tipo = 'saida') THEN
        PERFORM app_registrar(l."lojaId", 'dinheiro', 'lancamento_excluido', 'lancamento', l.id,
          CASE WHEN v_num IS NOT NULL THEN 'OS #' || v_num END, NULL,
          jsonb_build_object('tipo', l.tipo, 'descricao', l.descricao, 'valor', l.valor), true);
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (lancamento): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- ── Orçamentos ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_hist_orcamento() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  o     orcamentos;
  v_rot text;
BEGIN
  BEGIN
    IF TG_OP = 'DELETE' THEN o := OLD; ELSE o := NEW; END IF;
    v_rot := 'Orçamento #' || o.numero;

    IF TG_OP = 'INSERT' THEN
      PERFORM app_registrar(o."lojaId", 'orcamento', 'orcamento_criado', 'orcamento', o.id, v_rot, o."clienteNome",
        jsonb_build_object('cliente', o."clienteNome", 'valor', o."valorTotal"));
    ELSIF TG_OP = 'DELETE' THEN
      PERFORM app_registrar(o."lojaId", 'orcamento', 'orcamento_excluido', 'orcamento', o.id, v_rot, o."clienteNome",
        jsonb_build_object('cliente', o."clienteNome", 'valor', o."valorTotal"), true);
    ELSE
      IF NEW.status IS DISTINCT FROM OLD.status
         OR (NEW."osNumero" IS DISTINCT FROM OLD."osNumero" AND NEW."osNumero" IS NOT NULL) THEN
        PERFORM app_registrar(NEW."lojaId", 'orcamento',
          CASE WHEN NEW.status = 'aprovado' THEN 'orcamento_aprovado'
               WHEN NEW.status = 'recusado' THEN 'orcamento_recusado'
               ELSE 'orcamento_reaberto' END,
          'orcamento', NEW.id, v_rot, NEW."clienteNome",
          jsonb_build_object('cliente', NEW."clienteNome", 'osNumero', NEW."osNumero"));
      END IF;
      IF NEW."valorTotal" IS DISTINCT FROM OLD."valorTotal" THEN
        PERFORM app_registrar(NEW."lojaId", 'orcamento', 'orcamento_valor', 'orcamento', NEW.id, v_rot, NEW."clienteNome",
          jsonb_build_object('antes', OLD."valorTotal", 'depois', NEW."valorTotal"));
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (orcamento): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- ── Clientes e produtos (cadastro e exclusão) ─────────────────────────
CREATE OR REPLACE FUNCTION public.app_hist_cadastro() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_loja text;
  v_id   text;
  v_nome text;
  v_tipo text := CASE WHEN TG_TABLE_NAME = 'clientes' THEN 'cliente' ELSE 'estoque' END;
  v_alvo text := CASE WHEN TG_TABLE_NAME = 'clientes' THEN 'cliente' ELSE 'produto' END;
BEGIN
  BEGIN
    IF TG_OP = 'DELETE' THEN
      v_loja := OLD."lojaId"; v_id := OLD.id; v_nome := OLD.nome;
    ELSE
      v_loja := NEW."lojaId"; v_id := NEW.id; v_nome := NEW.nome;
    END IF;
    PERFORM app_registrar(v_loja, v_tipo,
      v_alvo || CASE WHEN TG_OP = 'DELETE' THEN '_excluido' ELSE '_criado' END,
      v_alvo, v_id, v_nome, NULL, jsonb_build_object('nome', v_nome), TG_OP = 'DELETE');
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (cadastro): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- ── Estoque (entrada/baixa feita na mão; o material da OS aparece na OS) ──
CREATE OR REPLACE FUNCTION public.app_hist_estoque() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_nome text;
  v_un   text;
BEGIN
  BEGIN
    IF NEW.origem = 'ajuste_manual' THEN
      SELECT p.nome, CASE WHEN p."tipoControle" = 'bobina' THEN 'metro' ELSE p.unidade END
        INTO v_nome, v_un
        FROM produtos p WHERE p."lojaId" = NEW."lojaId" AND p.id = NEW."produtoId";
      PERFORM app_registrar(NEW."lojaId", 'estoque',
        CASE NEW.tipo WHEN 'entrada' THEN 'estoque_entrada' WHEN 'saida' THEN 'estoque_saida' ELSE 'estoque_ajuste' END,
        'produto', NEW."produtoId", coalesce(v_nome, 'Produto'), NULL,
        jsonb_build_object('unidade', coalesce(v_un, ''), 'antes', NEW."quantidadeAnterior",
                           'depois', NEW."quantidadeNova", 'delta', NEW.delta, 'motivo', NEW.motivo));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (estoque): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- ── Acessos ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_hist_acesso() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  BEGIN
    IF TG_TABLE_NAME = 'usuarios' THEN
      IF TG_OP = 'INSERT' THEN
        IF NEW.role <> 'OWNER' THEN
          -- quem entra pelo convite ainda não tem login no momento: registra no nome dele
          PERFORM app_registrar(NEW."lojaId", 'acesso', 'acesso_entrou', 'usuario', NEW.id, NEW.nome, NULL,
            jsonb_build_object('permissoes', to_jsonb(NEW.permissoes)), false, NEW.nome, NEW.id);
        END IF;
      ELSE
        IF NEW.permissoes IS DISTINCT FROM OLD.permissoes THEN
          PERFORM app_registrar(NEW."lojaId", 'acesso', 'acesso_permissoes', 'usuario', NEW.id, NEW.nome, NULL,
            jsonb_build_object('antes', to_jsonb(OLD.permissoes), 'depois', to_jsonb(NEW.permissoes)));
        END IF;
        IF NEW.ativo IS DISTINCT FROM OLD.ativo THEN
          PERFORM app_registrar(NEW."lojaId", 'acesso',
            CASE WHEN NEW.ativo THEN 'acesso_devolvido' ELSE 'acesso_tirado' END,
            'usuario', NEW.id, NEW.nome, NULL, '{}'::jsonb);
        END IF;
      END IF;
    ELSE  -- convites
      IF TG_OP = 'INSERT' THEN
        PERFORM app_registrar(NEW."lojaId", 'acesso', 'convite_criado', 'convite', NEW.id, NEW.nome, NULL,
          jsonb_build_object('permissoes', to_jsonb(NEW.permissoes)));
      ELSIF NEW."canceladoEm" IS NOT NULL AND OLD."canceladoEm" IS NULL THEN
        PERFORM app_registrar(NEW."lojaId", 'acesso', 'convite_cancelado', 'convite', NEW.id, NEW.nome, NULL, '{}'::jsonb);
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (acesso): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.app_registrar(text, text, text, text, text, text, text, jsonb, boolean, text, text),
  public.app_hist_os(), public.app_hist_lancamento(), public.app_hist_orcamento(),
  public.app_hist_cadastro(), public.app_hist_estoque(), public.app_hist_acesso()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS historico_os ON public.ordens_servico;
CREATE TRIGGER historico_os AFTER INSERT OR UPDATE OR DELETE ON public.ordens_servico
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_os();

DROP TRIGGER IF EXISTS historico_lancamentos ON public.lancamentos_financeiro;
CREATE TRIGGER historico_lancamentos AFTER INSERT OR UPDATE OR DELETE ON public.lancamentos_financeiro
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_lancamento();

DROP TRIGGER IF EXISTS historico_orcamentos ON public.orcamentos;
CREATE TRIGGER historico_orcamentos AFTER INSERT OR UPDATE OR DELETE ON public.orcamentos
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_orcamento();

DROP TRIGGER IF EXISTS historico_clientes ON public.clientes;
CREATE TRIGGER historico_clientes AFTER INSERT OR DELETE ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_cadastro();

DROP TRIGGER IF EXISTS historico_produtos ON public.produtos;
CREATE TRIGGER historico_produtos AFTER INSERT OR DELETE ON public.produtos
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_cadastro();

DROP TRIGGER IF EXISTS historico_estoque ON public.movimentacoes_estoque;
CREATE TRIGGER historico_estoque AFTER INSERT ON public.movimentacoes_estoque
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_estoque();

DROP TRIGGER IF EXISTS historico_usuarios ON public.usuarios;
CREATE TRIGGER historico_usuarios AFTER INSERT OR UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_acesso();

DROP TRIGGER IF EXISTS historico_convites ON public.convites;
CREATE TRIGGER historico_convites AFTER INSERT OR UPDATE ON public.convites
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_acesso();

-- ── Limpeza: todo dia 1º, 04:17 (Brasília), apaga o que tem mais de 12 meses ──
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
SELECT cron.schedule(
  'limpar-historico-12-meses',
  '17 7 1 * *',
  $limpeza$DELETE FROM public.historico WHERE "criadoEm" < now() - interval '12 months'$limpeza$
);
