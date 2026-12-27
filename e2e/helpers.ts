import { Page, Locator, expect } from '@playwright/test'

/**
 * Abre o app já logado (sessão vem do storageState do global-setup) e
 * espera a Home carregar. Não existe mais tela de seleção/criação de
 * perfil: o namespace local (wrapos_perfil_<lojaId>_*) é definido
 * automaticamente a partir de usuario.lojaId ao autenticar, e cada teste
 * roda em um contexto de browser isolado (localStorage vazio), então
 * AppContext cai no dado de demonstração padrão (initialClientes,
 * initialOrdens etc. em AppContext.tsx): 10 clientes, 10 veículos, 15 OS,
 * 3 instaladores, 8 serviços, 6 produtos de estoque (2 já em condição
 * crítica) e uma meta mensal — o mesmo conjunto que a extinta tela
 * "Selecionar Perfil" carregava com "comExemplo=true".
 */
export async function abrirApp(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible()
  // A Home renderiza instantaneamente com os arrays do AppContext ainda vazios
  // (nenhuma das 11 entidades tem estado de loading — ver CLAUDE.md) e só
  // preenche os KPIs quando os fetches ao Supabase (disparados no mount)
  // resolvem. Sem esperar a rede quietar aqui, testes que leem um KPI logo
  // após abrirApp (ex.: "Carros no pátio" como baseline) podem flakily capturar
  // o valor 0 do primeiro render em vez do valor real pós-fetch.
  await page.waitForLoadState('networkidle')
}

/**
 * Navega pelo menu lateral (SPA) — nunca use page.goto() entre páginas após
 * logar, para não recarregar o app à toa no meio do teste.
 *
 * Usa "começa com" em vez de match exato porque o link de "Estoque" ganha
 * um badge numérico de itens críticos colado ao texto (ex.: "Estoque2"),
 * o que quebraria um match exato pelo rótulo puro.
 */
export async function irPara(page: Page, label: string) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  await page.getByRole('link', { name: new RegExp(`^${escaped}`) }).click()
}

/** Converte "R$ 1.800" / "R$ 1.234" em número (1800 / 1234). Moedas no app não têm centavos (maximumFractionDigits: 0). */
export function parseBRL(text: string | null): number {
  if (!text) return 0
  const digits = text.replace(/[^\d-]/g, '')
  return digits ? parseInt(digits, 10) : 0
}

/** Extrai o primeiro número inteiro de um texto (para contadores simples como "3"). */
export function parseInt0(text: string | null): number {
  if (!text) return 0
  const m = text.replace(/[^\d-]/g, '')
  return m ? parseInt(m, 10) : 0
}

/**
 * Localiza o valor de um KPI pelo rótulo exato.
 * Em todo o app, os cards de KPI seguem o padrão:
 *   <p>{label}</p>
 *   <p>{value}</p>
 * então o valor é o parágrafo-irmão seguinte ao rótulo.
 */
export function kpiValor(page: Page, label: string): Locator {
  return page.getByText(label, { exact: true }).first().locator('xpath=following-sibling::p[1]')
}

/**
 * O componente <Modal> (e o OSDrawer) sempre renderizam seu overlay com
 * as classes "fixed inset-0 z-50" — usamos isso para escopar buscas de
 * texto ao modal aberto, evitando ambiguidade com texto igual na página
 * de fundo (ex.: o badge de status "Aguardando aprovação" dentro do modal
 * de detalhes da OS vs. o card de filtro de status da própria listagem).
 */
export function modalAberto(page: Page): Locator {
  return page.locator('div.fixed.inset-0.z-50').last()
}

/** Linha de uma tabela contendo um determinado texto (cliente, produto, etc.), com hover para revelar ações. */
export async function linhaDaTabela(page: Page, texto: string): Promise<Locator> {
  const row = page.locator('table tbody tr').filter({ hasText: texto })
  await row.hover()
  return row
}

/**
 * Quanto a pessoa rendeu no período, no bloco "Equipe" de Financeiro > Relatórios.
 * Quem não concluiu nada no período não aparece na lista: vale 0.
 */
export async function faturamentoDaPessoa(page: Page, nome: string): Promise<number> {
  await expect(page.getByRole('heading', { name: 'Mês a mês' })).toBeVisible()
  const linha = page.locator('section', { has: page.getByRole('heading', { name: 'Equipe', exact: true }) })
    .locator('li', { hasText: nome })
  return (await linha.count()) === 0 ? 0 : parseBRL(await linha.locator('p').nth(1).textContent())
}

/** Valor atual de uma meta em Equipe > Metas (ex.: "Faturamento", "OS concluídas"). */
export function metaCardAtual(page: Page, titulo: string): Locator {
  return page.getByRole('region', { name: titulo, exact: true }).locator('[data-valor="atual"]')
}

/** Concluir com a OS aberta: mora no "⋯" (o botão grande de dentro dela só salva). */
export async function concluirPelaOSAberta(janela: Locator) {
  await janela.getByRole('button', { name: 'Mais opções' }).click()
  await janela.getByRole('button', { name: 'Concluir o serviço' }).click()
}

/**
 * Janela de concluir (rodada de uso, dez/2026): escolhe como recebeu e diz se o
 * carro já foi embora. Por padrão deixa o carro na loja, pra dar pra testar a
 * entrega separada.
 */
export async function concluirOS(page: Page, como: 'PIX' | 'Ainda não pagou', carroJaFoi = false) {
  const janela = modalAberto(page)
  await expect(janela.getByText(/Concluir OS #/)).toBeVisible()
  await janela.getByRole('radio', { name: como }).click()
  await janela.getByRole('switch').setChecked(carroJaFoi, { force: true })
  await janela.getByRole('button', { name: carroJaFoi ? 'Concluir e entregar' : 'Concluir OS', exact: true }).click()
  await expect(page.getByText(/Concluir OS #/)).toHaveCount(0)
}
