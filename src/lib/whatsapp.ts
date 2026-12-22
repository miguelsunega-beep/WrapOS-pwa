/**
 * Conversa no WhatsApp com o cliente. Telefone brasileiro sem o 55 ganha o 55;
 * número curto demais (ou vazio) devolve null e o botão nem aparece.
 */
export function linkConversa(telefone: string | null | undefined, texto?: string): string | null {
  let d = (telefone ?? '').replace(/\D/g, '').replace(/^0+/, '')
  if (d.length === 10 || d.length === 11) d = `55${d}`
  if (d.length < 12 || d.length > 15) return null
  return `https://wa.me/${d}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? ''

/** Mensagem pronta de "pode buscar" (a pessoa revisa antes de mandar). */
export const msgCarroPronto = (nomeCliente: string, carro: string, loja: string) =>
  `Oi, ${primeiroNome(nomeCliente)}! O ${carro} já está pronto. Pode vir buscar quando quiser. ${loja}`.trim()

/** Mensagem de horário marcado: "quinta-feira, 24/12, às 09:00". */
export const msgHorarioMarcado = (nomeCliente: string, carro: string, quando: string, loja: string) =>
  `Oi, ${primeiroNome(nomeCliente)}! ${carro ? `O ${carro} está marcado` : 'Seu horário está marcado'} pra ${quando}. ${loja}`.trim()

/** Mensagem pra quem faz tempo que não vem. */
export const msgChamarDeVolta = (nomeCliente: string, carro: string, loja: string) =>
  `Oi, ${primeiroNome(nomeCliente)}! Aqui é da ${loja || 'loja'}. Faz um tempinho que ${carro ? `o ${carro} não passa` : 'você não passa'} por aqui. Quer marcar um horário?`

/** Lembrete de serviço pronto e ainda não pago, sem tom de cobrança. */
export const msgFaltaPagar = (nomeCliente: string, carro: string, valor: string, loja: string) =>
  `Oi, ${primeiroNome(nomeCliente)}! Aqui é da ${loja || 'loja'}. Passando pra lembrar do pagamento do serviço${carro ? ` no ${carro}` : ''}: ${valor}. Pode ser no PIX.`
