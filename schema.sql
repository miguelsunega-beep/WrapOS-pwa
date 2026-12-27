-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "StatusCliente" AS ENUM ('ativo', 'inativo');

-- CreateEnum
CREATE TYPE "StatusOS" AS ENUM ('checkin', 'em_andamento', 'aguardando_material', 'aguardando_aprovacao', 'concluido', 'cancelado');

-- CreateEnum
CREATE TYPE "StatusPagamento" AS ENUM ('pago', 'a_receber');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'MANAGER', 'OPERATOR');

-- CreateEnum
CREATE TYPE "StatusAgendamento" AS ENUM ('agendado', 'confirmado', 'concluido', 'cancelado');

-- CreateEnum
CREATE TYPE "StatusGarantia" AS ENUM ('ativa', 'acionada', 'expirada');

-- CreateEnum
CREATE TYPE "TipoLancamento" AS ENUM ('entrada', 'saida');

-- CreateEnum
CREATE TYPE "TipoControleEstoque" AS ENUM ('unidade', 'bobina', 'volume');

-- CreateEnum
CREATE TYPE "TipoMovimentacaoEstoque" AS ENUM ('entrada', 'saida', 'ajuste');

-- CreateEnum
CREATE TYPE "OrigemMovimentacaoEstoque" AS ENUM ('ajuste_manual', 'os_materiais', 'os_conclusao');

-- CreateEnum
CREATE TYPE "StatusOrcamento" AS ENUM ('pendente', 'aprovado', 'recusado');

-- CreateTable
CREATE TABLE "lojas" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "plano" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "proximoNumero" INTEGER NOT NULL DEFAULT 1,
    "proximoNumeroOrcamento" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "lojas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL,
    "authUserId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "lojaId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ativo" BOOLEAN NOT NULL DEFAULT true,          -- migration 028
    "permissoes" TEXT[] NOT NULL DEFAULT '{}',      -- migration 028 (dono = tudo, ignora)
    "instaladorId" TEXT,                            -- migration 028 (sem FK)

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clientes" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "comoConheceu" TEXT NOT NULL,
    "dataCadastro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "totalGasto" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cidade" TEXT,
    "status" "StatusCliente" NOT NULL DEFAULT 'ativo',

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "veiculos" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "cor" TEXT NOT NULL,
    "placa" TEXT NOT NULL,

    CONSTRAINT "veiculos_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "ordens_servico" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "clienteId" TEXT NOT NULL,
    "veiculoId" TEXT NOT NULL,
    "servicos" JSONB NOT NULL,
    "valorTotal" DOUBLE PRECISION NOT NULL,
    "formaPagamento" TEXT NOT NULL,
    "instaladorId" TEXT NOT NULL,
    "box" INTEGER NOT NULL,
    "comissao" DOUBLE PRECISION NOT NULL,
    "observacoes" TEXT NOT NULL,
    "status" "StatusOS" NOT NULL DEFAULT 'aguardando_aprovacao',
    "statusPagamento" "StatusPagamento",
    "dataCriacao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataFinalizacao" TIMESTAMP(3),
    "dataSaidaPrevista" TIMESTAMP(3),
    "agendamentoId" TEXT,
    "materiaisUsados" JSONB,
    "entregue" BOOLEAN DEFAULT false,
    "dataSaida" TIMESTAMP(3),

    CONSTRAINT "ordens_servico_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "agendamentos" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "veiculoId" TEXT NOT NULL,
    "servicoId" TEXT NOT NULL,
    "instaladorId" TEXT NOT NULL,
    "box" INTEGER NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "horario" TEXT NOT NULL,
    "duracao" INTEGER NOT NULL,
    "status" "StatusAgendamento" NOT NULL DEFAULT 'agendado',
    "valor" DOUBLE PRECISION,
    "reagendamentos" INTEGER,

    CONSTRAINT "agendamentos_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "instaladores" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "especialidades" TEXT[],
    "comissaoPadrao" DOUBLE PRECISION NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "instaladores_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "lancamentos_financeiro" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "tipo" "TipoLancamento" NOT NULL,
    "categoria" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "valor" DOUBLE PRECISION NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "formaPagamento" TEXT NOT NULL,
    "osId" TEXT,

    CONSTRAINT "lancamentos_financeiro_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "produtos" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "fornecedor" TEXT NOT NULL,
    "quantidade" DECIMAL(10,2) NOT NULL,
    "minimo" DECIMAL(10,2) NOT NULL,
    "unidade" TEXT NOT NULL,
    "valorUnitario" DOUBLE PRECISION NOT NULL,
    "tipoControle" "TipoControleEstoque" NOT NULL DEFAULT 'unidade',
    "quantidadeOriginal" DECIMAL(10,2),
    "isRetalho" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "produtos_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "movimentacoes_estoque" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "produtoId" TEXT NOT NULL,
    "tipo" "TipoMovimentacaoEstoque" NOT NULL,
    "origem" "OrigemMovimentacaoEstoque" NOT NULL,
    "delta" DECIMAL(10,2) NOT NULL,
    "quantidadeAnterior" DECIMAL(10,2) NOT NULL,
    "quantidadeNova" DECIMAL(10,2) NOT NULL,
    "motivo" TEXT,
    "referenciaId" TEXT,
    "usuarioId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimentacoes_estoque_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "garantias" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "osId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "veiculoId" TEXT NOT NULL,
    "servico" TEXT NOT NULL,
    "produto" TEXT NOT NULL,
    "dataInicio" TIMESTAMP(3) NOT NULL,
    "dataFim" TIMESTAMP(3) NOT NULL,
    "status" "StatusGarantia" NOT NULL DEFAULT 'ativa',

    CONSTRAINT "garantias_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "metas" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "mes" INTEGER NOT NULL,
    "ano" INTEGER NOT NULL,
    "faturamento" DOUBLE PRECISION NOT NULL,
    "numeroOS" INTEGER NOT NULL,
    "ticketMedio" DOUBLE PRECISION NOT NULL,
    "novosClientes" INTEGER NOT NULL,

    CONSTRAINT "metas_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "configuracoes" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "nomeLoja" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "corPrimaria" TEXT NOT NULL,
    "numeroBoxes" INTEGER NOT NULL,
    "comissaoPadrao" DOUBLE PRECISION NOT NULL,
    "notifEstoque" BOOLEAN DEFAULT true,
    "notifGarantia" BOOLEAN DEFAULT true,
    "notifPosVenda" BOOLEAN DEFAULT true,
    "cnpj" TEXT,
    "endereco" TEXT,
    "logo" TEXT,
    "maquininha" JSONB,

    CONSTRAINT "configuracoes_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "servicos" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "preco" DOUBLE PRECISION,
    "tempEstimado" INTEGER,
    "duracaoDias" INTEGER,

    CONSTRAINT "servicos_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateTable
CREATE TABLE "orcamentos" (
    "id" TEXT NOT NULL,
    "lojaId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "clienteId" TEXT,
    "veiculoId" TEXT,
    "clienteNome" TEXT NOT NULL,
    "clienteTelefone" TEXT,
    "veiculo" JSONB,
    "itens" JSONB NOT NULL,
    "descontoTipo" TEXT NOT NULL DEFAULT 'valor',
    "descontoValor" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "valorTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "condicoesPagamento" TEXT,
    "prazoExecucao" TEXT,
    "validadeDias" INTEGER NOT NULL DEFAULT 7,
    "observacoes" TEXT,
    "status" "StatusOrcamento" NOT NULL DEFAULT 'pendente',
    "osNumero" INTEGER,
    "dataCriacao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orcamentos_pkey" PRIMARY KEY ("lojaId","id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_authUserId_key" ON "usuarios"("authUserId");

-- CreateIndex
CREATE INDEX "usuarios_lojaId_idx" ON "usuarios"("lojaId");

-- CreateIndex
CREATE UNIQUE INDEX "ordens_servico_lojaId_numero_key" ON "ordens_servico"("lojaId", "numero");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_lojaId_produtoId_createdAt_idx" ON "movimentacoes_estoque"("lojaId", "produtoId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "configuracoes_lojaId_key" ON "configuracoes"("lojaId");

-- CreateIndex
CREATE UNIQUE INDEX "orcamentos_lojaId_numero_key" ON "orcamentos"("lojaId", "numero");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_lojaId_clienteId_fkey" FOREIGN KEY ("lojaId", "clienteId") REFERENCES "clientes"("lojaId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordens_servico" ADD CONSTRAINT "ordens_servico_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordens_servico" ADD CONSTRAINT "ordens_servico_lojaId_clienteId_fkey" FOREIGN KEY ("lojaId", "clienteId") REFERENCES "clientes"("lojaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordens_servico" ADD CONSTRAINT "ordens_servico_lojaId_veiculoId_fkey" FOREIGN KEY ("lojaId", "veiculoId") REFERENCES "veiculos"("lojaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agendamentos" ADD CONSTRAINT "agendamentos_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instaladores" ADD CONSTRAINT "instaladores_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lancamentos_financeiro" ADD CONSTRAINT "lancamentos_financeiro_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_lojaId_produtoId_fkey" FOREIGN KEY ("lojaId", "produtoId") REFERENCES "produtos"("lojaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garantias" ADD CONSTRAINT "garantias_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "metas" ADD CONSTRAINT "metas_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "configuracoes" ADD CONSTRAINT "configuracoes_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "servicos" ADD CONSTRAINT "servicos_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable (migration 028, escrita à mão)
CREATE TABLE "convites" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "lojaId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "permissoes" TEXT[] NOT NULL DEFAULT '{}',
    "instaladorId" TEXT,
    "criadoPor" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "expiraEm" TIMESTAMPTZ NOT NULL DEFAULT now() + interval '7 days',
    "usadoEm" TIMESTAMPTZ,
    "usadoPor" TEXT,
    "canceladoEm" TIMESTAMPTZ,

    CONSTRAINT "convites_pkey" PRIMARY KEY ("lojaId", "id")
);
CREATE UNIQUE INDEX "convites_token_key" ON "convites"("token");
ALTER TABLE "convites" ADD CONSTRAINT "convites_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE CASCADE;

-- CreateTable (migration 029, escrita à mão) — histórico gravado por gatilhos; ver a migration
CREATE TABLE "historico" (
    "lojaId" TEXT NOT NULL,
    "id" BIGINT GENERATED ALWAYS AS IDENTITY,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "usuarioId" TEXT,
    "quem" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "alvoTipo" TEXT,
    "alvoId" TEXT,
    "alvoRotulo" TEXT,
    "detalhe" TEXT,
    "dados" JSONB NOT NULL DEFAULT '{}',
    "grave" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "historico_pkey" PRIMARY KEY ("lojaId", "id")
);
CREATE INDEX "historico_loja_data" ON "historico"("lojaId", "criadoEm" DESC);
CREATE INDEX "historico_alvo" ON "historico"("lojaId", "alvoTipo", "alvoId", "criadoEm" DESC);
ALTER TABLE "historico" ADD CONSTRAINT "historico_lojaId_fkey" FOREIGN KEY ("lojaId") REFERENCES "lojas"("id") ON DELETE CASCADE;

-- Checklist de entrada (migration 031)
ALTER TABLE "configuracoes" ADD COLUMN "checklist" JSONB;
CREATE TABLE IF NOT EXISTS public.checklists (
  "lojaId"      text        NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
  "osId"        text        NOT NULL,
  dados         jsonb       NOT NULL,   -- DadosChecklist (src/lib/checklist.ts)
  "feitoPor"    text        NOT NULL DEFAULT '',
  "feitoEm"     timestamptz NOT NULL DEFAULT now(),
  "alteradoPor" text,
  "alteradoEm"  timestamptz,
  CONSTRAINT checklists_pkey PRIMARY KEY ("lojaId", "osId"),
  CONSTRAINT checklists_os_fkey FOREIGN KEY ("lojaId", "osId")
    REFERENCES public.ordens_servico ("lojaId", id) ON DELETE CASCADE,
  CONSTRAINT checklists_dados_ok CHECK (jsonb_typeof(dados) = 'object' AND octet_length(dados::text) <= 20000)
);
-- A limpeza procura por data
CREATE INDEX IF NOT EXISTS checklists_feito_em ON public.checklists ("feitoEm");

