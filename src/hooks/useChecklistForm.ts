import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { usePerfil } from '../context/PerfilContext'
import { useDraftState } from './useDraftState'
import { excluirChecklist, salvarChecklist, useChecklist, useConfigChecklist } from './useChecklist'
import { apagarFoto, novoIdCurto, reduzirFoto, subirFoto, testeVenceu } from './useFotosChecklist'
import { TESTE_ACABOU } from '../lib/assinatura'
import { modeloDoCarro } from '../lib/carro'
import { quandoFoi } from '../lib/dateUtils'
import { linkConversa } from '../lib/whatsapp'
import {
  CHECKLIST_VAZIO, MAX_FOTOS_CARRO, MAX_FOTOS_MARCA, fotosDoChecklist, msgChecklist, resumoChecklist, soOsDados,
  type DadosChecklist, type Marca, type TipoMarca,
} from '../lib/checklist'
import type { OrdemServico } from '../types'

const primeiroNome = (nome = '') => nome.trim().split(/\s+/)[0]

/** Foto a caminho do banco: aparece na hora, com o que está acontecendo com ela. */
export interface FotoSubindo { id: string; /** Marca dela, ou 'carro'. */ alvo: string; url: string; falhou: boolean }

const igual = (a: DadosChecklist, b: DadosChecklist) => JSON.stringify(soOsDados(a)) === JSON.stringify(soOsDados(b))

/**
 * A janela do checklist. O que a pessoa marca vira rascunho na hora: se a janela
 * fechar sem querer ou o iPhone recarregar o app no meio da volta no carro, está lá.
 */
export function useChecklistForm(os: OrdemServico, { onClose, onImprimir }: { onClose: () => void; onImprimir: () => void }) {
  const { clientes, veiculos, configuracoes } = useApp()
  const { pode } = usePerfil()
  const feito = useChecklist(os.id)
  const { itens: lista } = useConfigChecklist()
  const cliente = clientes.find(c => c.id === os.clienteId)
  const veiculo = veiculos.find(v => v.id === os.veiculoId)

  /** De qual versão salva o rascunho partiu ('' = ainda não existe; undefined = buscando). Mudou no banco, o rascunho velho não vale. */
  const versao = feito === undefined ? undefined : feito?.alteradoEm ?? feito?.feitoEm ?? ''
  const [rascunho, setRascunho] = useDraftState<{ versao: string; dados: DadosChecklist } | null>(`wrapos_draft_checklist_${os.id}`, null)
  const abriuComRascunho = useRef(rascunho !== null)
  const [escolhida, setEscolhida] = useState<string | null>(null)
  /** O tipo da última marca vale pra próxima: três riscos seguidos são três toques. */
  const ultimoTipo = useRef<TipoMarca>('risco')

  const salvo = useMemo(() => (feito ? soOsDados(feito) : CHECKLIST_VAZIO), [feito])
  const d = rascunho && rascunho.versao === versao ? rascunho.dados : salvo
  const mudou = !igual(d, salvo)

  /** O que está valendo agora, mesmo antes do React redesenhar. */
  const atual = useRef(d)
  atual.current = d
  /** Sempre em cima do que está valendo agora: a foto termina de subir segundos depois do toque. */
  const mudarCom = (f: (d: DadosChecklist) => Partial<DadosChecklist>) => {
    if (versao === undefined) return
    setRascunho(r => {
      const agora = r?.versao === versao ? r.dados : salvo
      const dados = { ...agora, ...f(agora) }
      atual.current = dados
      return { versao, dados }
    })
  }
  const mudar = (p: Partial<DadosChecklist>) => mudarCom(() => p)

  // ── Marcas: tocar no carro já marca e deixa escolhida pra trocar o tipo, tirar foto ou tirar ──
  const marcar = (p: Omit<Marca, 'tipo' | 'id' | 'fotos'>) => {
    if (versao === undefined) return
    const id = novoIdCurto()
    mudarCom(a => ({ marcas: [...a.marcas, { ...p, id, tipo: ultimoTipo.current }], noPapel: undefined }))
    setEscolhida(id)
  }
  const escolher = (id: string | null) => setEscolhida(e => (e === id ? null : id))
  const trocarTipo = (tipo: TipoMarca) => {
    ultimoTipo.current = tipo
    mudarCom(a => ({ marcas: a.marcas.map(m => (m.id === escolhida ? { ...m, tipo } : m)) }))
  }

  // ── Fotos: sobem na hora; salvar espera as que faltam ──
  const [subindo, setSubindo] = useState<FotoSubindo[]>([])
  const envios = useRef(new Map<string, { alvo: string; foto: Blob; feito: Promise<boolean> }>())
  const enderecos = useRef<string[]>([])
  useEffect(() => { const e = enderecos.current; return () => e.forEach(u => URL.revokeObjectURL(u)) }, [])
  /** Só apaga do banco a que nunca fez parte de um checklist salvo. */
  const descartarFotos = (nomes: string[]) => { const salvas = new Set(fotosDoChecklist(salvo)); nomes.filter(n => !salvas.has(n)).forEach(n => apagarFoto(os.id, n)) }

  const enviar = (id: string, alvo: string, foto: Blob) => {
    setSubindo(l => l.map(f => (f.id === id ? { ...f, falhou: false } : f)))
    const feito = subirFoto(os.id, foto).then(nome => {
      if (!envios.current.has(id)) { if (nome) apagarFoto(os.id, nome); return true } // desistiram dela no caminho
      if (!nome) { setSubindo(l => l.map(f => (f.id === id ? { ...f, falhou: true } : f))); return false }
      envios.current.delete(id)
      mudarCom(a => (alvo === 'carro'
        ? { fotos: [...(a.fotos ?? []), nome] }
        : { marcas: a.marcas.map(m => (m.id === alvo ? { ...m, fotos: [...(m.fotos ?? []), nome] } : m)) }))
      setSubindo(l => l.filter(f => f.id !== id))
      return true
    })
    envios.current.set(id, { alvo, foto, feito })
  }
  const quantasFotos = (alvo: string) =>
    ((alvo === 'carro' ? d.fotos : d.marcas.find(m => m.id === alvo)?.fotos)?.length ?? 0) + subindo.filter(f => f.alvo === alvo).length
  const cabemFotos = (alvo: string) => (alvo === 'carro' ? MAX_FOTOS_CARRO : MAX_FOTOS_MARCA) - quantasFotos(alvo)
  const adicionarFotos = async (alvo: string, arquivos: FileList | null) => {
    if (versao === undefined) return
    for (const arquivo of Array.from(arquivos ?? []).slice(0, cabemFotos(alvo))) {
      try {
        const foto = await reduzirFoto(arquivo)
        const id = novoIdCurto(), url = URL.createObjectURL(foto)
        enderecos.current.push(url)
        setSubindo(l => [...l, { id, alvo, url, falhou: false }])
        enviar(id, alvo, foto)
      } catch {
        toast.error('Não consegui abrir essa foto. Tente outra.')
      }
    }
  }
  const tentarDeNovo = (id: string) => { const e = envios.current.get(id); if (e) enviar(id, e.alvo, e.foto) }
  const desistirDaFoto = (id: string) => { envios.current.delete(id); setSubindo(l => l.filter(f => f.id !== id)) }
  const tirarFoto = (alvo: string, nome: string) => {
    descartarFotos([nome])
    const sem = (l?: string[]) => l?.filter(n => n !== nome)
    mudarCom(a => (alvo === 'carro' ? { fotos: sem(a.fotos) } : { marcas: a.marcas.map(m => (m.id === alvo ? { ...m, fotos: sem(m.fotos) } : m)) }))
  }
  const tirarMarca = () => {
    const m = d.marcas.find(x => x.id === escolhida)
    if (!m) return
    descartarFotos(m.fotos ?? [])
    subindo.filter(f => f.alvo === m.id).forEach(f => desistirDaFoto(f.id))
    mudarCom(a => ({ marcas: a.marcas.filter(x => x.id !== m.id) }))
    setEscolhida(null)
  }
  /** Espera as fotos que estão subindo. false = alguma não foi. */
  const fotosProntas = async () => (await Promise.all([...envios.current.values()].map(e => e.feito))).every(Boolean)

  // Item que a loja tirou da lista mas está marcado neste checklist continua aparecendo
  const itens = [...lista, ...d.itens.filter(i => !lista.includes(i))]
  const alternarItem = (item: string) => mudar({ itens: itens.filter(i => (i === item ? !d.itens.includes(i) : d.itens.includes(i))) })

  const linkCliente = (dados: DadosChecklist) =>
    dados.noPapel || !(pode('clientes') || pode('receber')) ? null
      : linkConversa(cliente?.telefone, msgChecklist(cliente?.nome ?? '', modeloDoCarro(veiculo), configuracoes.nomeLoja, dados))
  const abrirWhats = (link: string) => { window.open(link, '_blank', 'noopener') }

  const gravar = async (extra: Partial<DadosChecklist> = {}) => {
    if (!await fotosProntas()) {
      toast.error(await testeVenceu() ? TESTE_ACABOU : 'Uma foto não subiu. Toque nela pra tentar de novo ou tirar.')
      return false
    }
    const dados = soOsDados({ ...atual.current, ...extra })
    const r = await salvarChecklist(os.id, dados)
    if (r !== 'ok') {
      toast.error(r === 'outra-pessoa'
        ? 'Outra pessoa salvou o checklist desta OS antes. Confira o que está na tela.'
        : r === 'teste-acabou' ? TESTE_ACABOU
        : r === 'excluido' ? 'Outra pessoa excluiu este checklist. Se precisar, faça de novo.'
        : 'O checklist não foi salvo. Confira a internet e toque de novo.')
      return false
    }
    setRascunho(null)
    const link = linkCliente(dados)
    toast.success(dados.noPapel ? 'Marcado como feito no papel' : `Checklist salvo · ${resumoChecklist(dados).toLowerCase()}`, {
      action: link ? { label: 'Mandar pro cliente', onClick: () => abrirWhats(link) } : undefined,
      duration: link ? 8000 : 3000,
    })
    return true
  }

  /** Apaga de vez: a linha primeiro; as fotos só depois, porque antes o banco não deixa. */
  const [excluindo, setExcluindo] = useState(false)
  const excluir = async () => {
    setExcluindo(true)
    const fotos = [...new Set([...fotosDoChecklist(salvo), ...fotosDoChecklist(atual.current)])]
    const r = await excluirChecklist(os.id)
    if (r !== 'ok') {
      setExcluindo(false)
      toast.error(r === 'teste-acabou' ? TESTE_ACABOU : 'O checklist não foi excluído. Confira a internet e tente de novo.')
      return
    }
    subindo.forEach(f => desistirDaFoto(f.id))
    fotos.forEach(n => apagarFoto(os.id, n))
    setRascunho(null)
    toast.success('Checklist excluído')
    onClose()
  }

  const link = feito && !mudou && !subindo.length ? linkCliente(salvo) : null
  return {
    cliente, veiculo, itens, d, escolhida: d.marcas.find(m => m.id === escolhida) ?? null,
    subindo, adicionarFotos, cabemFotos, tentarDeNovo, desistirDaFoto, tirarFoto,
    carregando: versao === undefined,
    /** Já salvo e sem mudança: não há o que salvar, só ver, mandar ou imprimir. */
    soVendo: !!feito && !mudou && !subindo.length,
    novo: feito === null,
    situacao: feito
      ? `${feito.noPapel ? 'Feito no papel' : 'Feito'} ${quandoFoi(feito.feitoEm)} por ${primeiroNome(feito.feitoPor)}${feito.alteradoEm ? ` · alterado ${quandoFoi(feito.alteradoEm)} por ${primeiroNome(feito.alteradoPor)}` : ''}`
      : null,
    naoSalvou: abriuComRascunho.current && mudou,
    descartar: () => {
      descartarFotos(fotosDoChecklist(d))
      setRascunho(null); setEscolhida(null); abriuComRascunho.current = false
    },
    mudar, marcar, escolher, trocarTipo, tirarMarca, alternarItem,
    salvar: async () => { if (!await gravar()) return false; onClose() },
    jaFizNoPapel: async () => { if (await gravar({ noPapel: true })) onClose() },
    // O papel que o cliente assina é sempre igual ao que ficou guardado: salva antes de imprimir
    imprimir: async () => { if ((mudou || subindo.length > 0) && !await gravar()) return; onImprimir() },
    /** Só pra quem tem a permissão "Excluir". */
    excluir: feito && pode('excluir') ? excluir : null,
    excluindo,
    mandarProCliente: link ? () => abrirWhats(link) : null,
  }
}
