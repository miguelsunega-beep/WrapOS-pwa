/**
 * Acessos da loja (dez/2026). Cada pessoa tem uma lista de permissões que o
 * dono liga e desliga (Equipe → Acessos), partindo de um modelo pronto. O menu,
 * as rotas e os botões leem daqui; o banco tem a mesma regra nas políticas de
 * RLS (migration 028): a tela esconde, o banco recusa.
 *
 * No banco: `usuarios.role` = 'OWNER' pro dono (tudo, sempre); pros demais
 * vale `usuarios.permissoes` (text[]). As dependências (`requer`) existem
 * iguais em `app_normalizar_permissoes()` (migration 028): mudou aqui, muda lá.
 */
export type Permissao =
  | 'entrada' | 'os' | 'orcamentos' | 'agenda' | 'clientes' | 'estoque'
  | 'valores' | 'receber' | 'financeiro'
  | 'excluir' | 'equipe' | 'configuracoes'

export interface InfoPermissao {
  chave:     Permissao
  nome:      string
  descricao: string
  /** Liga junto (e desliga esta quando a outra sai). */
  requer?:   Permissao[]
}

export const GRUPOS_PERMISSOES: { titulo: string; itens: InfoPermissao[] }[] = [
  {
    titulo: 'Dia a dia',
    itens: [
      { chave: 'entrada',    nome: 'Dar entrada nos carros', descricao: 'Check-in rápido quando o carro chega' },
      { chave: 'os',         nome: 'Montar e editar OS',     descricao: 'Serviços, prazo e valor da OS', requer: ['valores'] },
      { chave: 'orcamentos', nome: 'Orçamentos',             descricao: 'Fazer orçamento e virar OS quando aprovar', requer: ['os'] },
      { chave: 'agenda',     nome: 'Agenda',                 descricao: 'Ver e marcar horários' },
      { chave: 'clientes',   nome: 'Clientes',               descricao: 'Ver e cadastrar clientes' },
      { chave: 'estoque',    nome: 'Estoque',                descricao: 'Ver produtos, dar entrada e baixa' },
    ],
  },
  {
    titulo: 'Dinheiro',
    itens: [
      { chave: 'valores',    nome: 'Ver preços e valores',   descricao: 'Desligado, não vê valor nenhum (nem monta OS ou recebe)' },
      { chave: 'receber',    nome: 'Receber pagamentos',     descricao: 'Concluir a OS, receber e entregar o carro', requer: ['valores'] },
      { chave: 'financeiro', nome: 'Financeiro',             descricao: 'Caixa, despesas, faturamento e meta', requer: ['receber'] },
    ],
  },
  {
    titulo: 'Gestão',
    itens: [
      { chave: 'excluir',       nome: 'Excluir',              descricao: 'Apagar cliente, OS e produto' },
      { chave: 'equipe',        nome: 'Equipe e metas',       descricao: 'Instaladores, comissões e metas' },
      { chave: 'configuracoes', nome: 'Configurações da loja', descricao: 'Dados da loja, serviços e taxas' },
    ],
  },
]

export const TODAS_PERMISSOES: Permissao[] = GRUPOS_PERMISSOES.flatMap(g => g.itens.map(i => i.chave))
const INFO = Object.fromEntries(GRUPOS_PERMISSOES.flatMap(g => g.itens).map(i => [i.chave, i])) as Record<Permissao, InfoPermissao>
export const infoPermissao = (p: Permissao) => INFO[p]

export interface Modelo {
  id:          'gerente' | 'atendente' | 'tecnico'
  nome:        string
  resumo:      string
  permissoes:  Permissao[]
}

/** Pontos de partida. O dono ajusta pessoa por pessoa. */
export const MODELOS: Modelo[] = [
  {
    id: 'gerente', nome: 'Gerente', resumo: 'Pessoa de confiança: cuida da loja e do caixa',
    permissoes: ['entrada', 'os', 'orcamentos', 'agenda', 'clientes', 'estoque', 'valores', 'receber', 'financeiro', 'excluir'],
  },
  {
    id: 'atendente', nome: 'Atendente', resumo: 'Cuida do dia a dia e recebe, sem ver o financeiro',
    permissoes: ['entrada', 'os', 'orcamentos', 'agenda', 'clientes', 'estoque', 'valores', 'receber'],
  },
  {
    id: 'tecnico', nome: 'Técnico', resumo: 'Trabalha no pátio, sem ver valores',
    permissoes: [],
  },
]

/** O que todo mundo tem, sem precisar ligar. */
export const SEMPRE = 'Todo mundo vê o pátio, avança a etapa do carro e registra o material usado.'

/** Só o dono: convidar e tirar acesso. */
export const SO_DONO = 'Convidar pessoas e tirar acesso é só com você, o dono.'

export function ehPermissao(p: string): p is Permissao {
  return (TODAS_PERMISSOES as string[]).includes(p)
}

/** Limpa a lista e aplica as dependências (ex.: Financeiro liga "Ver preços e valores"). */
export function normalizar(lista: readonly string[] | null | undefined): Permissao[] {
  const set = new Set<Permissao>((lista ?? []).filter(ehPermissao))
  let tamanho = -1
  while (tamanho !== set.size) {          // até estabilizar (Orçamentos → OS → valores)
    tamanho = set.size
    for (const p of [...set]) for (const r of INFO[p].requer ?? []) set.add(r)
  }
  return TODAS_PERMISSOES.filter(p => set.has(p))
}

/** Liga ou desliga uma permissão respeitando as dependências nos dois sentidos. */
export function alternar(lista: Permissao[], p: Permissao, ligar: boolean): Permissao[] {
  if (ligar) return normalizar([...lista, p])
  // Desligou: sai ela e quem depende dela
  const sai = new Set<Permissao>([p])
  let mudou = true
  while (mudou) {
    mudou = false
    for (const q of lista) {
      if (!sai.has(q) && (INFO[q].requer ?? []).some(r => sai.has(r))) { sai.add(q); mudou = true }
    }
  }
  return lista.filter(q => !sai.has(q))
}

const mesmas = (a: readonly Permissao[], b: readonly Permissao[]) =>
  a.length === b.length && a.every(p => b.includes(p))

/** Nome que aparece pra pessoa: o do modelo, se bate certinho; senão "Personalizado". */
export function nomeDoAcesso(dono: boolean, lista: readonly Permissao[]): string {
  if (dono) return 'Dono'
  return MODELOS.find(m => mesmas(m.permissoes, lista))?.nome ?? 'Personalizado'
}

/** Permissões efetivas de quem está logado: o dono tem todas. */
export function permissoesDe(role: string | null | undefined, lista: readonly string[] | null | undefined): Permissao[] {
  return role === 'OWNER' ? [...TODAS_PERMISSOES] : normalizar(lista)
}

/** Que permissão abre cada tela. Pátio é de todo mundo. */
const ROTA_PERMISSAO: Record<string, Permissao | 'todos' | 'inicio'> = {
  '/':              'inicio',
  '/patio':         'todos',
  '/ordens':        'os',
  '/orcamentos':    'orcamentos',
  '/agendamento':   'agenda',
  '/clientes':      'clientes',
  '/estoque':       'estoque',
  '/financeiro':    'financeiro',
  '/equipe':        'equipe',
  '/configuracoes': 'configuracoes',
}

export function podeAbrir(lista: readonly Permissao[], rota: string): boolean {
  const regra = ROTA_PERMISSAO[rota]
  if (!regra) return false
  if (regra === 'todos') return true
  // O Início é o painel do balcão: faz sentido pra quem mexe em OS, agenda ou caixa
  if (regra === 'inicio') return ['os', 'agenda', 'financeiro'].some(p => lista.includes(p as Permissao))
  return lista.includes(regra)
}

export const rotaInicial = (lista: readonly Permissao[]) => (podeAbrir(lista, '/') ? '/' : '/patio')
