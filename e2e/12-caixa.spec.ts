import { test, expect } from '@playwright/test'
import { abrirApp, irPara, kpiValor, parseBRL } from './helpers'

/** Lançar na mão (rodada de uso, dez/2026): valor, do que é e pronto; excluir dá pra desfazer. */
test.describe('Cenário 12 — Caixa', () => {
  test('lança uma despesa sem descrição, acha na lista, exclui e desfaz', async ({ page }) => {
    await abrirApp(page)
    await irPara(page, 'Financeiro')
    const saiuAntes = parseBRL(await kpiValor(page, 'Saiu').textContent())

    await page.getByRole('button', { name: 'Lançar no caixa' }).click()
    const janela = page.locator('div.fixed.inset-0.z-50').last()
    await expect(janela.getByRole('button', { name: 'Falta o valor' })).toBeDisabled()
    await janela.getByLabel('Valor', { exact: true }).fill('1.234,50')
    await janela.getByRole('radio', { name: 'Luz, água e internet' }).click()
    await janela.getByRole('button', { name: 'Lançar saída de R$ 1.234,50' }).click()
    await expect(page.getByText('Lançar no caixa', { exact: true })).toHaveCount(1) // só o botão da tela

    // Arredonda só na tela: o número grande não tem centavos
    await expect.poll(async () => parseBRL(await kpiValor(page, 'Saiu').textContent())).toBe(Math.round(saiuAntes + 1234.5))
    const linha = page.locator('main').getByText('−R$ 1.234,50')
    await expect(linha).toBeVisible()

    // O filtro separa o que entrou do que saiu
    await page.getByRole('button', { name: /^Entrou \d+$/ }).click()
    await expect(linha).toHaveCount(0)
    await page.getByRole('button', { name: /^Saiu \d+$/ }).click()
    await expect(linha).toBeVisible()

    await page.getByRole('button', { name: 'Excluir Luz, água e internet' }).click()
    await expect(linha).toHaveCount(0)
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect(linha).toBeVisible()

    // Continua lá depois de recarregar (foi pro banco)
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(linha).toBeVisible()
    await page.getByRole('button', { name: 'Excluir Luz, água e internet' }).click()
    await expect.poll(async () => parseBRL(await kpiValor(page, 'Saiu').textContent())).toBe(saiuAntes)
  })
})
