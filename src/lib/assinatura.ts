/**
 * Teste grátis e planos (migration 033). Quem decide é o banco
 * (`minha_assinatura`); aqui ficam os planos na tela e as regras de aviso.
 */

export type PlanoId = 'solo' | 'equipe' | 'loja'

export interface Plano {
  id:     PlanoId
  nome:   string
  preco:  number
  quem:   string
}

/** Todos com o sistema completo: muda só quantas pessoas usam (limite no banco, `app_limite_pessoas`). */
export const PLANOS: Plano[] = [
  { id: 'solo',   nome: 'Solo',   preco: 59,  quem: 'Só você usando' },
  { id: 'equipe', nome: 'Equipe', preco: 129, quem: 'Até 5 pessoas usando' },
  { id: 'loja',   nome: 'Loja',   preco: 199, quem: 'Equipe sem limite' },
]

export const nomeDoPlano = (id: string | null | undefined) => PLANOS.find(p => p.id === id)?.nome ?? ''

/** livre = loja sem prazo (todas as que existiam antes do teste grátis). */
export type Situacao = 'livre' | 'teste' | 'ativa' | 'encerrada'

export interface Assinatura {
  situacao: Situacao
  /** Dias que faltam (0 = hoje é o último). Só no teste. */
  dias:     number | null
  /** Último dia do teste ('2027-01-10'). */
  testeAte: string | null
  plano:    PlanoId | null
  /** Administrador do WrapOS: vê o painel das lojas. */
  admin:    boolean
}

/**
 * Qual aviso cabe hoje: um na última semana e depois todo dia nos 3 últimos.
 * Quem não abriu no 7º dia vê o mesmo aviso quando abrir.
 */
export function marcoDoAviso(dias: number | null): number | null {
  if (dias === null || dias < 0 || dias > 7) return null
  return dias > 3 ? 7 : dias
}

export function textoFalta(dias: number): string {
  if (dias <= 0) return 'Hoje é o último dia'
  return dias === 1 ? 'Falta 1 dia' : `Faltam ${dias} dias`
}

/** O que o banco responde quando barra uma gravação de loja com teste vencido (`app_trava_teste`, 033). */
export const TESTE_ACABOU = 'O teste grátis acabou. Assine um plano pra continuar.'
export const travouPeloTeste = (erro: { message?: string } | null | undefined) => !!erro?.message?.includes('teste grátis acabou')

/** Só letras e números, em maiúsculas: "dennin 90" vira "DENNIN90". */
export const limparCodigo = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24)

/** Número de mentira, escolhido pelo Miguel até ter o de verdade. Não existe no WhatsApp. */
const VENDAS_PROVISORIO = '12345678'

/** WhatsApp de vendas: VITE_WHATSAPP_VENDAS (só números, com 55 e DDD). Trocar lá troca em todos os botões. */
function linkVendas(texto: string): string {
  const numero = String(import.meta.env.VITE_WHATSAPP_VENDAS ?? '').replace(/\D/g, '') || VENDAS_PROVISORIO
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
}

export const linkAssinar = (plano: Plano, nomeLoja: string) =>
  linkVendas(`Oi! Quero assinar o plano ${plano.nome} do WrapOS (R$ ${plano.preco}/mês)${nomeLoja ? ` pra ${nomeLoja}` : ''}.`)

/** Conversa sem plano escolhido. */
export const linkFalarVendas = (nomeLoja: string) =>
  linkVendas(`Oi! Quero continuar usando o WrapOS${nomeLoja ? ` na ${nomeLoja}` : ''}.`)

export const linkCadastro = (codigo: string) => `${window.location.origin}/cadastro?codigo=${codigo}`

export function mensagemCodigo(para: string, dias: number, codigo: string) {
  const primeiro = para.trim().split(/\s+/)[0] ?? ''
  return `Fala, ${primeiro}! Liberei ${dias} ${dias === 1 ? 'dia' : 'dias'} grátis do WrapOS pra você. `
    + `Cria a conta da loja por aqui, o código já vai preenchido: ${linkCadastro(codigo)}`
}
