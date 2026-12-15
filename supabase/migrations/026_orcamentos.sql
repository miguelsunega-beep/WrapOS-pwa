-- Orçamentos (dez/2026): tela própria de orçamento com a logo da loja, que só
-- vira OS quando o cliente aprova (decisão do Miguel em 13/12/2026 — orçamento
-- recusado não pode gastar número de OS nem sujar a lista de OS).
--
-- Escrita à mão (não via `prisma migrate diff`): neste ambiente o Prisma não
-- consegue baixar o schema-engine (mesmo motivo da migration 025). O DDL
-- abaixo segue exatamente o formato que o Prisma gera pros outros models
-- (PK composta (lojaId, id), FK pra lojas, nomes de constraint/índice), e
-- `prisma/schema.prisma` + `schema.sql` foram atualizados à mão pra bater.
--
-- Sem FK pra clientes/veiculos (clienteId/veiculoId são strings soltas, mesmo
-- padrão de agendamentos/garantias): orçamento pode ser pra alguém que ainda
-- não é cliente, e excluir um cliente não deve travar por causa de orçamento
-- antigo. O nome/telefone/carro ficam gravados no próprio orçamento (retrato
-- do momento em que foi feito), então o documento não muda se o cadastro do
-- cliente for editado depois.

-- ── Tipo de status ─────────────────────────────────────────────────────
-- "vencido" NÃO é status gravado: é calculado na tela (pendente + validade
-- passada), ver src/lib/orcamento.ts.
CREATE TYPE "StatusOrcamento" AS ENUM ('pendente', 'aprovado', 'recusado');

-- ── Tabela ─────────────────────────────────────────────────────────────
CREATE TABLE "orcamentos" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "clienteId" TEXT,
    "veiculoId" TEXT,
    "clienteNome" TEXT NOT NULL,
    "clienteTelefone" TEXT,
    -- { marca, modelo, ano?, cor?, placa? }
    "veiculo" JSONB,
    -- Array de { servicoId, nome, valor, detalhe? }
    "itens" JSONB NOT NULL,
    -- 'valor' (R$) | 'percentual' (%)
    "descontoTipo" TEXT NOT NULL DEFAULT 'valor',
    "descontoValor" DOUBLE PRECISION NOT NULL DEFAULT 0,
    -- Total já com desconto, gravado pra relatório futuro (a tela recalcula dos itens).
    "valorTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "condicoesPagamento" TEXT,
    "prazoExecucao" TEXT,
    "validadeDias" INTEGER NOT NULL DEFAULT 7,
    "observacoes" TEXT,
    "status" "StatusOrcamento" NOT NULL DEFAULT 'pendente',
    -- Número da OS aberta a partir deste orçamento (quando o cliente aprovou).
    "osNumero" INTEGER,
    "dataCriacao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orcamentos_pkey" PRIMARY KEY ("lojaId","id")
);

CREATE UNIQUE INDEX "orcamentos_lojaId_numero_key" ON "orcamentos"("lojaId", "numero");

ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Numeração por loja ─────────────────────────────────────────────────
-- Mesmo mecanismo da OS (migration 008): contador na própria linha da loja,
-- incrementado por UPDATE ... RETURNING (o Postgres trava a linha até o
-- commit, então dois orçamentos criados ao mesmo tempo nunca saem com o
-- mesmo número). Contagem separada da OS: orçamento nº 1, 2, 3... por loja.
ALTER TABLE "lojas" ADD COLUMN "proximoNumeroOrcamento" INTEGER NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION proximo_numero_orcamento(loja_id_param text)
RETURNS integer
LANGUAGE sql
SET search_path = public, pg_temp
AS $$
  UPDATE lojas
  SET "proximoNumeroOrcamento" = "proximoNumeroOrcamento" + 1
  WHERE id = loja_id_param
  RETURNING "proximoNumeroOrcamento" - 1;
$$;

-- SECURITY INVOKER (padrão): a RLS de lojas vale aqui dentro, então só a
-- própria loja do usuário é incrementada. Só usuário logado chama.
REVOKE EXECUTE ON FUNCTION proximo_numero_orcamento(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION proximo_numero_orcamento(text) TO authenticated;

-- ── RLS ────────────────────────────────────────────────────────────────
-- Mesmo padrão único do resto do schema ({tabela}_por_loja, FOR ALL,
-- subquery em usuarios) — copiado de produtos_por_loja (supabase/policies.sql).
-- Aplicada junto com a tabela, na mesma migration (lição da migration 007:
-- tabela sem policy em produção quebra a tela em silêncio).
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
