import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { abrirApp, irPara, modalAberto, parseBRL } from './helpers'

/**
 * Regressão do bug real encontrado na OS #27 (produção, 2026-09-12): um serviço
 * de catálogo sem preço padrão (`servicos.preco = null`, comum em serviços
 * cotados caso a caso, ex. "Vitrificação") + um agendamento com valor próprio
 * negociado (`agendamentos.valor`) fazia a antiga "Aprovar entrada" gravar
 * `valorTotal` a partir de `ag.valor`, mas `servicos[0].preco` a partir do
 * preço de catálogo — duas fontes diferentes pro mesmo valor. 3 das 4 OS
 * de produção originadas de agendamento já tinham nascido divergentes (ver
 * diagnóstico); a correção unifica as duas atribuições na mesma variável.
 *
 * Cliente: "Rodrigo Mendes" (c2), não usado por nenhum outro spec. O carro é
 * só deste teste: o BMW M3 dele já tem uma OS aberta no seed, e carro que está
 * na loja não recebe entrada nova.
 */
const CLIENTE  = 'Rodrigo Mendes'
const CLIENTE_ID = 'c2'
const VEICULO_ID = 'e2e-v-agenda'
const INSTALADOR_ID = 'i1'

const SERVICO_ID   = 'e2e-servico-sem-preco'
const SERVICO_NOME = 'Vitrificação Cerâmica E2E'
const AGENDAMENTO_ID = 'e2e-ag-valor-divergente'
const VALOR_AGENDAMENTO = 1500

/** Cria um client autenticado como a conta e2e, pra ler/escrever direto no Supabase (bypassa a UI, mesmo padrão de 06/07). */
async function supabaseAutenticado(): Promise<SupabaseClient> {
  const url      = process.env.VITE_SUPABASE_URL as string
  const anonKey  = process.env.VITE_SUPABASE_ANON_KEY as string
  const email    = process.env.E2E_TEST_EMAIL as string
  const password = process.env.E2E_TEST_PASSWORD as string

  const client = createClient(url, anonKey)
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`supabaseAutenticado: falha ao logar — ${error.message}`)
  return client
}

async function lojaIdDoClient(client: SupabaseClient): Promise<string> {
  const { data: { user } } = await client.auth.getUser()
  const { data: usuario, error } = await client.from('usuarios').select('lojaId').eq('authUserId', user!.id).maybeSingle()
  if (error || !usuario) throw new Error(`lojaIdDoClient: falha ao resolver lojaId — ${error?.message ?? 'sem linha vinculada'}`)
  return usuario.lojaId as string
}

/** Data de hoje em YYYY-MM-DD (timezone local) — a view padrão da Agendamento é "semana"
 *  (diasDaSemana calculado com Date() local), e a semana corrente sempre contém hoje,
 *  então o agendamento aparece na grade sem precisar navegar semana/mês. */
function hojeLocal(): string {
  return new Date().toLocaleDateString('sv-SE')
}

test.describe('Cenário 9 — Agendamento → OS usa a mesma fonte de valor (fix da divergência da OS #27)', () => {
  test('serviço sem preço de catálogo + valor próprio no agendamento: OS nasce com valorTotal e servicos[0].preco iguais', async ({ page }) => {
    const client = await supabaseAutenticado()
    const lojaId = await lojaIdDoClient(client)

    // ── Arrange: serviço de catálogo SEM preço padrão + agendamento com valor próprio ──
    // Delete-then-insert com id fixo: idempotente se este spec for re-executado
    // isoladamente (sem passar pelo reseed completo do global-setup).
    await client.from('agendamentos').delete().eq('lojaId', lojaId).eq('id', AGENDAMENTO_ID)
    await client.from('servicos').delete().eq('lojaId', lojaId).eq('id', SERVICO_ID)
    await client.from('ordens_servico').delete().eq('lojaId', lojaId).eq('veiculoId', VEICULO_ID)
    await client.from('veiculos').delete().eq('lojaId', lojaId).eq('id', VEICULO_ID)

    const { error: erroVeiculo } = await client.from('veiculos').insert({
      id: VEICULO_ID, lojaId, clienteId: CLIENTE_ID, marca: 'BMW', modelo: 'X1', ano: 0, cor: '', placa: 'AGE2E09',
    })
    if (erroVeiculo) throw new Error(`falha ao criar o carro de teste — ${erroVeiculo.message}`)

    const { error: erroServico } = await client.from('servicos').insert({
      id: SERVICO_ID, lojaId, nome: SERVICO_NOME, preco: null,
    })
    if (erroServico) throw new Error(`falha ao criar o serviço de teste sem preço — ${erroServico.message}`)

    const { error: erroAgendamento } = await client.from('agendamentos').insert({
      id: AGENDAMENTO_ID, lojaId,
      clienteId: CLIENTE_ID, veiculoId: VEICULO_ID, servicoId: SERVICO_ID, instaladorId: INSTALADOR_ID,
      box: 1, data: hojeLocal(), horario: '09:00', duracao: 0,
      valor: VALOR_AGENDAMENTO, status: 'agendado',
    })
    if (erroAgendamento) throw new Error(`falha ao criar o agendamento de teste — ${erroAgendamento.message}`)

    // ── Act: abrir o horário (card na grade semanal) e dar entrada no carro ──
    await abrirApp(page)
    await irPara(page, 'Agenda')
    await page.getByRole('button', { name: new RegExp(CLIENTE) }).click()
    const horario = modalAberto(page)
    await expect(horario).toContainText(CLIENTE)
    await expect(horario).toContainText(SERVICO_NOME)
    await horario.getByRole('button', { name: 'Chegou, dar entrada' }).click()

    // ── Assert (UI): a entrada já vem com o serviço e o valor combinados ──
    const entrada = page.getByRole('dialog', { name: 'Dar entrada' })
    await expect(entrada).toContainText(CLIENTE)
    await expect(entrada.getByRole('button', { name: SERVICO_NOME })).toHaveAttribute('aria-pressed', 'true')
    await expect(entrada.getByLabel(`Valor de ${SERVICO_NOME}`)).toHaveValue(String(VALOR_AGENDAMENTO))
    await entrada.getByRole('button', { name: 'Dar entrada', exact: true }).click()
    await expect(entrada).not.toBeVisible()

    // ── Assert (lista): a coluna "Valor" da listagem também bate ──────
    await irPara(page, 'Ordens de Serviço')
    await expect(page.locator('table tbody tr').first()).toContainText(CLIENTE)
    const valorNaLista = parseBRL(await page.locator('table tbody tr').first().locator('td').nth(4).textContent())
    expect(
      valorNaLista,
      `esperava que a coluna "Valor" da listagem mostrasse R$ ${VALOR_AGENDAMENTO}, mas mostrou R$ ${valorNaLista}`,
    ).toBe(VALOR_AGENDAMENTO)

    // ── Assert (banco): valorTotal, servicos[0].preco e ag.valor são a mesma fonte ──
    const { data: os, error: erroOS } = await client
      .from('ordens_servico')
      .select('valorTotal, servicos, agendamentoId')
      .eq('lojaId', lojaId)
      .eq('agendamentoId', AGENDAMENTO_ID)
      .single()
    if (erroOS || !os) throw new Error(`falha ao ler a OS recém-criada — ${erroOS?.message ?? 'não encontrada'}`)

    expect(os.valorTotal, 'valorTotal da OS deveria ser o valor negociado no agendamento').toBe(VALOR_AGENDAMENTO)
    expect(os.servicos, 'OS deveria ter exatamente 1 item de serviço').toHaveLength(1)
    expect(
      os.servicos[0].preco,
      'servicos[0].preco deveria usar a MESMA fonte que valorTotal (ag.valor), não o preço de catálogo (null)',
    ).toBe(VALOR_AGENDAMENTO)

    await client.auth.signOut()
  })
})
