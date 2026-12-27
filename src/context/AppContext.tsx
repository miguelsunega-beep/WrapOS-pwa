import { createContext, useContext, type ReactNode } from 'react'
import { erroAoGravar } from '../lib/avisos'
import { supabase } from '../lib/supabase'
import { todayLocal } from '../lib/dateUtils'
import { CATEGORIA_TAXA_MAQUININHA, formatarPercentual, type RecebimentoCalculado } from '../lib/maquininha'
import { useClientesSupabase } from '../hooks/useClientesSupabase'
import { useVeiculosSupabase } from '../hooks/useVeiculosSupabase'
import { useOrdensServicoSupabase } from '../hooks/useOrdensServicoSupabase'
import { useProdutosSupabase } from '../hooks/useProdutosSupabase'
import { useLancamentosSupabase } from '../hooks/useLancamentosSupabase'
import { useAgendamentosSupabase } from '../hooks/useAgendamentosSupabase'
import { useInstaladoresSupabase } from '../hooks/useInstaladoresSupabase'
import { useGarantiasSupabase } from '../hooks/useGarantiasSupabase'
import { useServicosSupabase } from '../hooks/useServicosSupabase'
import { useMetasSupabase } from '../hooks/useMetasSupabase'
import { useConfiguracoesSupabase } from '../hooks/useConfiguracoesSupabase'
import { useMovimentacoesEstoqueSupabase, type FiltroMovimentacoesEstoque } from '../hooks/useMovimentacoesEstoqueSupabase'
import type {
  Cliente, Veiculo, OrdemServico, Servico, Agendamento, Instalador,
  LancamentoFinanceiro, Produto, Garantia, Meta, Configuracoes,
  StatusOS, StatusGarantia, StatusPagamento, MaterialUsado, MovimentacaoEstoque,
} from '../types'

/**
 * Compara os materiais de origem 'estoque' (ou 'retalho' já vinculado a um produtoId
 * real de inventário — ver Produto.isRetalho) entre a lista antiga e a nova de uma OS,
 * retornando o delta de quantidade por produto (positivo = precisa baixar do estoque,
 * negativo = precisa devolver ao estoque). Soma quantidades quando o mesmo produto
 * aparece em mais de uma linha. Retalho em texto livre (sem produtoId) nunca entra
 * aqui — continua sem baixar estoque, mesmo comportamento de sempre.
 */
function diffEstoqueDeltas(antigos: MaterialUsado[], novos: MaterialUsado[]): Map<string, number> {
  const somarPorProduto = (materiais: MaterialUsado[]) => {
    const mapa = new Map<string, number>()
    materiais.filter(m => (m.origem === 'estoque' || m.origem === 'retalho') && m.produtoId).forEach(m => {
      mapa.set(m.produtoId!, (mapa.get(m.produtoId!) ?? 0) + m.quantidade)
    })
    return mapa
  }
  const antigoPorProduto = somarPorProduto(antigos)
  const novoPorProduto   = somarPorProduto(novos)
  const deltas = new Map<string, number>()
  new Set([...antigoPorProduto.keys(), ...novoPorProduto.keys()]).forEach(produtoId => {
    const delta = (novoPorProduto.get(produtoId) ?? 0) - (antigoPorProduto.get(produtoId) ?? 0)
    if (delta !== 0) deltas.set(produtoId, delta)
  })
  return deltas
}

const uid = () => Math.random().toString(36).slice(2, 10)

function calcularPrazoMeses(nomesServicos: string[]): number {
  const all = nomesServicos.join(' ').toLowerCase()
  if (all.includes('ppf') || all.includes('película')) return 12
  if (all.includes('insulfilm')) return 24
  if (all.includes('polimento') || all.includes('higienização') || all.includes('higienizacao') ||
      all.includes('cerâmica') || all.includes('ceramica') || all.includes('coating')) return 3
  return 6
}

// ── Mock data (mantidos como referência do dado de demonstração original —
// ver CLAUDE.md, "Migração de entidades pro Supabase"; nenhuma das 11
// entidades usa mais isso como fallback de estado, mas alguns specs de e2e e
// os comentários de cada hook *Supabase.ts ainda referenciam essas listas
// pelo nome) ──────────────────────────────────────────────────

export const initialInstaladores: Instalador[] = [
  { id: 'i1', nome: 'Lucas Mota',     especialidades: ['PPF', 'Ceramic Coating'],        comissaoPadrao: 15, ativo: true },
  { id: 'i2', nome: 'Felipe Torres',  especialidades: ['Envelopamento', 'Chrome Delete'], comissaoPadrao: 12, ativo: true },
  { id: 'i3', nome: 'Matheus Vieira', especialidades: ['PPF Full Body', 'Insulfilm'],     comissaoPadrao: 13, ativo: true },
]

export const initialServicos: Servico[] = [
  { id: 's1', nome: 'PPF Parcial',         preco: 1800, tempEstimado: 8  },
  { id: 's2', nome: 'PPF Full',            preco: 4500, tempEstimado: 24 },
  { id: 's3', nome: 'Envelopamento Capô',  preco:  380, tempEstimado: 3  },
  { id: 's4', nome: 'Envelopamento Full',  preco: 3200, tempEstimado: 16 },
  { id: 's5', nome: 'Chrome Delete',       preco:  890, tempEstimado: 6  },
  { id: 's6', nome: 'Teto Preto',          preco:  320, tempEstimado: 2  },
  { id: 's7', nome: 'Insulfilm',           preco:  450, tempEstimado: 3  },
  { id: 's8', nome: 'Higienização',        preco:  180, tempEstimado: 2  },
]

export const initialClientes: Cliente[] = [
  { id: 'c1',  nome: 'Carlos Oliveira',  telefone: '(11) 98432-7651', email: 'carlos.oliveira@email.com',  cpf: '329.451.870-12', comoConheceu: 'Instagram', dataCadastro: '2024-02-10', totalGasto: 19600 },
  { id: 'c2',  nome: 'Rodrigo Mendes',   telefone: '(11) 97654-3210', email: 'rodrigo.mendes@email.com',   cpf: '581.234.920-88', comoConheceu: 'Indicação', dataCadastro: '2024-03-15', totalGasto: 12400 },
  { id: 'c3',  nome: 'Amanda Costa',     telefone: '(11) 96543-8821', email: 'amanda.costa@email.com',     cpf: '102.873.456-55', comoConheceu: 'Google',    dataCadastro: '2024-05-20', totalGasto:  3200 },
  { id: 'c4',  nome: 'Felipe Santos',    telefone: '(11) 99871-4432', email: 'felipe.santos@email.com',    cpf: '745.632.180-21', comoConheceu: 'Indicação', dataCadastro: '2023-11-08', totalGasto: 28700 },
  { id: 'c5',  nome: 'Thiago Lima',      telefone: '(11) 98123-5567', email: 'thiago.lima@email.com',      cpf: '398.211.674-09', comoConheceu: 'Instagram', dataCadastro: '2024-04-03', totalGasto:  5600 },
  { id: 'c6',  nome: 'Isabela Martins',  telefone: '(11) 97890-1123', email: 'isabela.martins@email.com',  cpf: '512.904.731-44', comoConheceu: 'Google',    dataCadastro: '2024-06-12', totalGasto:  8900 },
  { id: 'c7',  nome: 'Ricardo Fonseca',  telefone: '(11) 96321-9876', email: 'ricardo.fonseca@email.com',  cpf: '234.567.890-34', comoConheceu: 'Facebook',  dataCadastro: '2024-01-20', totalGasto: 16200 },
  { id: 'c8',  nome: 'Mariana Souza',    telefone: '(11) 99234-5678', email: 'mariana.souza@email.com',    cpf: '876.543.210-98', comoConheceu: 'Indicação', dataCadastro: '2024-07-05', totalGasto:  4500 },
  { id: 'c9',  nome: 'Bruno Ferreira',   telefone: '(11) 98765-4321', email: 'bruno.ferreira@email.com',   cpf: '456.789.012-56', comoConheceu: 'TikTok',    dataCadastro: '2024-08-15', totalGasto:  1800 },
  { id: 'c10', nome: 'Gabriela Alves',   telefone: '(11) 97456-7890', email: 'gabriela.alves@email.com',   cpf: '678.901.234-78', comoConheceu: 'Instagram', dataCadastro: '2024-09-22', totalGasto:  3200 },
]

export const initialVeiculos: Veiculo[] = [
  { id: 'v1',  clienteId: 'c1',  marca: 'Audi',          modelo: 'Q5',                  ano: 2023, cor: 'Branco',    placa: 'GHT-3A21' },
  { id: 'v2',  clienteId: 'c2',  marca: 'BMW',           modelo: 'M3',                  ano: 2022, cor: 'Azul',      placa: 'PKZ-9D43' },
  { id: 'v3',  clienteId: 'c3',  marca: 'Land Rover',    modelo: 'Range Rover Evoque',  ano: 2024, cor: 'Cinza',     placa: 'MVB-2F67' },
  { id: 'v4',  clienteId: 'c4',  marca: 'Porsche',       modelo: '911 Carrera',         ano: 2023, cor: 'Amarelo',   placa: 'RLN-7E52' },
  { id: 'v5',  clienteId: 'c5',  marca: 'Mercedes-Benz', modelo: 'GLE 400d',            ano: 2024, cor: 'Preto',     placa: 'CBK-1H89' },
  { id: 'v6',  clienteId: 'c6',  marca: 'Jeep',          modelo: 'Wrangler Rubicon',    ano: 2023, cor: 'Verde',     placa: 'SDF-4J01' },
  { id: 'v7',  clienteId: 'c7',  marca: 'Tesla',         modelo: 'Model 3 Performance', ano: 2023, cor: 'Vermelho',  placa: 'WQP-6K33' },
  { id: 'v8',  clienteId: 'c8',  marca: 'Toyota',        modelo: 'Corolla Cross',       ano: 2022, cor: 'Branco',    placa: 'MTP-5L77' },
  { id: 'v9',  clienteId: 'c9',  marca: 'Honda',         modelo: 'Civic',               ano: 2023, cor: 'Preto',     placa: 'FKR-2M44' },
  { id: 'v10', clienteId: 'c10', marca: 'Volkswagen',    modelo: 'Golf GTI',            ano: 2022, cor: 'Cinza',     placa: 'NJX-8P92' },
]

export const initialOrdens: OrdemServico[] = [
  // em_andamento
  {
    id: 'os1', numero: 1087, clienteId: 'c1', veiculoId: 'v1',
    servicos: [{ servicoId: 's2', nome: 'PPF Full', preco: 4500 }],
    valorTotal: 4500, formaPagamento: 'Cartão de Crédito', instaladorId: 'i1',
    box: 1, comissao: 675, observacoes: 'Cliente VIP - Prioridade',
    status: 'em_andamento', dataCriacao: '2025-05-09',
  },
  {
    id: 'os2', numero: 1086, clienteId: 'c2', veiculoId: 'v2',
    servicos: [{ servicoId: 's4', nome: 'Envelopamento Full', preco: 3200 }],
    valorTotal: 3200, formaPagamento: 'PIX', instaladorId: 'i2',
    box: 2, comissao: 384, observacoes: '',
    status: 'em_andamento', dataCriacao: '2025-05-08',
  },
  {
    id: 'os3', numero: 1085, clienteId: 'c4', veiculoId: 'v4',
    servicos: [{ servicoId: 's2', nome: 'PPF Full', preco: 4500 }, { servicoId: 's5', nome: 'Chrome Delete', preco: 890 }],
    valorTotal: 5390, formaPagamento: 'Transferência', instaladorId: 'i3',
    box: 3, comissao: 700.7, observacoes: 'Porsche - cuidado redobrado',
    status: 'em_andamento', dataCriacao: '2025-05-05',
  },
  {
    id: 'os4', numero: 1084, clienteId: 'c5', veiculoId: 'v5',
    servicos: [{ servicoId: 's4', nome: 'Envelopamento Full', preco: 3200 }, { servicoId: 's6', nome: 'Teto Preto', preco: 320 }],
    valorTotal: 3520, formaPagamento: 'Cartão de Crédito', instaladorId: 'i2',
    box: 2, comissao: 422.4, observacoes: '',
    status: 'em_andamento', dataCriacao: '2025-05-04',
  },
  // aguardando_material
  {
    id: 'os5', numero: 1083, clienteId: 'c7', veiculoId: 'v7',
    servicos: [{ servicoId: 's2', nome: 'PPF Full', preco: 4500 }],
    valorTotal: 4500, formaPagamento: 'PIX', instaladorId: 'i1',
    box: 1, comissao: 675, observacoes: 'Aguardando rolo PPF Xpel',
    status: 'aguardando_material', dataCriacao: '2025-04-30',
  },
  {
    id: 'os6', numero: 1082, clienteId: 'c8', veiculoId: 'v8',
    servicos: [{ servicoId: 's1', nome: 'PPF Parcial', preco: 1800 }],
    valorTotal: 1800, formaPagamento: 'PIX', instaladorId: 'i3',
    box: 4, comissao: 234, observacoes: '',
    status: 'aguardando_material', dataCriacao: '2025-05-02',
  },
  // aguardando_aprovacao
  {
    id: 'os7', numero: 1081, clienteId: 'c3', veiculoId: 'v3',
    servicos: [{ servicoId: 's4', nome: 'Envelopamento Full', preco: 3200 }],
    valorTotal: 3200, formaPagamento: 'A definir', instaladorId: 'i2',
    box: 5, comissao: 384, observacoes: 'Cliente avaliando orçamento',
    status: 'aguardando_aprovacao', dataCriacao: '2025-05-07',
  },
  {
    id: 'os8', numero: 1080, clienteId: 'c9', veiculoId: 'v9',
    servicos: [{ servicoId: 's7', nome: 'Insulfilm', preco: 450 }, { servicoId: 's5', nome: 'Chrome Delete', preco: 890 }],
    valorTotal: 1340, formaPagamento: 'A definir', instaladorId: 'i2',
    box: 6, comissao: 160.8, observacoes: '',
    status: 'aguardando_aprovacao', dataCriacao: '2025-05-06',
  },
  // concluido
  {
    id: 'os9', numero: 1079, clienteId: 'c6', veiculoId: 'v6',
    servicos: [{ servicoId: 's4', nome: 'Envelopamento Full', preco: 3200 }],
    valorTotal: 3200, formaPagamento: 'Cartão de Débito', instaladorId: 'i3',
    box: 3, comissao: 416, observacoes: '',
    status: 'concluido', dataCriacao: '2025-05-02', dataFinalizacao: '2025-05-08',
  },
  {
    id: 'os10', numero: 1078, clienteId: 'c1', veiculoId: 'v1',
    servicos: [{ servicoId: 's5', nome: 'Chrome Delete', preco: 890 }],
    valorTotal: 890, formaPagamento: 'PIX', instaladorId: 'i1',
    box: 1, comissao: 133.5, observacoes: '',
    status: 'concluido', dataCriacao: '2025-04-25', dataFinalizacao: '2025-04-26',
  },
  {
    id: 'os11', numero: 1077, clienteId: 'c4', veiculoId: 'v4',
    servicos: [{ servicoId: 's1', nome: 'PPF Parcial', preco: 1800 }],
    valorTotal: 1800, formaPagamento: 'Cartão de Crédito', instaladorId: 'i3',
    box: 2, comissao: 234, observacoes: '',
    status: 'concluido', dataCriacao: '2025-04-20', dataFinalizacao: '2025-04-22',
  },
  {
    id: 'os12', numero: 1076, clienteId: 'c10', veiculoId: 'v10',
    servicos: [{ servicoId: 's3', nome: 'Envelopamento Capô', preco: 380 }, { servicoId: 's6', nome: 'Teto Preto', preco: 320 }],
    valorTotal: 700, formaPagamento: 'PIX', instaladorId: 'i2',
    box: 4, comissao: 84, observacoes: '',
    status: 'concluido', dataCriacao: '2025-04-28', dataFinalizacao: '2025-04-29',
  },
  {
    id: 'os13', numero: 1075, clienteId: 'c2', veiculoId: 'v2',
    servicos: [{ servicoId: 's8', nome: 'Higienização', preco: 180 }],
    valorTotal: 180, formaPagamento: 'PIX', instaladorId: 'i1',
    box: 5, comissao: 27, observacoes: '',
    status: 'concluido', dataCriacao: '2025-04-15', dataFinalizacao: '2025-04-15',
  },
  // cancelado
  {
    id: 'os14', numero: 1074, clienteId: 'c7', veiculoId: 'v7',
    servicos: [{ servicoId: 's2', nome: 'PPF Full', preco: 4500 }],
    valorTotal: 4500, formaPagamento: 'A definir', instaladorId: 'i1',
    box: 1, comissao: 0, observacoes: 'Cliente desistiu - mudou de cidade',
    status: 'cancelado', dataCriacao: '2025-04-10',
  },
  {
    id: 'os15', numero: 1073, clienteId: 'c5', veiculoId: 'v5',
    servicos: [{ servicoId: 's7', nome: 'Insulfilm', preco: 450 }],
    valorTotal: 450, formaPagamento: 'A definir', instaladorId: 'i2',
    box: 3, comissao: 0, observacoes: 'Veículo vendido pelo cliente',
    status: 'cancelado', dataCriacao: '2025-04-08',
  },
]

export const initialAgendamentos: Agendamento[] = [
  { id: 'ag1', clienteId: 'c1',  veiculoId: 'v1',  servicoId: 's2', instaladorId: 'i1', box: 1, data: '2025-05-12', horario: '08:00', duracao: 24, status: 'confirmado' },
  { id: 'ag2', clienteId: 'c3',  veiculoId: 'v3',  servicoId: 's4', instaladorId: 'i2', box: 2, data: '2025-05-13', horario: '09:00', duracao: 16, status: 'agendado'   },
  { id: 'ag3', clienteId: 'c8',  veiculoId: 'v8',  servicoId: 's7', instaladorId: 'i3', box: 3, data: '2025-05-14', horario: '10:00', duracao:  3, status: 'agendado'   },
  { id: 'ag4', clienteId: 'c9',  veiculoId: 'v9',  servicoId: 's5', instaladorId: 'i2', box: 4, data: '2025-05-15', horario: '08:00', duracao:  6, status: 'agendado'   },
  { id: 'ag5', clienteId: 'c10', veiculoId: 'v10', servicoId: 's3', instaladorId: 'i1', box: 5, data: '2025-05-16', horario: '11:00', duracao:  3, status: 'agendado'   },
]

export const initialLancamentos: LancamentoFinanceiro[] = [
  { id: 'l1',  tipo: 'entrada', categoria: 'OS',           descricao: 'OS #1079 - Envelopamento Full - Isabela Martins',  valor: 3200, data: '2025-05-08', formaPagamento: 'Cartão de Débito', osId: 'os9'  },
  { id: 'l2',  tipo: 'entrada', categoria: 'OS',           descricao: 'OS #1078 - Chrome Delete - Carlos Oliveira',       valor:  890, data: '2025-04-26', formaPagamento: 'PIX',              osId: 'os10' },
  { id: 'l3',  tipo: 'entrada', categoria: 'OS',           descricao: 'OS #1077 - PPF Parcial - Felipe Santos',           valor: 1800, data: '2025-04-22', formaPagamento: 'Cartão de Crédito',osId: 'os11' },
  { id: 'l4',  tipo: 'entrada', categoria: 'OS',           descricao: 'OS #1076 - Capô + Teto Preto - Gabriela Alves',   valor:  700, data: '2025-04-29', formaPagamento: 'PIX',              osId: 'os12' },
  { id: 'l5',  tipo: 'entrada', categoria: 'OS',           descricao: 'OS #1075 - Higienização - Rodrigo Mendes',         valor:  180, data: '2025-04-15', formaPagamento: 'PIX',              osId: 'os13' },
  { id: 'l6',  tipo: 'entrada', categoria: 'Adiantamento', descricao: 'Adiantamento OS #1087 - Carlos Oliveira',          valor: 2000, data: '2025-05-09', formaPagamento: 'PIX'                          },
  { id: 'l7',  tipo: 'entrada', categoria: 'Adiantamento', descricao: 'Adiantamento OS #1083 - Ricardo Fonseca',          valor: 1500, data: '2025-04-30', formaPagamento: 'Cartão de Crédito'            },
  { id: 'l8',  tipo: 'entrada', categoria: 'Outros',       descricao: 'Venda de material sobressalente',                  valor:  340, data: '2025-05-03', formaPagamento: 'PIX'                          },
  { id: 'l9',  tipo: 'entrada', categoria: 'Adiantamento', descricao: 'Adiantamento OS #1085 - Felipe Santos',            valor: 2500, data: '2025-05-05', formaPagamento: 'Transferência'               },
  { id: 'l10', tipo: 'entrada', categoria: 'Adiantamento', descricao: 'Adiantamento OS #1086 - Rodrigo Mendes',           valor: 1600, data: '2025-05-08', formaPagamento: 'PIX'                          },
  { id: 'l11', tipo: 'saida',   categoria: 'Estoque',      descricao: 'Compra 3 rolos PPF Xpel Ultimate Plus',            valor: 5550, data: '2025-05-01', formaPagamento: 'Boleto'                       },
  { id: 'l12', tipo: 'saida',   categoria: 'Folha',        descricao: 'Comissão Lucas Mota — Abril/2025',                 valor: 2100, data: '2025-05-05', formaPagamento: 'Transferência'               },
  { id: 'l13', tipo: 'saida',   categoria: 'Folha',        descricao: 'Comissão Felipe Torres — Abril/2025',              valor: 1650, data: '2025-05-05', formaPagamento: 'Transferência'               },
  { id: 'l14', tipo: 'saida',   categoria: 'Folha',        descricao: 'Comissão Matheus Vieira — Abril/2025',             valor: 1430, data: '2025-05-05', formaPagamento: 'Transferência'               },
  { id: 'l15', tipo: 'saida',   categoria: 'Aluguel',      descricao: 'Aluguel oficina — Maio/2025',                      valor: 4500, data: '2025-05-01', formaPagamento: 'Boleto'                       },
  { id: 'l16', tipo: 'saida',   categoria: 'Estoque',      descricao: 'Compra vinil Oracal 970 — 5 rolos',                valor: 1700, data: '2025-05-03', formaPagamento: 'PIX'                          },
  { id: 'l17', tipo: 'saida',   categoria: 'Marketing',    descricao: 'Impulsionamento Instagram — Maio',                 valor:  800, data: '2025-05-02', formaPagamento: 'Cartão de Crédito'            },
  { id: 'l18', tipo: 'saida',   categoria: 'Utilities',    descricao: 'Conta de energia elétrica — Abril',                valor:  680, data: '2025-05-04', formaPagamento: 'Débito automático'            },
  { id: 'l19', tipo: 'saida',   categoria: 'Manutenção',   descricao: 'Reparo ar condicionado da oficina',                valor:  450, data: '2025-05-07', formaPagamento: 'PIX'                          },
  { id: 'l20', tipo: 'saida',   categoria: 'Estoque',      descricao: 'Compra Ceramic Pro 9H — 5 frascos',                valor: 3400, data: '2025-05-06', formaPagamento: 'Boleto'                       },
]

// tipoControle/quantidadeOriginal/isRetalho seguem a mesma regra do backfill da migration
// 014 (categoria PPF/Envelopamento → 'bobina', quantidadeOriginal = quantidade) — esta
// lista é só referência do dado de demonstração original (ver comentário acima do bloco de
// mock data), não é lida como estado real por nenhuma entidade, mas precisa tipar como
// Produto mesmo assim.
export const initialProdutos: Produto[] = [
  { id: 'p1', nome: 'Filme PPF Xpel Ultimate Plus',  sku: 'XPEL-ULT-60',    categoria: 'PPF',          fornecedor: 'Xpel Brasil',         quantidade:  2, minimo:  5, unidade: 'rolo',    valorUnitario: 1850, tipoControle: 'bobina',  quantidadeOriginal: 2,  isRetalho: false },
  { id: 'p2', nome: 'Filme PPF Llumar Platinum',     sku: 'LLUM-PLT-60',    categoria: 'PPF',          fornecedor: 'Llumar',              quantidade:  7, minimo:  4, unidade: 'rolo',    valorUnitario: 1420, tipoControle: 'bobina',  quantidadeOriginal: 7,  isRetalho: false },
  { id: 'p3', nome: 'Vinil Oracal 970 Preto Fosco',  sku: 'ORACAL-970-070', categoria: 'Envelopamento', fornecedor: 'Oracal Distribuidora', quantidade: 12, minimo:  3, unidade: 'rolo',    valorUnitario:  340, tipoControle: 'bobina',  quantidadeOriginal: 12, isRetalho: false },
  { id: 'p4', nome: 'Primer de Adesão 3M 94',        sku: '3M-94-100ML',    categoria: 'Acessórios',   fornecedor: '3M Brasil',           quantidade:  1, minimo:  4, unidade: 'unidade', valorUnitario:   89, tipoControle: 'unidade', isRetalho: false },
  { id: 'p5', nome: 'Ceramic Pro 9H (30ml)',          sku: 'CP-9H-30',       categoria: 'Cerâmica',     fornecedor: 'Ceramic Pro Brasil',  quantidade:  6, minimo:  3, unidade: 'frasco',  valorUnitario:  680, tipoControle: 'unidade', isRetalho: false },
  { id: 'p6', nome: 'Espátula de Plástico 15cm',     sku: 'ESP-PLAS-15',    categoria: 'Ferramentas',  fornecedor: 'Tools Auto',          quantidade: 24, minimo: 10, unidade: 'unidade', valorUnitario:   12, tipoControle: 'unidade', isRetalho: false },
]

export const initialGarantias: Garantia[] = [
  { id: 'g1', osId: 'os9',  clienteId: 'c6',  veiculoId: 'v6',  servico: 'Envelopamento Full',             produto: 'Vinil Oracal 970 Verde Militar', dataInicio: '2025-05-08', dataFim: '2026-05-08', status: 'ativa'    },
  { id: 'g2', osId: 'os10', clienteId: 'c1',  veiculoId: 'v1',  servico: 'Chrome Delete',                  produto: 'Vinil Oracal 970 Preto Fosco',   dataInicio: '2025-04-26', dataFim: '2026-04-26', status: 'ativa'    },
  { id: 'g3', osId: 'os11', clienteId: 'c4',  veiculoId: 'v4',  servico: 'PPF Parcial',                    produto: 'Filme PPF Xpel Ultimate Plus',   dataInicio: '2025-04-22', dataFim: '2030-04-22', status: 'ativa'    },
  { id: 'g4', osId: 'os12', clienteId: 'c10', veiculoId: 'v10', servico: 'Envelopamento Capô + Teto Preto', produto: 'Vinil Oracal 970 Preto Fosco',  dataInicio: '2025-04-29', dataFim: '2026-04-29', status: 'ativa'    },
  { id: 'g5', osId: 'os9',  clienteId: 'c6',  veiculoId: 'v6',  servico: 'Envelopamento Full',             produto: 'Vinil Oracal 970 Verde Militar', dataInicio: '2024-10-01', dataFim: '2025-10-01', status: 'acionada' },
  { id: 'g6', osId: 'os13', clienteId: 'c2',  veiculoId: 'v2',  servico: 'PPF Parcial',                    produto: 'Filme PPF Llumar Platinum',      dataInicio: '2023-11-15', dataFim: '2024-11-15', status: 'expirada' },
]

export const initialMeta: Meta = {
  id: 'm1',
  mes: 5,
  ano: 2025,
  faturamento: 40000,
  numeroOS: 30,
  ticketMedio: 6500,
  novosClientes: 15,
}

export const initialConfiguracoes: Configuracoes = {
  nomeLoja: 'WrapOS Studio',
  cidade: 'São Paulo',
  telefone: '(11) 3456-7890',
  email: 'contato@wrapos.com.br',
  corPrimaria: '#E94560',
  numeroBoxes: 6,
  comissaoPadrao: 12,
  notifEstoque:  true,
  notifGarantia: true,
  notifPosVenda: true,
}

// ── Context types ──────────────────────────────────────────────

interface AppContextType {
  clientes: Cliente[]
  veiculos: Veiculo[]
  ordens: OrdemServico[]
  agendamentos: Agendamento[]
  instaladores: Instalador[]
  servicos: Servico[]
  lancamentos: LancamentoFinanceiro[]
  produtos: Produto[]
  garantias: Garantia[]
  meta: Meta
  configuracoes: Configuracoes

  // Clientes
  adicionarCliente: (c: Omit<Cliente, 'id'>) => string
  /** Versão awaited de adicionarCliente — só resolve depois do insert confirmado no Supabase. Ver Check-in Rápido. */
  adicionarClienteSequencial: (c: Omit<Cliente, 'id'>) => Promise<string>
  editarCliente: (id: string, c: Partial<Omit<Cliente, 'id'>>) => void
  /** Exclui de fato se o cliente não tiver OS vinculada; senão, apenas inativa. */
  deletarCliente: (id: string) => 'excluido' | 'inativado'
  reativarCliente: (id: string) => void

  // Veículos
  adicionarVeiculo: (v: Omit<Veiculo, 'id'>) => string
  /** Versão awaited de adicionarVeiculo — só resolve depois do insert confirmado no Supabase. Ver Check-in Rápido. */
  adicionarVeiculoSequencial: (v: Omit<Veiculo, 'id'>) => Promise<string>
  editarVeiculo: (id: string, v: Partial<Omit<Veiculo, 'id'>>) => void
  deletarVeiculo: (id: string) => void

  // Ordens de Serviço
  adicionarOS: (os: Omit<OrdemServico, 'id' | 'numero' | 'dataCriacao'>) => number
  /** Versão awaited de adicionarOS — só resolve depois do insert confirmado no Supabase. Ver Check-in Rápido. */
  adicionarOSSequencial: (os: Omit<OrdemServico, 'id' | 'numero' | 'dataCriacao'>) => Promise<number>
  editarOS: (id: string, os: Partial<Omit<OrdemServico, 'id'>>) => void
  deletarOS: (id: string) => void
  mudarStatusOS: (id: string, status: StatusOS) => void
  /** Persiste os materiais usados de uma OS, ajustando o estoque pela diferença (delta) em relação aos materiais anteriores. */
  salvarMateriaisOS: (osId: string, novosMateriais: MaterialUsado[]) => void

  // Agendamentos
  adicionarAgendamento: (a: Omit<Agendamento, 'id'>) => void
  editarAgendamento: (id: string, a: Partial<Omit<Agendamento, 'id'>>) => void
  deletarAgendamento: (id: string) => void

  // Instaladores
  adicionarInstalador: (i: Omit<Instalador, 'id'>) => void
  editarInstalador: (id: string, i: Partial<Omit<Instalador, 'id'>>) => void
  deletarInstalador: (id: string) => void

  // Serviços
  adicionarServico: (s: Omit<Servico, 'id'>) => void
  editarServico: (id: string, s: Partial<Omit<Servico, 'id'>>) => void
  deletarServico: (id: string) => void

  // Produtos / Estoque
  adicionarProduto: (p: Omit<Produto, 'id'>) => void
  editarProduto: (id: string, p: Partial<Omit<Produto, 'id'>>) => void
  deletarProduto: (id: string) => void
  registrarEntradaEstoque: (id: string, qtd: number) => void
  baixarEstoque: (id: string, qtd: number, motivo?: string) => void
  /** Busca sob demanda em movimentacoes_estoque — nunca pré-carregado (ver useMovimentacoesEstoqueSupabase.ts). */
  buscarMovimentacoesEstoque: (filtro: FiltroMovimentacoesEstoque) => Promise<MovimentacaoEstoque[]>
  /**
   * Usuário logado (id + nome) — só pra exibição de "quem fez" no histórico de
   * movimentação. Resolve o nome apenas do PRÓPRIO usuário (RLS de `usuarios`
   * restringe SELECT à própria linha — ver supabase/policies.sql,
   * usuarios_por_loja); a tela de Histórico usa isso pra reconhecer os
   * próprios movimentos e cai num rótulo genérico pra usuarioId de outra
   * pessoa (hoje raro: cada loja em produção tem 1 usuário só).
   */
  usuarioId: string
  usuarioNome: string

  // Lançamentos Financeiros
  adicionarLancamento: (l: Omit<LancamentoFinanceiro, 'id'>) => void
  deletarLancamento: (id: string) => void

  // Garantias
  adicionarGarantia: (g: Omit<Garantia, 'id'>) => void
  editarGarantia: (id: string, g: Partial<Omit<Garantia, 'id'>>) => void
  deletarGarantia: (id: string) => void
  registrarAcionamento: (id: string) => void

  // Eventos centrais de OS
  /** `recebimento`: valor cobrado e taxa da maquininha (src/lib/maquininha.ts); sem ele, entra o valor da OS e nenhuma taxa. */
  concluirOS: (id: string, materiaisUsados?: MaterialUsado[], pago?: boolean, formaPagamentoRecebida?: string, recebimento?: RecebimentoCalculado) => { created: string[] }
  registrarPagamentoOS: (id: string, formaPagamentoRecebida?: string, recebimento?: RecebimentoCalculado) => void
  cancelarOS: (id: string) => void
  entregarVeiculo: (id: string) => void

  // Meta & Configurações
  atualizarMeta: (m: Partial<Omit<Meta, 'id'>>) => void
  atualizarConfiguracoes: (c: Partial<Configuracoes>) => void
}

// ── Context ────────────────────────────────────────────────────

const AppContext = createContext<AppContextType | null>(null)

/**
 * `usuarioId` (novo — ver migration 019/movimentacoes_estoque): vem de
 * usuario.id em App.tsx (a linha resolvida da tabela `usuarios`, já
 * garantida pelo ProtectedRoute antes deste componente montar). Usado só
 * pra registrar quem fez um ajuste manual de estoque ou um consumo de
 * material em OS — não afeta nenhuma outra entidade.
 */
/**
 * Saída "Taxa da maquininha" que acompanha a receita da OS (gravada na mesma
 * transação — concluir_os_atomica/registrar_pagamento_os_atomica, migration 027).
 * Null quando não houve taxa (dinheiro, Pix sem taxa, loja sem maquininha configurada).
 */
function lancamentoDaTaxa(
  r: RecebimentoCalculado | undefined, numeroOS: number, osId: string, data: string, forma: string,
): LancamentoFinanceiro | null {
  if (!r || r.taxa <= 0) return null
  return {
    id: uid(), tipo: 'saida', categoria: CATEGORIA_TAXA_MAQUININHA,
    descricao: `Taxa da maquininha — OS #${numeroOS} (${r.rotulo}, ${formatarPercentual(r.percentual)})`,
    valor: r.taxa, data, formaPagamento: forma, osId,
  }
}

export function AppProvider({ children, usuarioId, usuarioNome }: { children: ReactNode; usuarioId: string; usuarioNome: string }) {
  // clientes: primeira entidade migrada de localStorage pro Supabase — ver
  // useClientesSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const lojaIdAtual = sessionStorage.getItem('wrapos_perfil_ativo') ?? '_'
  const {
    clientes,
    adicionarCliente: inserirClienteCloud,
    adicionarClienteSequencial: inserirClienteSequencialCloud,
    editarCliente:    atualizarClienteCloud,
    removerCliente:   removerClienteCloud,
    aplicarPatchLocal: aplicarPatchLocalCliente,
  } = useClientesSupabase(lojaIdAtual)

  // veiculos: segunda entidade migrada de localStorage pro Supabase — ver
  // useVeiculosSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const {
    veiculos,
    adicionarVeiculo: inserirVeiculoCloud,
    adicionarVeiculoSequencial: inserirVeiculoSequencialCloud,
    editarVeiculo:    atualizarVeiculoCloud,
    removerVeiculo:   removerVeiculoCloud,
  } = useVeiculosSupabase(lojaIdAtual)

  // ordens: terceira entidade migrada de localStorage pro Supabase — ver
  // useOrdensServicoSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const {
    ordens,
    adicionarOrdemServico: inserirOSCloud,
    adicionarOrdemServicoSequencial: inserirOSSequencialCloud,
    editarOrdemServico:    atualizarOSCloud,
    removerOrdemServico:   removerOSCloud,
    aplicarPatchLocal:     aplicarPatchLocalOS,
  } = useOrdensServicoSupabase(lojaIdAtual)

  // produtos: quarta entidade migrada de localStorage pro Supabase — ver
  // useProdutosSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const {
    produtos,
    adicionarProduto: inserirProdutoCloud,
    editarProduto:    atualizarProdutoCloud,
    registrarEntradaEstoque: registrarEntradaEstoqueCloud,
    baixarEstoque:           baixarEstoqueCloud,
    removerProduto:          removerProdutoCloud,
    aplicarDeltasLocal:      aplicarDeltasLocalProdutos,
  } = useProdutosSupabase(lojaIdAtual, usuarioId)

  // movimentacoes_estoque: histórico append-only de Produto.quantidade (ver
  // migration 019 e useMovimentacoesEstoqueSupabase.ts) — só busca sob
  // demanda, nunca pré-carrega (tabela só cresce, sem paginação hoje).
  const { buscarMovimentacoes: buscarMovimentacoesEstoque } = useMovimentacoesEstoqueSupabase(lojaIdAtual)

  // lancamentos: quinta entidade migrada de localStorage pro Supabase — ver
  // useLancamentosSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const {
    lancamentos,
    adicionarLancamento: inserirLancamentoCloud,
    removerLancamento:   removerLancamentoCloud,
    adicionarLancamentoLocal,
    removerLancamentoLocal,
  } = useLancamentosSupabase(lojaIdAtual)

  // agendamentos: sexta entidade migrada de localStorage pro Supabase — ver
  // useAgendamentosSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const {
    agendamentos,
    adicionarAgendamento: inserirAgendamentoCloud,
    editarAgendamento:    atualizarAgendamentoCloud,
    removerAgendamento:   removerAgendamentoCloud,
    aplicarPatchLocal:    aplicarPatchLocalAgendamento,
  } = useAgendamentosSupabase(lojaIdAtual)

  // instaladores: sétima entidade migrada de localStorage pro Supabase — ver
  // useInstaladoresSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const {
    instaladores,
    adicionarInstalador: inserirInstaladorCloud,
    editarInstalador:    atualizarInstaladorCloud,
    removerInstalador:   removerInstaladorCloud,
  } = useInstaladoresSupabase(lojaIdAtual)

  // garantias: oitava entidade migrada de localStorage pro Supabase — ver
  // useGarantiasSupabase.ts e CLAUDE.md ("Migração de entidades pro Supabase").
  const {
    garantias,
    adicionarGarantia: inserirGarantiaCloud,
    editarGarantia:    atualizarGarantiaCloud,
    removerGarantia:   removerGarantiaCloud,
    adicionarGarantiaLocal,
    removerGarantiaLocal,
  } = useGarantiasSupabase(lojaIdAtual)

  // meta: nona entidade migrada de localStorage pro Supabase — objeto
  // singleton (não lista), ver useMetasSupabase.ts e CLAUDE.md.
  const {
    meta,
    atualizarMeta: atualizarMetaCloud,
  } = useMetasSupabase(lojaIdAtual)

  // configuracoes: décima entidade migrada de localStorage pro Supabase —
  // objeto singleton (não lista), ver useConfiguracoesSupabase.ts e CLAUDE.md.
  const { configuracoes, atualizarConfiguracoes: atualizarConfiguracoesCloud } = useConfiguracoesSupabase(lojaIdAtual)

  // servicos: décima primeira e última entidade migrada de localStorage pro
  // Supabase nesta fase — ver useServicosSupabase.ts e CLAUDE.md.
  const {
    servicos,
    adicionarServico: inserirServicoCloud,
    editarServico:    atualizarServicoCloud,
    removerServico:   removerServicoCloud,
  } = useServicosSupabase(lojaIdAtual)

  // ── Clientes (Supabase — ver useClientesSupabase.ts) ──────────
  const adicionarCliente = inserirClienteCloud
  const adicionarClienteSequencial = inserirClienteSequencialCloud
  const editarCliente    = atualizarClienteCloud

  const deletarCliente = (id: string): 'excluido' | 'inativado' => {
    const temOSVinculada = ordens.some(o => o.clienteId === id)
    const temAgendamentoVinculado = agendamentos.some(a => a.clienteId === id)
    if (temOSVinculada || temAgendamentoVinculado) {
      atualizarClienteCloud(id, { status: 'inativo' })
      return 'inativado'
    }
    garantias.filter(g => g.clienteId === id).forEach(g => removerGarantiaCloud(g.id))
    removerClienteCloud(id)
    return 'excluido'
  }

  const reativarCliente = (id: string) =>
    atualizarClienteCloud(id, { status: 'ativo' })

  // ── Veículos (Supabase — ver useVeiculosSupabase.ts) ──────────
  const adicionarVeiculo = inserirVeiculoCloud
  const adicionarVeiculoSequencial = inserirVeiculoSequencialCloud
  const editarVeiculo    = atualizarVeiculoCloud
  const deletarVeiculo   = removerVeiculoCloud

  // ── Ordens de Serviço (Supabase — ver useOrdensServicoSupabase.ts) ──
  const adicionarOS = (os: Omit<OrdemServico, 'id' | 'numero' | 'dataCriacao'>): number =>
    inserirOSCloud({ ...os, dataCriacao: todayLocal() })

  /** Versão awaited de adicionarOS — ver "Check-in Rápido" (ordem cliente→veículo→OS estritamente sequencial). */
  const adicionarOSSequencial = (os: Omit<OrdemServico, 'id' | 'numero' | 'dataCriacao'>): Promise<number> =>
    inserirOSSequencialCloud({ ...os, dataCriacao: todayLocal() })

  const editarOS = (id: string, os: Partial<Omit<OrdemServico, 'id'>>) =>
    atualizarOSCloud(id, os)

  /**
   * Versão atômica de salvarMateriaisOS — mesmo motivo e mesmo padrão de
   * concluirOS/registrarPagamentoOS (ver comentários acima): materiais da OS
   * + baixa/devolução de estoque por produto + histórico em
   * movimentacoes_estoque (origem='os_materiais', migration 019) gravados
   * numa única transação via supabase.rpc('salvar_materiais_os_atomica', ...)
   * (migration 012), em vez de 1 chamada por produto alterado + 1 pra OS,
   * todas independentes. `movimentacaoId` gerado aqui (mesmo uid() de
   * sempre) porque nenhuma RPC deste projeto gera id no banco — ver
   * comentário na migration. Estado local aplicado otimisticamente primeiro,
   * revertido se a RPC falhar — já que, nesse caso, nada foi persistido no
   * banco.
   */
  const salvarMateriaisOS = (osId: string, novosMateriais: MaterialUsado[]) => {
    const os = ordens.find(x => x.id === osId)
    if (!os) return

    const materiaisAnteriores = os.materiaisUsados ?? []
    const deltas = diffEstoqueDeltas(materiaisAnteriores, novosMateriais)
    const estoqueDeltas = Array.from(deltas, ([produtoId, delta]) => ({ produtoId, delta, movimentacaoId: uid() }))

    aplicarPatchLocalOS(osId, { materiaisUsados: novosMateriais })
    if (estoqueDeltas.length) aplicarDeltasLocalProdutos(estoqueDeltas)

    supabase.rpc('salvar_materiais_os_atomica', {
      p_os_id: osId,
      p_loja_id: lojaIdAtual,
      p_materiais_usados: novosMateriais,
      p_estoque_deltas: estoqueDeltas,
      p_usuario_id: usuarioId,
    }).then(({ error }) => {
      if (!error) return

      // Nada foi persistido (a função é transacional) — desfaz tudo do estado local.
      aplicarPatchLocalOS(osId, { materiaisUsados: materiaisAnteriores })
      if (estoqueDeltas.length) {
        aplicarDeltasLocalProdutos(estoqueDeltas.map(d => ({ produtoId: d.produtoId, delta: -d.delta })))
      }
      erroAoGravar('Não foi possível salvar os materiais. Nenhuma alteração foi salva.')
    })
  }

  const deletarOS = (id: string) => removerOSCloud(id)

  const mudarStatusOS = (id: string, status: StatusOS) => {
    if (status === 'concluido' || status === 'cancelado') return
    atualizarOSCloud(id, { status })
  }

  // ── Agendamentos (Supabase — ver useAgendamentosSupabase.ts) ──
  const adicionarAgendamento = inserirAgendamentoCloud
  const editarAgendamento    = atualizarAgendamentoCloud
  const deletarAgendamento   = removerAgendamentoCloud

  // ── Instaladores (Supabase — ver useInstaladoresSupabase.ts) ──
  const adicionarInstalador = inserirInstaladorCloud
  const editarInstalador    = atualizarInstaladorCloud
  const deletarInstalador   = removerInstaladorCloud

  // ── Serviços (Supabase — ver useServicosSupabase.ts) ──────────
  const adicionarServico = inserirServicoCloud
  const editarServico    = atualizarServicoCloud
  const deletarServico   = removerServicoCloud

  // ── Produtos / Estoque (Supabase — ver useProdutosSupabase.ts) ─
  const adicionarProduto           = inserirProdutoCloud
  const editarProduto              = atualizarProdutoCloud
  const registrarEntradaEstoque    = registrarEntradaEstoqueCloud
  const baixarEstoque              = baixarEstoqueCloud
  const deletarProduto             = removerProdutoCloud

  // ── Lançamentos Financeiros (Supabase — ver useLancamentosSupabase.ts) ─
  const adicionarLancamento = inserirLancamentoCloud
  const deletarLancamento   = removerLancamentoCloud

  // ── Garantias (Supabase — ver useGarantiasSupabase.ts) ────────
  const adicionarGarantia = inserirGarantiaCloud
  const editarGarantia    = atualizarGarantiaCloud
  const deletarGarantia   = removerGarantiaCloud

  const registrarAcionamento = (id: string) =>
    atualizarGarantiaCloud(id, { status: 'acionada' as StatusGarantia })

  // ── Eventos centrais de OS ────────────────────────────────────
  /**
   * Conclui uma OS. Antes, isto disparava até 7 chamadas independentes ao
   * Supabase (status da OS, lançamento de receita, garantia, totalGasto do
   * cliente, baixa de estoque por produto, lançamento de
   * despesa de material) — uma falha no meio deixava o sistema num estado
   * inconsistente (ex.: estoque debitado sem o lançamento financeiro
   * correspondente). Todo o CÁLCULO abaixo continua exatamente como antes,
   * em JS; a única mudança é que, em vez de persistir cada parte com sua
   * própria chamada, os valores já calculados são enviados de uma vez pra
   * supabase.rpc('concluir_os_atomica', ...) (ver
   * supabase/migrations/009_concluir_os_atomica.sql), que grava tudo numa
   * única transação — se qualquer parte falhar, nenhuma é aplicada. A
   * função SQL não decide nada, só executa os valores já prontos.
   *
   * Estado local: aplicado otimisticamente ANTES da chamada (mesmo padrão de
   * toda outra mutação no app), e revertido por completo se a chamada
   * atômica falhar — já que, nesse caso, nada foi persistido no banco.
   */
  const concluirOS = (id: string, materiaisUsados?: MaterialUsado[], pago: boolean = true, formaPagamentoRecebida?: string, recebimento?: RecebimentoCalculado): { created: string[] } => {
    const os = ordens.find(x => x.id === id)
    if (!os || os.status === 'concluido') return { created: [] }
    const today = todayLocal()
    const nomeCliente = clientes.find(c => c.id === os.clienteId)?.nome ?? ''
    const created: string[] = []

    const osPatch = {
      status: 'concluido' as StatusOS,
      dataFinalizacao: today,
      statusPagamento: (pago ? 'pago' : 'a_receber') as StatusPagamento,
      materiaisUsados: materiaisUsados ?? os.materiaisUsados,
      entregue: false,
    }

    // formaPagamento da OS continua representando o "previsto" (definido na criação/edição);
    // o lançamento financeiro usa a forma realmente recebida, confirmada agora pelo usuário
    // (cai no previsto se ele não corrigir nada).
    let lancamentoReceita: LancamentoFinanceiro | null = null
    let lancamentoTaxa: LancamentoFinanceiro | null = null
    if (pago && !lancamentos.some(l => l.osId === id && l.tipo === 'entrada')) {
      const forma = formaPagamentoRecebida ?? os.formaPagamento
      lancamentoReceita = {
        id: uid(), tipo: 'entrada', categoria: 'OS',
        descricao: `OS #${os.numero} — ${nomeCliente}`,
        // Entra o que o cliente pagou (com acréscimo, se a loja repassou a taxa da maquininha)
        valor: recebimento?.valorCobrado ?? os.valorTotal, data: today, formaPagamento: forma, osId: id,
      }
      created.push('receita')
      lancamentoTaxa = lancamentoDaTaxa(recebimento, os.numero, id, today, forma)
      if (lancamentoTaxa) created.push('taxa_maquininha')
    } else if (!pago) {
      created.push('a_receber')
    }

    let garantia: Garantia | null = null
    if (!garantias.some(g => g.osId === id)) {
      const prazo = calcularPrazoMeses(os.servicos.map(s => s.nome))
      const dataFimDate = new Date(today)
      dataFimDate.setMonth(dataFimDate.getMonth() + prazo)
      garantia = {
        id: uid(), osId: id, clienteId: os.clienteId, veiculoId: os.veiculoId,
        servico: os.servicos.map(s => s.nome).join(', '), produto: '',
        dataInicio: today, dataFim: dataFimDate.toISOString().slice(0, 10),
        status: 'ativa' as StatusGarantia,
      }
      created.push('garantia')
    }

    const clienteAtual = clientes.find(c => c.id === os.clienteId)

    const estoqueDeltas: { produtoId: string; delta: number; movimentacaoId: string }[] = []
    let lancamentoDespesaMaterial: LancamentoFinanceiro | null = null
    if (materiaisUsados?.length) {
      // Só ajusta o estoque pela diferença em relação ao que já estava salvo em `os.materiaisUsados`
      // (que já foi baixado por salvarMateriaisOS) — evita baixa duplicada. `movimentacaoId` gerado
      // aqui (mesmo uid() de sempre) pra concluir_os_atomica gravar em movimentacoes_estoque
      // (origem='os_conclusao', migration 021) — esse delta é distinto do que salvarMateriaisOS já
      // grava, mesmo motivo do comentário ali.
      const deltas = diffEstoqueDeltas(os.materiaisUsados ?? [], materiaisUsados)
      deltas.forEach((delta, produtoId) => estoqueDeltas.push({ produtoId, delta, movimentacaoId: uid() }))

      // Custo dos materiais tirados do estoque (preço do produto × quantidade) —
      // antes só materiais 'compra' geravam despesa; 'estoque' baixava a quantidade
      // mas nunca virava lançamento financeiro, mesmo sendo a origem mais usada.
      const custoEstoque = materiaisUsados
        .filter(m => m.origem === 'estoque' && m.produtoId)
        .reduce((s, m) => {
          const p = produtos.find(x => x.id === m.produtoId)
          return s + (p ? p.valorUnitario * m.quantidade : 0)
        }, 0)
      const custoCompras = materiaisUsados
        .filter(m => m.origem === 'compra')
        .reduce((s, m) => s + (m.custo ?? 0), 0)
      const custoMateriais = custoEstoque + custoCompras
      if (custoMateriais > 0) {
        lancamentoDespesaMaterial = {
          id: uid(), tipo: 'saida', categoria: 'Material',
          descricao: `Material usado na OS #${os.numero} — ${nomeCliente}`,
          valor: custoMateriais, data: today, formaPagamento: os.formaPagamento, osId: id,
        }
        created.push('despesa_material')
      }
    }

    const agendamentoAnterior = os.agendamentoId ? agendamentos.find(a => a.id === os.agendamentoId) : undefined

    // ── Aplica tudo otimisticamente no estado local primeiro (mesmo padrão
    // de toda outra mutação do app) ────────────────────────────────
    aplicarPatchLocalOS(id, osPatch)
    if (lancamentoReceita) adicionarLancamentoLocal(lancamentoReceita)
    if (lancamentoTaxa) adicionarLancamentoLocal(lancamentoTaxa)
    if (garantia) adicionarGarantiaLocal(garantia)
    if (clienteAtual) aplicarPatchLocalCliente(os.clienteId, { totalGasto: clienteAtual.totalGasto + os.valorTotal })
    if (estoqueDeltas.length) aplicarDeltasLocalProdutos(estoqueDeltas)
    if (lancamentoDespesaMaterial) adicionarLancamentoLocal(lancamentoDespesaMaterial)
    if (os.agendamentoId) aplicarPatchLocalAgendamento(os.agendamentoId, { status: 'concluido' })

    supabase.rpc('concluir_os_atomica', {
      p_os_id: id,
      p_loja_id: lojaIdAtual,
      p_os_patch: osPatch,
      p_lancamento_receita: lancamentoReceita,
      p_garantia: garantia,
      p_cliente_id: os.clienteId,
      p_cliente_delta_total_gasto: os.valorTotal,
      p_meta_id: meta.id,
      // A meta é o alvo que a loja escolheu: concluir OS não mexe nela (até 23/12/2026 somava 1 a cada
      // conclusão). As OS feitas no mês são contadas na hora, a partir das próprias OS.
      p_meta_delta_numero_os: 0,
      p_estoque_deltas: estoqueDeltas,
      p_lancamento_despesa_material: lancamentoDespesaMaterial,
      p_agendamento_id: os.agendamentoId ?? null,
      p_usuario_id: usuarioId,
      p_lancamento_taxa: lancamentoTaxa,
    }).then(({ error }) => {
      if (!error) return

      // Nada foi persistido (a função é transacional) — desfaz tudo do estado local.
      aplicarPatchLocalOS(id, {
        status: os.status, dataFinalizacao: os.dataFinalizacao,
        statusPagamento: os.statusPagamento, materiaisUsados: os.materiaisUsados,
        entregue: os.entregue,
      })
      if (lancamentoReceita) removerLancamentoLocal(lancamentoReceita.id)
      if (lancamentoTaxa) removerLancamentoLocal(lancamentoTaxa.id)
      if (garantia) removerGarantiaLocal(garantia.id)
      if (clienteAtual) aplicarPatchLocalCliente(os.clienteId, { totalGasto: clienteAtual.totalGasto })
      if (estoqueDeltas.length) aplicarDeltasLocalProdutos(estoqueDeltas.map(d => ({ produtoId: d.produtoId, delta: -d.delta })))
      if (lancamentoDespesaMaterial) removerLancamentoLocal(lancamentoDespesaMaterial.id)
      if (agendamentoAnterior) aplicarPatchLocalAgendamento(agendamentoAnterior.id, { status: agendamentoAnterior.status })

      erroAoGravar('Não foi possível concluir a OS. Nenhuma alteração foi salva.')
    })

    return { created }
  }

  /**
   * Versão atômica de registrarPagamentoOS — mesmo motivo e mesmo padrão de
   * concluirOS (ver comentário acima): lançamento de receita + statusPagamento
   * da OS gravados numa única transação via supabase.rpc('registrar_pagamento_os_atomica', ...)
   * (migration 011), em vez de duas chamadas independentes ao Supabase.
   * Estado local aplicado otimisticamente primeiro, revertido se a RPC falhar
   * — já que, nesse caso, nada foi persistido no banco.
   */
  const registrarPagamentoOS = (id: string, formaPagamentoRecebida?: string, recebimento?: RecebimentoCalculado): void => {
    const os = ordens.find(x => x.id === id)
    if (!os) return
    const today = todayLocal()
    const nomeCliente = clientes.find(c => c.id === os.clienteId)?.nome ?? ''

    const osPatch = { statusPagamento: 'pago' as StatusPagamento }

    let lancamentoReceita: LancamentoFinanceiro | null = null
    let lancamentoTaxa: LancamentoFinanceiro | null = null
    if (!lancamentos.some(l => l.osId === id && l.tipo === 'entrada')) {
      const forma = formaPagamentoRecebida ?? os.formaPagamento
      lancamentoReceita = {
        id: uid(), tipo: 'entrada', categoria: 'OS',
        descricao: `OS #${os.numero} — ${nomeCliente} (pagamento)`,
        valor: recebimento?.valorCobrado ?? os.valorTotal, data: today, formaPagamento: forma, osId: id,
      }
      lancamentoTaxa = lancamentoDaTaxa(recebimento, os.numero, id, today, forma)
    }

    aplicarPatchLocalOS(id, osPatch)
    if (lancamentoReceita) adicionarLancamentoLocal(lancamentoReceita)
    if (lancamentoTaxa) adicionarLancamentoLocal(lancamentoTaxa)

    supabase.rpc('registrar_pagamento_os_atomica', {
      p_os_id: id,
      p_loja_id: lojaIdAtual,
      p_os_patch: osPatch,
      p_lancamento_receita: lancamentoReceita,
      p_lancamento_taxa: lancamentoTaxa,
    }).then(({ error }) => {
      if (!error) return

      // Nada foi persistido (a função é transacional) — desfaz tudo do estado local.
      aplicarPatchLocalOS(id, { statusPagamento: os.statusPagamento })
      if (lancamentoReceita) removerLancamentoLocal(lancamentoReceita.id)
      if (lancamentoTaxa) removerLancamentoLocal(lancamentoTaxa.id)

      erroAoGravar('Não foi possível registrar o pagamento. Nenhuma alteração foi salva.')
    })
  }

  const entregarVeiculo = (id: string): void => {
    const today = todayLocal()
    atualizarOSCloud(id, { entregue: true, dataSaida: today })
  }

  /**
   * Versão atômica de cancelarOS — mesmo motivo e mesmo padrão de
   * concluirOS/registrarPagamentoOS/salvarMateriaisOS (ver comentários
   * acima): status da OS + status do agendamento vinculado gravados numa
   * única transação via supabase.rpc('cancelar_os_atomica', ...) (migration
   * 013), em vez de duas chamadas independentes ao Supabase. Estado local
   * aplicado otimisticamente primeiro, revertido se a RPC falhar — já que,
   * nesse caso, nada foi persistido no banco.
   */
  const cancelarOS = (id: string): void => {
    const os = ordens.find(x => x.id === id)
    if (!os || os.status === 'cancelado') return

    const agendamentoAnterior = os.agendamentoId ? agendamentos.find(a => a.id === os.agendamentoId) : undefined

    aplicarPatchLocalOS(id, { status: 'cancelado' as StatusOS })
    if (agendamentoAnterior) aplicarPatchLocalAgendamento(agendamentoAnterior.id, { status: 'agendado' })

    supabase.rpc('cancelar_os_atomica', {
      p_os_id: id,
      p_loja_id: lojaIdAtual,
      p_agendamento_id: os.agendamentoId ?? null,
    }).then(({ error }) => {
      if (!error) return

      aplicarPatchLocalOS(id, { status: os.status })
      if (agendamentoAnterior) aplicarPatchLocalAgendamento(agendamentoAnterior.id, { status: agendamentoAnterior.status })
      erroAoGravar('Não foi possível cancelar a OS. Nenhuma alteração foi salva.')
    })
  }

  // ── Meta & Configurações (Supabase — objetos singleton, ver
  // useMetasSupabase.ts / useConfiguracoesSupabase.ts) ──────────
  const atualizarMeta          = atualizarMetaCloud
  const atualizarConfiguracoes = atualizarConfiguracoesCloud

  return (
    <AppContext.Provider value={{
      clientes, veiculos, ordens, agendamentos, instaladores, servicos,
      lancamentos, produtos, garantias, meta, configuracoes,
      adicionarCliente, adicionarClienteSequencial, editarCliente, deletarCliente, reativarCliente,
      adicionarVeiculo, adicionarVeiculoSequencial, editarVeiculo, deletarVeiculo,
      adicionarOS, adicionarOSSequencial, editarOS, deletarOS, mudarStatusOS, salvarMateriaisOS,
      adicionarAgendamento, editarAgendamento, deletarAgendamento,
      adicionarInstalador, editarInstalador, deletarInstalador,
      adicionarServico, editarServico, deletarServico,
      adicionarProduto, editarProduto, deletarProduto, registrarEntradaEstoque, baixarEstoque, buscarMovimentacoesEstoque,
      usuarioId, usuarioNome,
      adicionarLancamento, deletarLancamento,
      adicionarGarantia, editarGarantia, deletarGarantia, registrarAcionamento,
      concluirOS, registrarPagamentoOS, cancelarOS, entregarVeiculo,
      atualizarMeta, atualizarConfiguracoes,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp(): AppContextType {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
