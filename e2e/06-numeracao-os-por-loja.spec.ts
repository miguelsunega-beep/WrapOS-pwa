import { randomUUID } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { abrirApp, irPara, modalAberto } from './helpers'

// Cliente não usado por nenhum outro spec (evita acoplamento com 01/02/03/04/05).
const CLIENTE  = 'Ricardo Fonseca'
const VEICULO  = 'Tesla Model 3 Performance 2023 · WQP-6K33'
const SERVICO  = 'Higienização'
const VALOR_SERVICO = 180
/** Loja da conta e2e (ver CLAUDE.md). */
const LOJA_E2E = 'e2e00000-0000-4000-8000-000000000001'

/** Cria uma OS mínima (sem instalador/comissão) pro cliente/veículo acima e espera o modal fechar. */
async function criarOSSimples(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Nova OS' }).click()

  const modal = modalAberto(page)
  await modal.getByPlaceholder('Nome, placa ou CPF...').fill(CLIENTE)
  await modal.getByText(CLIENTE, { exact: true }).click()

  await modal.getByText('Veículo', { exact: true })
    .locator('xpath=following-sibling::select')
    .selectOption({ label: VEICULO })

  const servicoNome = modal.getByText(SERVICO, { exact: true })
  await servicoNome.click()
  await servicoNome.locator('xpath=../..').locator('input[type="number"]').fill(String(VALOR_SERVICO))

  await modal.getByRole('button', { name: 'Salvar OS' }).click()
  await expect(modal).not.toBeVisible()
}

/** Lê o "#N" da primeira linha da listagem (a OS recém-criada tem sempre o maior número). */
async function numeroDaPrimeiraLinha(page: import('@playwright/test').Page): Promise<number> {
  const texto = await page.locator('table tbody tr').first().locator('td').first().textContent()
  return parseInt((texto ?? '').replace('#', '').trim(), 10)
}

test.describe('Cenário 6 — Numeração de OS é sequencial por loja (migration 008_numero_os_por_loja)', () => {
  test('duas OS criadas em sequência recebem números consecutivos', async ({ page }) => {
    await abrirApp(page)
    await irPara(page, 'Ordens de Serviço')

    // Não assume um valor absoluto (ex.: 16): a suíte roda serial e
    // compartilha a mesma loja de teste entre specs (ver playwright.config.ts),
    // então outros specs (01/02/03) já podem ter criado OS antes deste rodar,
    // avançando lojas.proximoNumero além do valor pós-seed. O que importa é a
    // relação sequencial entre duas OS criadas em sequência aqui, não o valor
    // absoluto de nenhuma delas.
    const numeroAntes = await numeroDaPrimeiraLinha(page)

    await criarOSSimples(page)
    const numero1 = await numeroDaPrimeiraLinha(page)
    expect(
      numero1,
      `esperava que a OS recém-criada recebesse o número imediatamente seguinte ao maior já existente ` +
      `(${numeroAntes} → ${numeroAntes + 1}), mas veio ${numero1}`,
    ).toBe(numeroAntes + 1)

    await criarOSSimples(page)
    const numero2 = await numeroDaPrimeiraLinha(page)
    expect(
      numero2,
      `esperava que a segunda OS criada em sequência recebesse o número imediatamente seguinte ao da ` +
      `primeira (${numero1} → ${numero1 + 1}), confirmando numeração sequencial sem repetição, mas veio ${numero2}`,
    ).toBe(numero1 + 1)
  })

  /**
   * Verifica o requisito central da migration 008: cada loja numera OS a
   * partir de 1, independente de quantas OS as outras lojas já têm.
   *
   * Desde a migration 028 a função confere de que loja é quem chama
   * (`app_exigir`), então a loja temporária precisa nascer com um dono de
   * verdade: criado pela service role com `nome_loja`, igual ao cadastro
   * (trigger `handle_novo_usuario`). Sem a chave, o teste é pulado (ver
   * .env.e2e.local).
   */
  test('uma loja nova, sem nenhuma OS, também começa a numeração do 1 (isolamento entre lojas)', async () => {
    const url = process.env.VITE_SUPABASE_URL
    const anonKey = process.env.VITE_SUPABASE_ANON_KEY
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    test.skip(
      !url || !anonKey || !serviceRoleKey,
      'SUPABASE_SERVICE_ROLE_KEY não configurado em .env.e2e.local — pulando verificação de isolamento entre lojas.',
    )

    const admin = createClient(url as string, serviceRoleKey as string, { auth: { persistSession: false } })
    const email = `numeracao.e2e.${Date.now()}@wrapos.local`
    const senha = `numeracao-${randomUUID()}`

    const { data: criado, error: erroCriar } = await admin.auth.admin.createUser({
      email, password: senha, email_confirm: true,
      user_metadata: { nome_loja: 'Loja Temporária E2E — numeração', nome_usuario: 'Dono E2E' },
    })
    if (erroCriar || !criado.user) throw new Error(`falha ao criar o dono da loja temporária — ${erroCriar?.message ?? 'sem usuário'}`)

    const { data: vinculo } = await admin.from('usuarios').select('lojaId').eq('authUserId', criado.user.id).single()
    const lojaTemp = vinculo!.lojaId as string

    try {
      const dono = createClient(url as string, anonKey as string, { auth: { persistSession: false } })
      const { error: erroLogin } = await dono.auth.signInWithPassword({ email, password: senha })
      expect(erroLogin, 'o dono da loja temporária entra com a própria conta').toBeNull()

      for (const esperado of [1, 2]) {
        const { data: numero, error } = await dono.rpc('proximo_numero_os', { loja_id_param: lojaTemp })
        expect(error).toBeNull()
        expect(numero, `a chamada ${esperado} numa loja sem nenhuma OS devolve ${esperado}, sem olhar as outras lojas`).toBe(esperado)
      }

      const { error: erroOutraLoja } = await dono.rpc('proximo_numero_os', { loja_id_param: LOJA_E2E })
      expect(erroOutraLoja, 'gastar número de OS de outra loja precisa ser recusado').not.toBeNull()
    } finally {
      await admin.from('usuarios').delete().eq('lojaId', lojaTemp)
      await admin.from('lojas').delete().eq('id', lojaTemp)
      await admin.auth.admin.deleteUser(criado.user.id)
    }
  })
})
