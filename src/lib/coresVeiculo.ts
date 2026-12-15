/**
 * Cores de carro que aparecem nas listas de escolha (Nova OS, orçamento).
 * As 4 mais comuns no Brasil vêm primeiro; o resto em ordem alfabética.
 * Cor que não está aqui entra como texto livre ("Outra cor").
 */
export const CORES_VEICULO: { nome: string; hex: string }[] = [
  { nome: 'Preto',         hex: '#1a1a1a' },
  { nome: 'Branco',        hex: '#f2f2f2' },
  { nome: 'Prata',         hex: '#c4c8cc' },
  { nome: 'Cinza',         hex: '#6b7280' },
  { nome: 'Amarelo',       hex: '#eab308' },
  { nome: 'Azul',          hex: '#2563eb' },
  { nome: 'Azul-claro',    hex: '#7cb8e8' },
  { nome: 'Azul-marinho',  hex: '#1e2f5c' },
  { nome: 'Bege',          hex: '#d6c7a1' },
  { nome: 'Bronze',        hex: '#8c6239' },
  { nome: 'Champagne',     hex: '#e3d3b0' },
  { nome: 'Chumbo',        hex: '#4b5258' },
  { nome: 'Dourado',       hex: '#c8a44d' },
  { nome: 'Grafite',       hex: '#3a3f44' },
  { nome: 'Laranja',       hex: '#ea580c' },
  { nome: 'Marrom',        hex: '#78350f' },
  { nome: 'Rosa',          hex: '#e88aa8' },
  { nome: 'Roxo',          hex: '#6d3fb5' },
  { nome: 'Verde',         hex: '#16a34a' },
  { nome: 'Verde-escuro',  hex: '#1f4d2e' },
  { nome: 'Verde-militar', hex: '#5b6236' },
  { nome: 'Vermelho',      hex: '#c0392b' },
  { nome: 'Vinho',         hex: '#7b1e3a' },
]

/** Cor da lista com o mesmo nome (sem diferenciar maiúsculas), se houver. */
export const corDaLista = (nome?: string) =>
  CORES_VEICULO.find(c => c.nome.toLowerCase() === (nome ?? '').trim().toLowerCase())
