import { test, expect, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { abrirApp, irPara } from './helpers'

/**
 * Checklist de entrada (migration 031): marcar no desenho do carro, tirar foto,
 * salvar, mudar depois, imprimir a folha e desligar em Configurações. Confere no banco
 * o que ficou gravado: quem fez e a hora saem de lá, não da tela.
 * Usa as OS de demonstração os3 a os6, que nenhum outro teste mexe.
 */
async function supabaseAutenticado(): Promise<{ client: SupabaseClient; lojaId: string }> {
  const client = createClient(process.env.VITE_SUPABASE_URL as string, process.env.VITE_SUPABASE_ANON_KEY as string)
  const { data, error } = await client.auth.signInWithPassword({
    email: process.env.E2E_TEST_EMAIL as string, password: process.env.E2E_TEST_PASSWORD as string,
  })
  if (error) throw new Error(`falha ao logar — ${error.message}`)
  const { data: usuario } = await client.from('usuarios').select('lojaId').eq('authUserId', data.user!.id).single()
  return { client, lojaId: usuario!.lojaId as string }
}

async function abrirOS(page: Page, numero: number) {
  await irPara(page, 'Ordens de Serviço')
  await page.locator('table tbody tr').filter({ hasText: new RegExp(`#${numero}(?!\\d)`) }).first().click()
}
const linha = (page: Page) => page.getByRole('button', { name: /^Checklist de entrada/ })
/** A janela do checklist (a OS continua aberta por baixo). */
const janela = (page: Page) => page.locator('[data-janela="checklist"]')
const lado = (page: Page, nome: string) => janela(page).getByRole('navigation', { name: 'Lados do carro' }).getByRole('button', { name: nome }).click()
const peca = (page: Page, id: string) => janela(page).locator(`.carro-palco [data-parte="${id}"]`).first()
/** O que fica recolhido: abre pelo título. */
const abrir = (page: Page, titulo: string) => janela(page).getByRole('button', { name: new RegExp(`^${titulo}`) }).click()
/** Um JPEG pequeno, no lugar da câmera. */
const FOTO = {
  name: 'risco.jpg', mimeType: 'image/jpeg',
  buffer: Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/APn+v//Z', 'base64'),
}

test.describe('Cenário 13 — Checklist de entrada', () => {
  test('marca no carro, salva, muda depois, e o banco guarda quem, quando e o que mudou', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    const { data: os } = await client.from('ordens_servico').select('numero').eq('lojaId', lojaId).eq('id', 'os4').single()
    const noBanco = async () => (await client.from('checklists').select('*').eq('lojaId', lojaId).eq('osId', 'os4').maybeSingle()).data

    await abrirApp(page)
    await abrirOS(page, os!.numero)
    await expect(linha(page)).toContainText('Opcional')
    await linha(page).click()

    // Um toque marca Risco; o tipo troca logo embaixo do carro
    await lado(page, 'Em cima')
    await peca(page, 'capo').click()
    await expect(janela(page).getByRole('button', { name: 'Risco', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await peca(page, 'teto').click()
    await janela(page).getByRole('button', { name: 'Amassado', exact: true }).click()
    await abrir(page, 'Combustível e km')
    await janela(page).getByLabel('Km').fill('48210')
    await janela(page).getByRole('button', { name: '1/2', exact: true }).click()
    await abrir(page, 'Ficou no carro')
    await janela(page).getByRole('button', { name: 'Documento', exact: true }).click()
    await abrir(page, 'Observação')
    await janela(page).getByRole('textbox', { name: 'Observação' }).fill('Roda dianteira ralada')
    expect(await noBanco(), 'nada vai pro banco antes de salvar').toBeNull()
    await janela(page).getByRole('button', { name: 'Salvar · 2 marcas' }).click()
    await expect(janela(page)).toHaveCount(0)
    await expect(linha(page)).toContainText('2 marcas · hoje')

    const salvo = await noBanco()
    expect(salvo!.dados).toMatchObject({
      marcas: [{ v: 'cima', parte: 'capo', tipo: 'risco' }, { v: 'cima', parte: 'teto', tipo: 'amassado' }],
      km: 48210, combustivel: 2, itens: ['Documento'], observacao: 'Roda dianteira ralada',
    })
    expect(salvo!.feitoPor, 'o nome sai do cadastro de quem está logado').toBe('Teste E2E')
    expect(Math.abs(Date.now() - Date.parse(salvo!.feitoEm))).toBeLessThan(60_000)
    expect(salvo!.alteradoEm).toBeNull()

    // Recarregou o app: continua lá. Abrir sem mexer não oferece salvar de novo
    await page.reload()
    await abrirOS(page, os!.numero)
    await expect(linha(page)).toContainText('2 marcas · hoje')
    await linha(page).click()
    await expect(janela(page).getByText(/^Feito hoje .* por Teste$/)).toBeVisible()
    await expect(janela(page).getByRole('button', { name: /^Salvar/ })).toHaveCount(0)

    // Mudou depois de pronto: a chegada não muda, a alteração fica marcada
    await lado(page, 'Em cima')
    await peca(page, 'portamalas').click()
    await janela(page).getByRole('button', { name: 'Salvar · 3 marcas' }).click()
    await expect(janela(page)).toHaveCount(0)
    const mudado = await noBanco()
    expect(mudado!.dados.marcas).toHaveLength(3)
    expect(mudado!.feitoEm).toBe(salvo!.feitoEm)
    expect(mudado!.alteradoPor).toBe('Teste E2E')

    // Linha do tempo da OS (computador), sem precisar reabrir
    await expect(page.getByText('Fez o checklist de entrada · 2 marcas')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('Mudou o checklist de entrada')).toBeVisible({ timeout: 10_000 })
    await client.auth.signOut()
  })

  test('fechou sem salvar ou recarregou: as marcas continuam lá; e a folha sai com os dados da OS', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    const { data: os } = await client.from('ordens_servico').select('numero, clienteId, veiculoId').eq('lojaId', lojaId).eq('id', 'os5').single()
    const { data: cliente } = await client.from('clientes').select('nome').eq('lojaId', lojaId).eq('id', os!.clienteId).single()
    const { data: carro } = await client.from('veiculos').select('placa').eq('lojaId', lojaId).eq('id', os!.veiculoId).single()
    // No lugar da impressora: guarda o que está na folha na hora de imprimir
    await page.addInitScript(() => {
      window.print = () => {
        const folha = document.querySelector('.folha-checklist') as HTMLElement | null
        ;(window as unknown as { folha?: string }).folha = document.body.classList.contains('imprimindo-checklist') ? folha?.innerText : undefined
        window.dispatchEvent(new Event('afterprint'))
      }
    })
    const folha = () => page.evaluate(() => (window as unknown as { folha?: string }).folha)

    await abrirApp(page)
    await abrirOS(page, os!.numero)
    await linha(page).click()
    await janela(page).getByRole('button', { name: 'Imprimir a folha', exact: true }).click()
    await expect.poll(folha).toContain(cliente!.nome)
    expect(await folha()).toContain(carro!.placa)
    expect(await folha()).toContain(`OS nº ${os!.numero}`)

    await peca(page, 'porta_f-e').click()
    await page.keyboard.press('Escape')
    await expect(janela(page)).toHaveCount(0)
    await expect(linha(page), 'Esc fecha só o checklist').toBeVisible()
    await linha(page).click()
    await expect(janela(page).getByText('Você começou e não salvou.')).toBeVisible()
    await expect(janela(page).getByRole('button', { name: 'Salvar · 1 marca' })).toBeVisible()
    await page.reload()
    await expect(janela(page).getByRole('button', { name: 'Salvar · 1 marca' }), 'a janela volta aberta com as marcas').toBeVisible({ timeout: 15_000 })

    await janela(page).getByRole('button', { name: 'Começar de novo' }).click()
    await janela(page).getByRole('button', { name: 'Já fiz no papel' }).click()
    await expect(janela(page)).toHaveCount(0)
    await expect.poll(async () => (await client.from('checklists').select('dados').eq('lojaId', lojaId).eq('osId', 'os5').maybeSingle()).data?.dados?.noPapel).toBe(true)
    await client.auth.signOut()
  })

  test('duas pessoas na mesma OS: a segunda vê o que a primeira salvou, sem apagar', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    const { data: os } = await client.from('ordens_servico').select('numero').eq('lojaId', lojaId).eq('id', 'os6').single()
    await abrirApp(page)
    await abrirOS(page, os!.numero)
    await linha(page).click()
    await peca(page, 'porta_f-e').click()

    const { error } = await client.from('checklists').insert({ lojaId, osId: 'os6', dados: { marcas: [], itens: ['Estepe'] } })
    expect(error).toBeNull()
    await janela(page).getByRole('button', { name: 'Salvar · 1 marca' }).click()
    await expect(page.getByText('Outra pessoa salvou o checklist desta OS antes.')).toBeVisible()
    await expect(janela(page).getByRole('button', { name: /^Ficou no carro/ })).toContainText('Estepe')
    const { data } = await client.from('checklists').select('dados').eq('lojaId', lojaId).eq('osId', 'os6').single()
    expect(data!.dados.marcas).toHaveLength(0)
    await client.auth.signOut()
  })

  test('foto: sobe na hora, entra na marca, aparece pra quem abrir e não sai mais do banco', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    const { data: os } = await client.from('ordens_servico').select('numero').eq('lojaId', lojaId).eq('id', 'os3').single()
    const noBanco = async () => (await client.from('checklists').select('dados').eq('lojaId', lojaId).eq('osId', 'os3').maybeSingle()).data?.dados

    await abrirApp(page)
    await abrirOS(page, os!.numero)
    await linha(page).click()
    await peca(page, 'porta_f-e').click()
    await janela(page).getByLabel('Tirar foto', { exact: true }).setInputFiles(FOTO)
    await expect(janela(page).getByRole('button', { name: /^Ver foto 1/ })).toBeVisible()
    await janela(page).getByRole('button', { name: 'Salvar · 1 marca' }).click()
    await expect(linha(page)).toContainText('1 marca, 1 foto · hoje')

    const nome = (await noBanco())!.marcas[0].fotos[0] as string
    const caminho = `${lojaId}/os3/${nome}`
    const { data: arquivo } = await client.storage.from('checklist').download(caminho)
    expect(arquivo?.size ?? 0, 'o arquivo está no balde').toBeGreaterThan(100)
    // Salvou, virou prova: nem pela API a foto sai
    await client.storage.from('checklist').remove([caminho])
    expect((await client.storage.from('checklist').download(caminho)).error).toBeNull()

    // Outro aparelho (página recarregada): a foto vem do banco
    await page.reload()
    await abrirOS(page, os!.numero)
    await linha(page).click()
    await expect(janela(page).getByRole('button', { name: /^Ver foto: R1/ }).locator('img')).toBeVisible()

    // Sem internet a foto não sobe: avisa e não salva pela metade
    await page.route('**/storage/v1/**', r => r.abort())
    await lado(page, 'Frente')
    await peca(page, 'capo').click()
    await janela(page).getByLabel('Tirar foto', { exact: true }).setInputFiles(FOTO)
    await expect(janela(page).getByRole('button', { name: 'A foto não subiu. Tentar de novo' }).first()).toBeVisible()
    await janela(page).getByRole('button', { name: 'Salvar · 2 marcas' }).click()
    await expect(page.getByText('Uma foto não subiu.')).toBeVisible()
    expect((await noBanco())!.marcas).toHaveLength(1)
    await page.unroute('**/storage/v1/**')
    await janela(page).getByRole('button', { name: 'A foto não subiu. Tentar de novo' }).first().click()
    await expect(janela(page).getByRole('button', { name: /^Ver foto 1/ })).toBeVisible()
    await janela(page).getByRole('button', { name: 'Salvar · 2 marcas' }).click()
    await expect(linha(page)).toContainText('2 marcas, 2 fotos')

    // Excluir (migration 032): some o checklist, as fotos saem do balde, a OS continua e fica no histórico
    await linha(page).click()
    await janela(page).getByRole('button', { name: 'Excluir checklist' }).click()
    await janela(page).getByRole('button', { name: 'Excluir', exact: true }).click()
    await expect(janela(page)).toHaveCount(0)
    await expect(linha(page)).toContainText('Opcional')
    expect(await noBanco()).toBeUndefined()
    await expect.poll(async () => (await client.storage.from('checklist').list(`${lojaId}/os3`)).data?.length).toBe(0)
    await expect(page.getByText('Excluiu o checklist de entrada').first()).toBeVisible({ timeout: 10_000 })
    await client.auth.signOut()
  })

  test('desligado em Configurações, some da OS e da tela de Ordens', async ({ page }) => {
    const { client, lojaId } = await supabaseAutenticado()
    const { data: os } = await client.from('ordens_servico').select('numero').eq('lojaId', lojaId).eq('id', 'os6').single()
    const config = async () => (await client.from('configuracoes').select('checklist').eq('lojaId', lojaId).single()).data?.checklist
    await abrirApp(page)
    await irPara(page, 'Ordens de Serviço')
    await expect(page.getByRole('button', { name: 'Folha de checklist' })).toBeVisible()

    await irPara(page, 'Configurações')
    await page.getByRole('button', { name: /^Checklist de entrada/ }).click()
    await page.getByLabel('Novo item do checklist').fill('Tag do pedágio')
    await page.getByRole('button', { name: 'Incluir', exact: true }).click()
    await expect.poll(async () => (await config())?.itens?.includes('Tag do pedágio')).toBe(true)
    const chave = page.locator('label', { hasText: 'Mostrar o checklist na OS' }).getByRole('switch')
    await chave.setChecked(false, { force: true })
    await expect.poll(async () => (await config())?.usar).toBe(false)

    await abrirOS(page, os!.numero)
    await expect(page.getByText('Serviço e valor')).toBeVisible()
    await expect(linha(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Folha de checklist' })).toHaveCount(0)

    // Volta ligado pros próximos testes
    await client.from('configuracoes').update({ checklist: null }).eq('lojaId', lojaId)
    await client.auth.signOut()
  })
})
