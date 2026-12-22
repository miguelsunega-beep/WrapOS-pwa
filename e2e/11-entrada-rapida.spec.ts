import { test, expect, type Locator } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { abrirApp, irPara } from './helpers'

/**
 * O caminho mais usado da loja (rodada de uso, dez/2026): "Dar entrada" com
 * tudo numa janela só. Confere no banco o que cada toque gravou.
 */
const CLIENTE_NOVO = 'Cliente Entrada Rápida E2E'
const PLACA        = 'ERE2E01'

/** Os serviços mais feitos vêm primeiro; o resto fica atrás de "Mais N" (a ordem depende do que já rodou). */
async function escolherServico(janela: Locator, nome: string) {
  const botao = janela.getByRole('button', { name: nome, exact: true })
  const mais  = janela.getByRole('button', { name: /^Mais \d+$/ })
  await expect(botao.or(mais).first()).toBeVisible()
  if (!(await botao.isVisible())) await mais.click()
  await botao.click()
}

async function supabaseAutenticado(): Promise<{ client: SupabaseClient; lojaId: string }> {
  const client = createClient(process.env.VITE_SUPABASE_URL as string, process.env.VITE_SUPABASE_ANON_KEY as string)
  const { data, error } = await client.auth.signInWithPassword({
    email: process.env.E2E_TEST_EMAIL as string, password: process.env.E2E_TEST_PASSWORD as string,
  })
  if (error) throw new Error(`falha ao logar — ${error.message}`)
  const { data: usuario } = await client.from('usuarios').select('lojaId').eq('authUserId', data.user!.id).single()
  return { client, lojaId: usuario!.lojaId as string }
}

test.describe('Cenário 11 — Dar entrada e Agendar numa janela só', () => {
  test('cliente novo, carro novo e "Já está pronto": cadastra, cria a OS, recebe e entrega', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    await abrirApp(page)

    await page.getByRole('button', { name: 'Dar entrada', exact: true }).first().click()
    const janela = page.getByRole('dialog', { name: 'Dar entrada' })
    await janela.getByLabel('Buscar por placa, nome ou carro').fill(CLIENTE_NOVO)
    await janela.getByRole('button', { name: /^Cadastrar/ }).click()
    await janela.getByLabel('Qual é o carro').fill('t cross')
    await janela.getByRole('button', { name: 'VW T-Cross', exact: true }).click()
    await janela.getByPlaceholder('ABC1D23').fill('ere-2e01')
    await escolherServico(janela, 'Higienização')
    await janela.getByLabel('Valor de Higienização').fill('175,50')
    await janela.getByRole('button', { name: 'Já está pronto' }).click()

    const receber = page.getByRole('dialog', { name: 'Concluir e receber' })
    await expect(receber.getByRole('button', { name: 'Escolha como recebeu' })).toBeDisabled()
    await receber.getByRole('radio', { name: 'PIX' }).click()
    await receber.getByRole('button', { name: 'Concluir e entregar' }).click()
    await expect(receber).not.toBeVisible()

    const { data: cliente } = await client.from('clientes').select('*').eq('lojaId', lojaId).eq('nome', CLIENTE_NOVO).single()
    const { data: carro } = await client.from('veiculos').select('*').eq('lojaId', lojaId).eq('clienteId', cliente!.id).single()
    expect(carro!.placa, 'placa guardada sem traço e em maiúscula').toBe(PLACA)
    expect(carro!.ano, 'ano não informado fica 0, nunca o ano atual').toBe(0)

    // A entrega só é gravada depois que o banco confirma a conclusão
    await expect.poll(async () => {
      const { data } = await client.from('ordens_servico').select('status, entregue').eq('lojaId', lojaId).eq('clienteId', cliente!.id).single()
      return data
    }, { timeout: 15_000 }).toEqual({ status: 'concluido', entregue: true })

    const { data: os } = await client.from('ordens_servico').select('*').eq('lojaId', lojaId).eq('clienteId', cliente!.id).single()
    expect(os!.valorTotal).toBe(175.5)
    const { data: receita } = await client.from('lancamentos_financeiro').select('*').eq('lojaId', lojaId).eq('osId', os!.id).eq('tipo', 'entrada')
    expect(receita, 'exatamente um lançamento de receita').toHaveLength(1)
    expect(receita![0].valor).toBe(175.5)
    expect(receita![0].formaPagamento, 'a forma de pagamento nunca fica em branco').toBe('PIX')

    await client.auth.signOut()
  })

  test('agendar pela mesma janela, achar na busca sem acento e desmarcar com desfazer', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    // Cliente próprio deste teste, com acento no nome (id fixo: dá pra rodar de novo)
    await client.from('agendamentos').delete().eq('lojaId', lojaId).eq('clienteId', 'e2e-acento')
    await client.from('veiculos').delete().eq('lojaId', lojaId).eq('id', 'e2e-acento-v')
    await client.from('clientes').delete().eq('lojaId', lojaId).eq('id', 'e2e-acento')
    await client.from('clientes').insert({ id: 'e2e-acento', lojaId, nome: 'Patrícia Acento E2E', telefone: '(11) 90000-1111', email: '', cpf: '', comoConheceu: 'Não informado', totalGasto: 0 })
    await client.from('veiculos').insert({ id: 'e2e-acento-v', lojaId, clienteId: 'e2e-acento', marca: 'Honda', modelo: 'Civic', ano: 0, cor: '', placa: 'ACE2E11' })

    await abrirApp(page)
    await irPara(page, 'Agenda')

    await page.getByRole('button', { name: 'Agendar', exact: true }).click()
    const janela = page.getByRole('dialog', { name: 'Agendar' })
    // "patricia" acha "Patrícia"
    await janela.getByLabel('Buscar por placa, nome ou carro').fill('patricia')
    await janela.getByRole('button', { name: /Patrícia/ }).first().click()
    await escolherServico(janela, 'Insulfilm')
    await janela.getByRole('button', { name: /^Amanhã/ }).click()
    await janela.getByRole('button', { name: '17:00', exact: true }).click()
    await janela.getByRole('button', { name: /^Agendar ·/ }).click()
    await expect(janela).not.toBeVisible()

    const amanha = new Date(Date.now() + 86_400_000).toLocaleDateString('sv-SE')
    const lerMarcados = async () =>
      (await client.from('agendamentos').select('id, horario').eq('lojaId', lojaId).eq('data', amanha).eq('horario', '17:00')).data ?? []
    await expect.poll(async () => (await lerMarcados()).length).toBe(1)

    // Mesmo horário fica ocupado pra quem for marcar depois
    await page.getByRole('button', { name: 'Agendar', exact: true }).click()
    await janela.getByLabel('Buscar por placa, nome ou carro').fill('ricardo')
    await janela.getByRole('button', { name: /Ricardo/ }).first().click()
    await janela.getByRole('button', { name: /^Amanhã/ }).click()
    await expect(janela.getByRole('button', { name: /^17:00, ocupado/ })).toBeDisabled()
    await janela.getByRole('button', { name: 'Fechar', exact: true }).click()

    // Desmarcar tira na hora; "Desfazer" devolve
    if (new Date().getDay() === 0) await page.getByRole('button', { name: 'Próximo', exact: true }).click()
    await page.getByRole('button', { name: /Patrícia/ }).first().click()
    await page.getByRole('button', { name: 'Desmarcar' }).click()
    await expect.poll(async () => (await lerMarcados()).length).toBe(0)
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect.poll(async () => (await lerMarcados()).length).toBe(1)

    await client.from('agendamentos').delete().eq('lojaId', lojaId).eq('data', amanha).eq('horario', '17:00')
    await client.auth.signOut()
  })

  test('carro que voltou sem a entrega anterior marcada: marca e segue com a entrada nova', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    const base = { lojaId, clienteId: 'e2e-volta', veiculoId: 'e2e-volta-v', formaPagamento: 'PIX', instaladorId: '', box: 0, comissao: 0, observacoes: '' }
    await client.from('ordens_servico').delete().eq('lojaId', lojaId).eq('clienteId', 'e2e-volta')
    await client.from('veiculos').delete().eq('lojaId', lojaId).eq('id', 'e2e-volta-v')
    await client.from('clientes').delete().eq('lojaId', lojaId).eq('id', 'e2e-volta')
    await client.from('clientes').insert({ id: 'e2e-volta', lojaId, nome: 'Cliente Que Voltou E2E', telefone: '', email: '', cpf: '', comoConheceu: 'Não informado', totalGasto: 0 })
    await client.from('veiculos').insert({ id: 'e2e-volta-v', lojaId, clienteId: 'e2e-volta', marca: 'Fiat', modelo: 'Toro', ano: 0, cor: '', placa: 'VLT2E22' })
    const { data: numero } = await client.rpc('proximo_numero_os', { loja_id_param: lojaId })
    const { error } = await client.from('ordens_servico').insert({
      ...base, id: 'e2e-volta-os', numero, servicos: [{ servicoId: 's8', nome: 'Higienização', preco: 180 }], valorTotal: 180,
      status: 'concluido', statusPagamento: 'pago', entregue: false,
      dataFinalizacao: new Date(Date.now() - 86_400_000).toLocaleDateString('sv-SE'),
    })
    expect(error, 'cria a OS pronta e não entregue').toBeNull()

    await abrirApp(page)
    await page.getByRole('button', { name: 'Dar entrada', exact: true }).first().click()
    const janela = page.getByRole('dialog', { name: 'Dar entrada' })
    await janela.getByLabel('Buscar por placa, nome ou carro').fill('vlt2e22')
    await janela.getByRole('button', { name: /Fiat Toro/ }).click()
    await expect(janela).toContainText('a entrega não foi marcada')
    await janela.getByRole('button', { name: 'Já foi entregue' }).click()
    // O que esse carro fez da última vez vem na frente, com o mesmo preço
    await escolherServico(janela, 'Higienização')
    await expect(janela.getByLabel('Valor de Higienização')).toHaveValue('180')
    await janela.getByRole('button', { name: 'Dar entrada', exact: true }).click()
    await expect(janela).not.toBeVisible()

    await expect.poll(async () => {
      const { data } = await client.from('ordens_servico').select('id, status, entregue').eq('lojaId', lojaId).eq('clienteId', 'e2e-volta').order('numero')
      return (data ?? []).map(o => [o.id === 'e2e-volta-os' ? 'anterior' : 'nova', o.status, o.entregue])
    }, { timeout: 10_000 }).toEqual([['anterior', 'concluido', true], ['nova', 'em_andamento', null]])

    await client.auth.signOut()
  })
})
