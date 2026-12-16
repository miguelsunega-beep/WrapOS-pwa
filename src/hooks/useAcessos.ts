import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { useApp } from '../context/AppContext'
import { usePerfil } from '../context/PerfilContext'
import { nomeDoAcesso, normalizar, type Permissao } from '../lib/permissoes'

/**
 * Equipe → Acessos (só o dono): quem entra no sistema, convites e o que cada
 * um pode fazer. Leitura direta das tabelas (RLS deixa o dono ver a loja
 * dele); toda escrita passa por função do banco (migration 028), que confere
 * se quem chama é o dono da mesma loja.
 */

export interface Acesso {
  id:           string
  nome:         string
  email:        string
  dono:         boolean
  permissoes:   Permissao[]
  /** "Dono", "Gerente", "Atendente", "Técnico" ou "Personalizado". */
  nomeAcesso:   string
  ativo:        boolean
  instaladorId: string | null
  desde:        string
  voce:         boolean
}

export interface ConvitePendente {
  id:           string
  nome:         string
  permissoes:   Permissao[]
  nomeAcesso:   string
  instaladorId: string | null
  token:        string
  expiraEm:     string
  /** Dias até vencer (0 ou menos = vencido). */
  dias:         number
}

const DIA = 86_400_000

export const linkDoConvite = (token: string) => `${window.location.origin}/convite/${token}`

export function mensagemConvite(nome: string, nomeLoja: string, token: string) {
  const primeiro = nome.trim().split(/\s+/)[0] ?? ''
  return `Oi ${primeiro}! Te convidei pra usar o WrapOS da ${nomeLoja}. `
    + `Cria teu acesso por aqui (vale 7 dias): ${linkDoConvite(token)}`
}

export const linkWhatsApp = (texto: string) => `https://wa.me/?text=${encodeURIComponent(texto)}`

export const iniciais = (nome: string) =>
  nome.trim().split(/\s+/).map(p => p[0] ?? '').slice(0, 2).join('').toUpperCase() || '?'

/** Mensagem do banco → texto pra pessoa (as funções da 028 levantam erros em português). */
function erroLegivel(e: { message?: string } | null, padrao: string) {
  const m = e?.message ?? ''
  return /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(m) && !/[_()]/.test(m) ? m : padrao
}

export function useAcessos() {
  const { usuario } = usePerfil()
  const { instaladores, configuracoes } = useApp()
  const lojaId = usuario.lojaId

  const [acessos,    setAcessos]    = useState<Acesso[]>([])
  const [convites,   setConvites]   = useState<ConvitePendente[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando,   setSalvando]   = useState(false)

  const carregar = useCallback(async () => {
    const [u, c] = await Promise.all([
      supabase.from('usuarios').select('*').eq('lojaId', lojaId).order('createdAt', { ascending: true }),
      supabase.from('convites').select('*').eq('lojaId', lojaId)
        .is('usadoEm', null).is('canceladoEm', null).order('createdAt', { ascending: false }),
    ])
    if (u.error || c.error) toast.error('Não foi possível carregar os acessos da loja.')

    const agora = Date.now()
    setAcessos((u.data ?? []).map(r => {
      const dono = r.role === 'OWNER'
      const permissoes = normalizar(r.permissoes as string[] | null)
      return {
        id:           String(r.id),
        nome:         String(r.nome ?? ''),
        email:        String(r.email ?? ''),
        dono,
        permissoes,
        nomeAcesso:   nomeDoAcesso(dono, permissoes),
        ativo:        r.ativo !== false,
        instaladorId: (r.instaladorId as string | null) ?? null,
        desde:        String(r.createdAt ?? '').slice(0, 10),
        voce:         r.id === usuario.id,
      }
    }))
    setConvites((c.data ?? []).map(r => {
      const permissoes = normalizar(r.permissoes as string[] | null)
      return {
        id:           String(r.id),
        nome:         String(r.nome ?? ''),
        permissoes,
        nomeAcesso:   nomeDoAcesso(false, permissoes),
        instaladorId: (r.instaladorId as string | null) ?? null,
        token:        String(r.token),
        expiraEm:     String(r.expiraEm),
        dias:         Math.ceil((new Date(String(r.expiraEm)).getTime() - agora) / DIA),
      }
    }))
    setCarregando(false)
  }, [lojaId, usuario.id])

  useEffect(() => { void carregar() }, [carregar])

  const ativos      = useMemo(() => acessos.filter(a => a.ativo), [acessos])
  const desativados = useMemo(() => acessos.filter(a => !a.ativo), [acessos])

  const nomeInstalador = (id: string | null) => (id ? instaladores.find(i => i.id === id)?.nome ?? null : null)

  /** Instaladores que ainda não estão ligados a ninguém (pra ligar ao login da pessoa). */
  const instaladoresLivres = (manter?: string | null) => {
    const usados = new Set([
      ...acessos.filter(a => a.ativo).map(a => a.instaladorId),
      ...convites.map(c => c.instaladorId),
    ].filter(Boolean))
    return instaladores.filter(i => i.ativo && (!usados.has(i.id) || i.id === manter))
  }

  // ── Escritas (funções do banco) ─────────────────────────────
  async function criarConvite(nome: string, permissoes: Permissao[], instaladorId: string | null): Promise<ConvitePendente | null> {
    setSalvando(true)
    const lista = normalizar(permissoes)
    const { data, error } = await supabase.rpc('criar_convite', {
      p_nome: nome.trim(), p_permissoes: lista, p_instalador_id: instaladorId,
    })
    setSalvando(false)
    const linha = Array.isArray(data) ? data[0] : data
    if (error || !linha) {
      toast.error(erroLegivel(error, 'Não foi possível criar o convite. Tente de novo.'))
      return null
    }
    await carregar()
    return {
      id: String(linha.id), nome: nome.trim(), permissoes: lista, nomeAcesso: nomeDoAcesso(false, lista),
      instaladorId, token: String(linha.token), expiraEm: String(linha.expiraEm), dias: 7,
    }
  }

  async function cancelarConvite(id: string) {
    const { error } = await supabase.rpc('cancelar_convite', { p_convite_id: id })
    if (error) { toast.error(erroLegivel(error, 'Não foi possível cancelar o convite.')); return }
    setConvites(cs => cs.filter(c => c.id !== id))
    toast('Convite cancelado. O link não funciona mais.')
  }

  async function alterarAcesso(
    acesso: Acesso,
    mudanca: { permissoes?: Permissao[]; ativo?: boolean; instaladorId?: string | null },
  ): Promise<boolean> {
    setSalvando(true)
    const { error } = await supabase.rpc('alterar_acesso', {
      p_usuario_id:    acesso.id,
      p_permissoes:    normalizar(mudanca.permissoes ?? acesso.permissoes),
      p_ativo:         mudanca.ativo ?? acesso.ativo,
      p_instalador_id: mudanca.instaladorId !== undefined ? mudanca.instaladorId : acesso.instaladorId,
    })
    setSalvando(false)
    if (error) { toast.error(erroLegivel(error, 'Não foi possível salvar. Tente de novo.')); return false }
    await carregar()
    if (mudanca.ativo === false)     toast(`${acesso.nome} não tem mais acesso à loja.`)
    else if (mudanca.ativo === true) toast.success(`${acesso.nome} voltou a ter acesso.`)
    else                             toast.success('Acesso atualizado. No celular dele, muda assim que ele abrir o app de novo.')
    return true
  }

  /**
   * Manda pro email do funcionário o mesmo link de "Esqueci minha senha" da
   * tela de login. O dono não vê nem escolhe a senha: quem abre o email cria
   * uma nova. Funciona pra quem está na loja (o link só troca a senha).
   */
  async function mandarLinkSenha(acesso: Acesso): Promise<boolean> {
    const urlApp = import.meta.env.DEV ? window.location.origin : 'https://wrap-os-pwa.vercel.app'
    const { error } = await supabase.auth.resetPasswordForEmail(acesso.email, {
      redirectTo: `${urlApp}/redefinir-senha`,
    })
    if (error) {
      toast.error(
        /rate limit|security purposes|too many/i.test(error.message)
          ? 'Muitos emails seguidos. Espere alguns minutos e tente de novo.'
          : 'Não foi possível mandar o link agora. Tente de novo.',
      )
      return false
    }
    toast.success(`Link mandado pro email de ${acesso.nome.split(' ')[0]}.`)
    return true
  }

  async function copiarLink(token: string) {
    try {
      await navigator.clipboard.writeText(linkDoConvite(token))
      toast.success('Link copiado.')
    } catch {
      toast.error('Não deu pra copiar. Segure o link e copie na mão.')
    }
  }

  return {
    carregando, salvando,
    ativos, desativados, convites,
    nomeLoja: configuracoes.nomeLoja,
    nomeInstalador, instaladoresLivres,
    criarConvite, cancelarConvite, alterarAcesso, copiarLink, mandarLinkSenha,
  }
}
