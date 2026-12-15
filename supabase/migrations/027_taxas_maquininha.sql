-- Taxas da maquininha (dez/2026)
--
-- 1. configuracoes.maquininha (JSONB, NULL = loja não configurou):
--    { repassar, pix, debito, creditoVista, parcelado: { "2": 4.59, ... "12": 12.99 }, parcelasMax }
--    Taxas em % copiadas do app da maquininha. Formato normalizado no app
--    (src/lib/maquininha.ts → normalizarTaxas).
--
-- 2. concluir_os_atomica / registrar_pagamento_os_atomica ganham o parâmetro
--    p_lancamento_taxa (jsonb, DEFAULT NULL): a saída "Taxa da maquininha" é
--    gravada na MESMA transação da receita da OS — tudo ou nada, mesmo padrão
--    das migrations 009/011. Só é gravada junto com a receita (se a receita
--    da OS já existia, a taxa também não é repetida).
--    Todo o cálculo continua no app; a função só grava o que recebe.
--
--    DROP + CREATE (não dá pra acrescentar parâmetro com CREATE OR REPLACE sem
--    criar uma segunda versão da função). O parâmetro novo tem DEFAULT NULL,
--    então a versão do app que ainda está no ar (que não manda p_lancamento_taxa)
--    continua funcionando igual durante a publicação.
--
-- Escrita à mão (o Prisma não baixa o schema-engine neste ambiente — mesmo
-- caso das migrations 025/026). As funções abaixo partem da definição exata
-- que está em produção (lida via pg_get_functiondef em 15/12/2026), só com o
-- bloco da taxa acrescentado.

ALTER TABLE "configuracoes" ADD COLUMN IF NOT EXISTS "maquininha" JSONB;

-- ── concluir_os_atomica ────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.concluir_os_atomica(text, text, jsonb, jsonb, jsonb, text, numeric, text, integer, jsonb, jsonb, text, text);

CREATE FUNCTION public.concluir_os_atomica(
  p_os_id text, p_loja_id text, p_os_patch jsonb, p_lancamento_receita jsonb, p_garantia jsonb,
  p_cliente_id text, p_cliente_delta_total_gasto numeric, p_meta_id text, p_meta_delta_numero_os integer,
  p_estoque_deltas jsonb, p_lancamento_despesa_material jsonb, p_agendamento_id text, p_usuario_id text,
  p_lancamento_taxa jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  item            jsonb;
  v_anterior      numeric;
  v_nova          numeric;
  v_delta_natural numeric;
BEGIN
  UPDATE ordens_servico
  SET status            = (p_os_patch->>'status')::"StatusOS",
      "dataFinalizacao" = (p_os_patch->>'dataFinalizacao')::date,
      "statusPagamento" = (p_os_patch->>'statusPagamento')::"StatusPagamento",
      "materiaisUsados" = p_os_patch->'materiaisUsados',
      entregue          = (p_os_patch->>'entregue')::boolean
  WHERE "lojaId" = p_loja_id AND id = p_os_id;

  IF p_lancamento_receita IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM lancamentos_financeiro
       WHERE "lojaId" = p_loja_id AND "osId" = p_os_id AND tipo = 'entrada'
     )
  THEN
    INSERT INTO lancamentos_financeiro (id, "lojaId", tipo, categoria, descricao, valor, data, "formaPagamento", "osId")
    VALUES (
      p_lancamento_receita->>'id', p_loja_id,
      (p_lancamento_receita->>'tipo')::"TipoLancamento",
      p_lancamento_receita->>'categoria',
      p_lancamento_receita->>'descricao',
      (p_lancamento_receita->>'valor')::float8,
      (p_lancamento_receita->>'data')::date,
      p_lancamento_receita->>'formaPagamento',
      p_os_id
    );

    -- Taxa da maquininha: só junto com a receita (nunca repetida)
    IF p_lancamento_taxa IS NOT NULL THEN
      INSERT INTO lancamentos_financeiro (id, "lojaId", tipo, categoria, descricao, valor, data, "formaPagamento", "osId")
      VALUES (
        p_lancamento_taxa->>'id', p_loja_id,
        'saida',
        p_lancamento_taxa->>'categoria',
        p_lancamento_taxa->>'descricao',
        (p_lancamento_taxa->>'valor')::float8,
        (p_lancamento_taxa->>'data')::date,
        p_lancamento_taxa->>'formaPagamento',
        p_os_id
      );
    END IF;
  END IF;

  IF p_garantia IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM garantias WHERE "lojaId" = p_loja_id AND "osId" = p_os_id)
  THEN
    INSERT INTO garantias (id, "lojaId", "osId", "clienteId", "veiculoId", servico, produto, "dataInicio", "dataFim", status)
    VALUES (
      p_garantia->>'id', p_loja_id, p_os_id,
      p_garantia->>'clienteId', p_garantia->>'veiculoId',
      p_garantia->>'servico', p_garantia->>'produto',
      (p_garantia->>'dataInicio')::date, (p_garantia->>'dataFim')::date,
      (p_garantia->>'status')::"StatusGarantia"
    );
  END IF;

  UPDATE clientes
  SET "totalGasto" = "totalGasto" + p_cliente_delta_total_gasto
  WHERE "lojaId" = p_loja_id AND id = p_cliente_id;

  UPDATE metas
  SET "numeroOS" = "numeroOS" + p_meta_delta_numero_os
  WHERE "lojaId" = p_loja_id AND id = p_meta_id;

  FOR item IN SELECT * FROM jsonb_array_elements(coalesce(p_estoque_deltas, '[]'::jsonb))
  LOOP
    SELECT quantidade INTO v_anterior
    FROM produtos
    WHERE "lojaId" = p_loja_id AND id = item->>'produtoId'
    FOR UPDATE;

    IF v_anterior IS NULL THEN
      CONTINUE;
    END IF;

    v_delta_natural := -(item->>'delta')::numeric;
    v_nova := GREATEST(0, v_anterior + v_delta_natural);

    UPDATE produtos SET quantidade = v_nova
    WHERE "lojaId" = p_loja_id AND id = item->>'produtoId';

    INSERT INTO movimentacoes_estoque
      (id, "lojaId", "produtoId", tipo, origem, delta, "quantidadeAnterior", "quantidadeNova", motivo, "referenciaId", "usuarioId")
    VALUES (
      item->>'movimentacaoId', p_loja_id, item->>'produtoId',
      CASE WHEN v_nova >= v_anterior THEN 'entrada' ELSE 'saida' END::"TipoMovimentacaoEstoque",
      'os_conclusao', (v_nova - v_anterior), v_anterior, v_nova, NULL, p_os_id, p_usuario_id
    );
  END LOOP;

  IF p_lancamento_despesa_material IS NOT NULL THEN
    INSERT INTO lancamentos_financeiro (id, "lojaId", tipo, categoria, descricao, valor, data, "formaPagamento", "osId")
    VALUES (
      p_lancamento_despesa_material->>'id', p_loja_id,
      (p_lancamento_despesa_material->>'tipo')::"TipoLancamento",
      p_lancamento_despesa_material->>'categoria',
      p_lancamento_despesa_material->>'descricao',
      (p_lancamento_despesa_material->>'valor')::float8,
      (p_lancamento_despesa_material->>'data')::date,
      p_lancamento_despesa_material->>'formaPagamento',
      p_os_id
    );
  END IF;

  IF p_agendamento_id IS NOT NULL THEN
    UPDATE agendamentos SET status = 'concluido' WHERE "lojaId" = p_loja_id AND id = p_agendamento_id;
  END IF;
END;
$function$;

-- ── registrar_pagamento_os_atomica ─────────────────────────────────────
DROP FUNCTION IF EXISTS public.registrar_pagamento_os_atomica(text, text, jsonb, jsonb);

CREATE FUNCTION public.registrar_pagamento_os_atomica(
  p_os_id text, p_loja_id text, p_os_patch jsonb, p_lancamento_receita jsonb,
  p_lancamento_taxa jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  linhas_afetadas integer;
BEGIN
  -- 1. Ordem de Serviço
  UPDATE ordens_servico
  SET "statusPagamento" = (p_os_patch->>'statusPagamento')::"StatusPagamento"
  WHERE "lojaId" = p_loja_id AND id = p_os_id;

  GET DIAGNOSTICS linhas_afetadas = ROW_COUNT;
  IF linhas_afetadas = 0 THEN
    RAISE EXCEPTION 'registrar_pagamento_os_atomica: nenhuma OS encontrada para lojaId=%, id=%', p_loja_id, p_os_id;
  END IF;

  -- 2. Lançamento de receita — idempotente (não duplica se já existir entrada pra essa OS)
  IF p_lancamento_receita IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM lancamentos_financeiro
       WHERE "lojaId" = p_loja_id AND "osId" = p_os_id AND tipo = 'entrada'
     )
  THEN
    INSERT INTO lancamentos_financeiro (id, "lojaId", tipo, categoria, descricao, valor, data, "formaPagamento", "osId")
    VALUES (
      p_lancamento_receita->>'id', p_loja_id,
      'entrada',
      p_lancamento_receita->>'categoria',
      p_lancamento_receita->>'descricao',
      (p_lancamento_receita->>'valor')::float8,
      (p_lancamento_receita->>'data')::date,
      p_lancamento_receita->>'formaPagamento',
      p_os_id
    );

    -- 3. Taxa da maquininha: só junto com a receita (nunca repetida)
    IF p_lancamento_taxa IS NOT NULL THEN
      INSERT INTO lancamentos_financeiro (id, "lojaId", tipo, categoria, descricao, valor, data, "formaPagamento", "osId")
      VALUES (
        p_lancamento_taxa->>'id', p_loja_id,
        'saida',
        p_lancamento_taxa->>'categoria',
        p_lancamento_taxa->>'descricao',
        (p_lancamento_taxa->>'valor')::float8,
        (p_lancamento_taxa->>'data')::date,
        p_lancamento_taxa->>'formaPagamento',
        p_os_id
      );
    END IF;
  END IF;
END;
$function$;

-- ── Permissões ─────────────────────────────────────────────────────────
-- Mesma regra da 026: só usuário logado chama (SECURITY INVOKER, a RLS de
-- cada tabela continua valendo dentro da função). Antes estas duas também
-- estavam liberadas pra anon (padrão do projeto), sem efeito prático porque
-- a RLS barrava tudo; agora fica explícito.
REVOKE EXECUTE ON FUNCTION public.concluir_os_atomica(text, text, jsonb, jsonb, jsonb, text, numeric, text, integer, jsonb, jsonb, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concluir_os_atomica(text, text, jsonb, jsonb, jsonb, text, numeric, text, integer, jsonb, jsonb, text, text, jsonb) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.registrar_pagamento_os_atomica(text, text, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_pagamento_os_atomica(text, text, jsonb, jsonb, jsonb) TO authenticated;
