import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { usePerfil } from '../context/PerfilContext'
import { todayLocal } from '../lib/dateUtils'
import { useNomesDaEquipe } from './useNomesDaEquipe'
import {
  descreverEvento, diaLocal, horaLocal, quandoCurto, tituloDoDia,
  type EventoHistorico, type LinhaHistorico, type TipoHistorico,
} from '../lib/historico'

/**
 * Histórico (log) — migration 029. Só leitura: quem grava é o banco.
 * O dono lê tudo da loja; os outros só o histórico das OS (regra no banco).
 */

export interface EventoNaTela extends LinhaHistorico {
  id:         number
  quem:       string
  hora:       string
  quando:     string
  tipo:       TipoHistorico
  grave:      boolean
  alvoTipo:   string | null
  alvoId:     string | null
  alvoRotulo: string | null
  detalhe:    string | null
}

function paraTela(e: EventoHistorico, verValores: boolean, hoje: string, nomes: Map<string, string>): EventoNaTela {
  return {
    ...descreverEvento(e, verValores),
    // nome de hoje (se a pessoa mudou o nome depois, aparece o novo)
    id: e.id, quem: (e.usuarioId && nomes.get(e.usuarioId)) || e.quem, tipo: e.tipo, grave: e.grave,
    hora: horaLocal(e.criadoEm), quando: quandoCurto(e.criadoEm, hoje),
    alvoTipo: e.alvoTipo, alvoId: e.alvoId, alvoRotulo: e.alvoRotulo, detalhe: e.detalhe,
  }
}

// ─────────────────────────── Dentro da OS ───────────────────────────

/**
 * Linha do tempo de uma OS. `assinatura` muda quando a OS muda na tela:
 * aí relê o histórico (um pouco depois, pra dar tempo do banco gravar).
 */
export function useHistoricoOS(osId: string | null, assinatura: string) {
  const { usuario, pode } = usePerfil()
  const verValores = pode('valores')
  const nomes = useNomesDaEquipe(usuario.lojaId)
  const [eventos, setEventos] = useState<EventoHistorico[]>([])
  const [carregando, setCarregando] = useState(true)
  const [tudo, setTudo] = useState(false)
  const primeira = useRef(true)

  const carregar = useCallback(async () => {
    if (!osId) return
    const { data } = await supabase
      .from('historico')
      .select('*')
      .eq('lojaId', usuario.lojaId)
      .eq('alvoTipo', 'os')
      .eq('alvoId', osId)
      .order('criadoEm', { ascending: false })
      .order('id', { ascending: false })
      .limit(200)
    setEventos((data ?? []) as EventoHistorico[])
    setCarregando(false)
  }, [osId, usuario.lojaId])

  useEffect(() => {
    primeira.current = true
    setCarregando(true)
    setTudo(false)
    setEventos([])
  }, [osId])

  useEffect(() => {
    if (!osId) return
    const espera = primeira.current ? 0 : 1200
    primeira.current = false
    const t = setTimeout(carregar, espera)
    return () => clearTimeout(t)
  }, [osId, assinatura, carregar])

  const hoje = todayLocal()
  const lista = useMemo(() => eventos.map(e => paraTela(e, verValores, hoje, nomes)), [eventos, verValores, hoje, nomes])
  const temAbertura = eventos.some(e => e.acao === 'os_criada' || e.acao === 'os_checkin')

  return {
    carregando,
    eventos: tudo ? lista : lista.slice(0, 4),
    total: lista.length,
    tudo, setTudo,
    temAbertura,
  }
}

// ─────────────────────── Atividade da loja (dono) ───────────────────────

export type Periodo = 'hoje' | '7d' | '30d' | 'datas'
export const PERIODOS: { id: Periodo; nome: string }[] = [
  { id: 'hoje',  nome: 'Hoje' },
  { id: '7d',    nome: '7 dias' },
  { id: '30d',   nome: '30 dias' },
  { id: 'datas', nome: 'Escolher datas' },
]

const POR_PAGINA = 50

/** Meia-noite local de 'YYYY-MM-DD' (+ dias). */
function meiaNoite(dia: string, somar = 0) {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d + somar)
}

/** Tira o que quebraria o filtro do PostgREST. */
const limparBusca = (s: string) => s.replace(/[,()*%\\"'.:]/g, ' ').trim()

export function useAtividadeLoja() {
  const { usuario } = usePerfil()
  const navigate = useNavigate()
  const hoje = todayLocal()
  const nomes = useNomesDaEquipe(usuario.lojaId)

  const [pessoa, setPessoa] = useState('')
  const [tipo, setTipo] = useState<TipoHistorico | 'tudo'>('tudo')
  const [periodo, setPeriodo] = useState<Periodo>('7d')
  const [de, setDe] = useState(() => meiaNoite(hoje, -29).toLocaleDateString('sv-SE'))
  const [ate, setAte] = useState(hoje)
  const [busca, setBusca] = useState('')
  const [buscaFinal, setBuscaFinal] = useState('')

  const [eventos, setEventos] = useState<EventoHistorico[]>([])
  const [carregando, setCarregando] = useState(true)
  const [carregandoMais, setCarregandoMais] = useState(false)
  const [temMais, setTemMais] = useState(false)
  const [pessoas, setPessoas] = useState<{ id: string; nome: string }[]>([])
  const pedido = useRef(0)

  useEffect(() => {
    const t = setTimeout(() => setBuscaFinal(limparBusca(busca)), 400)
    return () => clearTimeout(t)
  }, [busca])

  useEffect(() => {
    supabase.from('usuarios').select('id, nome').eq('lojaId', usuario.lojaId).order('nome')
      .then(({ data }) => setPessoas((data ?? []) as { id: string; nome: string }[]))
  }, [usuario.lojaId])

  const intervalo = useMemo(() => {
    if (periodo === 'hoje') return { inicio: meiaNoite(hoje), fim: meiaNoite(hoje, 1) }
    if (periodo === '7d')   return { inicio: meiaNoite(hoje, -6), fim: meiaNoite(hoje, 1) }
    if (periodo === '30d')  return { inicio: meiaNoite(hoje, -29), fim: meiaNoite(hoje, 1) }
    const a = de <= ate ? de : ate
    const b = de <= ate ? ate : de
    return { inicio: meiaNoite(a), fim: meiaNoite(b, 1) }
  }, [periodo, hoje, de, ate])

  const buscar = useCallback(async (aPartirDe: number) => {
    let q = supabase
      .from('historico')
      .select('*')
      .eq('lojaId', usuario.lojaId)
      .gte('criadoEm', intervalo.inicio.toISOString())
      .lt('criadoEm', intervalo.fim.toISOString())
      .order('criadoEm', { ascending: false })
      .order('id', { ascending: false })
      .range(aPartirDe, aPartirDe + POR_PAGINA - 1)
    if (pessoa) q = q.eq('usuarioId', pessoa)
    if (tipo !== 'tudo') q = q.eq('tipo', tipo)
    if (buscaFinal) q = q.or(`alvoRotulo.ilike.*${buscaFinal}*,detalhe.ilike.*${buscaFinal}*,quem.ilike.*${buscaFinal}*`)
    const { data } = await q
    return (data ?? []) as EventoHistorico[]
  }, [usuario.lojaId, intervalo, pessoa, tipo, buscaFinal])

  useEffect(() => {
    const meu = ++pedido.current
    setCarregando(true)
    buscar(0).then(linhas => {
      if (meu !== pedido.current) return
      setEventos(linhas)
      setTemMais(linhas.length === POR_PAGINA)
      setCarregando(false)
    })
  }, [buscar])

  const carregarMais = async () => {
    setCarregandoMais(true)
    const linhas = await buscar(eventos.length)
    setEventos(ev => [...ev, ...linhas])
    setTemMais(linhas.length === POR_PAGINA)
    setCarregandoMais(false)
  }

  const porDia = useMemo(() => {
    const grupos = new Map<string, EventoNaTela[]>()
    for (const e of eventos) {
      const dia = diaLocal(e.criadoEm)
      grupos.set(dia, [...(grupos.get(dia) ?? []), paraTela(e, true, hoje, nomes)])
    }
    return [...grupos.entries()].map(([dia, lista]) => ({ dia, titulo: tituloDoDia(dia, hoje), eventos: lista }))
  }, [eventos, hoje, nomes])

  const abrirAlvo = (e: EventoNaTela) => {
    if (e.alvoTipo === 'os' && e.alvoId) navigate('/ordens', { state: { openOSId: e.alvoId } })
  }

  return {
    pessoa, setPessoa, pessoas,
    tipo, setTipo,
    periodo, setPeriodo, de, setDe, ate, setAte,
    busca, setBusca,
    carregando, carregandoMais, temMais, carregarMais,
    porDia, total: eventos.length,
    abrirAlvo,
  }
}
