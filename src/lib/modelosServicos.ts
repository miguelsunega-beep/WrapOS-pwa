/**
 * Modelos prontos de serviço oferecidos a uma loja nova (boas-vindas e Nova OS
 * sem serviço cadastrado). Só nomes e grupos: preço e tempo variam demais de
 * loja pra loja, então a própria loja preenche (o preço é opcional na escolha).
 *
 * Os nomes casam com `inferirCategoria` (useConfiguracoes.ts) — "PPF",
 * "Envelopamento", "Insulfilm" e "Higienização" caem na categoria certa em
 * Configurações; os de estética vão pra "Outros".
 */
export interface ModeloServico {
  nome: string
  /** Ajuda curta mostrada embaixo do nome. */
  dica: string
}

export interface GrupoModelos {
  grupo: string
  modelos: ModeloServico[]
}

export const MODELOS_SERVICOS: GrupoModelos[] = [
  {
    grupo: 'PPF',
    modelos: [
      { nome: 'PPF Full',          dica: 'Carro inteiro' },
      { nome: 'PPF Frontal',       dica: 'Capô, para-choque, faróis e retrovisores' },
      { nome: 'PPF de Faróis',     dica: 'Só os faróis' },
    ],
  },
  {
    grupo: 'Envelopamento',
    modelos: [
      { nome: 'Envelopamento Full',   dica: 'Troca de cor do carro inteiro' },
      { nome: 'Envelopamento de Teto', dica: 'Teto preto ou outra cor' },
      { nome: 'Envelopamento de Capô', dica: 'Só o capô' },
      { nome: 'Chrome Delete',        dica: 'Cromados em black piano ou fosco' },
    ],
  },
  {
    grupo: 'Insulfilm',
    modelos: [
      { nome: 'Insulfilm',             dica: 'Vidros laterais e traseiro' },
      { nome: 'Insulfilm Para-brisa',  dica: 'Película no para-brisa' },
    ],
  },
  {
    grupo: 'Estética',
    modelos: [
      { nome: 'Vitrificação',        dica: 'Proteção cerâmica da pintura' },
      { nome: 'Polimento Técnico',   dica: 'Correção de riscos e brilho' },
      { nome: 'Higienização Interna', dica: 'Bancos, carpete e teto' },
    ],
  },
]
