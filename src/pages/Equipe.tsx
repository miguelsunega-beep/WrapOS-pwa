import { useState } from 'react'
import { ChevronRight, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { Chave } from '../components/CampoRecebimento'
import { AcessosEquipe } from '../components/AcessosEquipe'
import { AtividadeLoja } from '../components/AtividadeLoja'
import { CAMPOS_META, useEquipe, type AbaEquipe } from '../hooks/useEquipe'

const CARTAO   = 'rounded-[14px] bg-surface-700 border border-ui-border shadow-card'
const campoCls = 'w-full h-12 rounded-[12px] border-2 border-ui-border bg-surface-700 px-3.5 text-[16px] font-semibold text-ui-text placeholder-gray-600 placeholder:font-medium focus:border-accent outline-none'
const ABA_LABEL: Record<AbaEquipe, string> = { equipe: 'Pessoas', metas: 'Metas', acessos: 'Acessos', atividade: 'Atividade' }

export function Equipe() {
  const e = useEquipe()
  const [pessoaAberta, setPessoaAberta]     = useState(false)
  const [confirmando, setConfirmando]       = useState(false)
  const [mudandoMetas, setMudandoMetas]     = useState(false)

  const novaPessoa = () => { e.prepararNovo(); setConfirmando(false); setPessoaAberta(true) }
  const fechar = () => { setPessoaAberta(false); setConfirmando(false) }

  return (
    <div className="px-4 pt-3.5 pb-6 md:p-6 space-y-3.5 md:space-y-5 min-h-full">
      <div className="flex items-center justify-between gap-3 min-h-[44px]">
        <h1 className="text-2xl font-extrabold tracking-tight text-ui-text">Equipe</h1>
        {e.aba === 'equipe' && e.pessoas.length > 0 && (
          <Button onClick={novaPessoa} className="h-11 md:h-10"><Plus size={16} strokeWidth={2.4} /> Nova pessoa</Button>
        )}
        {e.aba === 'metas' && (
          <Button onClick={() => { e.resetMetaForm(); setMudandoMetas(true) }} className="h-11 md:h-10"><Pencil size={15} /> Mudar metas</Button>
        )}
      </div>

      <div className="grid gap-0.5 p-[3px] rounded-[13px] bg-surface-500 md:max-w-[440px]" style={{ gridTemplateColumns: `repeat(${e.abas.length}, minmax(0, 1fr))` }}>
        {e.abas.map(a => (
          <button
            key={a}
            onClick={() => e.setAba(a)}
            aria-pressed={e.aba === a}
            className={`h-[38px] rounded-[10px] text-[14px] font-bold transition-colors ${e.aba === a ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-400'}`}
          >
            {ABA_LABEL[a]}
          </button>
        ))}
      </div>

      {/* ── Pessoas ── */}
      {e.aba === 'equipe' && (e.pessoas.length === 0 ? (
        <div className={`${CARTAO} px-5 py-10 flex flex-col items-center text-center`}>
          <Users size={34} className="text-gray-600 mb-3" />
          <p className="text-[17px] font-extrabold text-ui-text">Quem faz os serviços?</p>
          <p className="text-[14px] text-gray-500 mt-1 mb-5 max-w-[340px]">Cadastre quem trabalha na loja pra saber quem fez cada carro e quanto cada um rendeu no mês.</p>
          <Button onClick={novaPessoa} className="h-12 px-5 !text-[15px]"><Plus size={17} strokeWidth={2.4} /> Nova pessoa</Button>
        </div>
      ) : (
        <>
          <section className={`${CARTAO} overflow-hidden divide-y divide-ui-border`}>
            {e.pessoas.map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => { e.prepararEditar(p); setConfirmando(false); setPessoaAberta(true) }}
                className="w-full grid grid-cols-[44px_minmax(0,1fr)_auto_16px] items-center gap-3 px-3.5 md:px-4 py-3 text-left active:bg-surface-600 md:hover:bg-surface-600 transition-colors"
              >
                <span className={`w-11 h-11 rounded-full ${p.ativo ? 'bg-accent/10 text-accent' : 'bg-surface-600 text-gray-500'} flex items-center justify-center text-[14px] font-extrabold`}>{p.iniciais}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-[15px] font-bold text-ui-text"><span className="truncate">{p.nome}</span>{!p.ativo && <Badge label="Inativo" />}</span>
                  <span className="block text-[13px] text-gray-500 truncate">
                    {[p.especialidades.join(', '), p.comissaoPadrao > 0 ? `comissão ${String(p.comissaoPadrao).replace('.', ',')}%` : ''].filter(Boolean).join(' · ') || 'Toque pra completar'}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-[15px] font-extrabold text-ui-text whitespace-nowrap">{p.faturadoStr}</span>
                  <span className="block text-[13px] text-gray-500 whitespace-nowrap">{p.feitos} {p.feitos === 1 ? 'serviço' : 'serviços'}</span>
                </span>
                <ChevronRight size={16} className="text-gray-600" />
              </button>
            ))}
          </section>
          <p className="text-[13px] text-gray-500">
            Serviços concluídos em {e.mesNome} por quem está como responsável.
            {e.semResponsavel > 0 && ` ${e.semResponsavel} ${e.semResponsavel === 1 ? 'ficou' : 'ficaram'} sem ninguém marcado.`}
          </p>
        </>
      ))}

      {/* ── Metas ── */}
      {e.aba === 'metas' && (
        <>
          <p className="text-[14px] text-gray-500 first-letter:uppercase">
            {e.mesNome}, {e.diasRestantes === 0 ? 'último dia' : e.diasRestantes === 1 ? 'falta 1 dia' : `faltam ${e.diasRestantes} dias`}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            {e.metaCards.map(m => (
              <section key={m.campo} aria-label={m.titulo} className={`${CARTAO} p-4`}>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[14px] font-semibold text-gray-400">{m.titulo}</h2>
                  {m.pct !== null && <p className={`text-[15px] font-extrabold ${m.pct >= 100 ? 'text-emerald-400' : 'text-ui-text'}`}>{m.pct}%</p>}
                </div>
                <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-ui-text">
                  <span data-valor="atual">{m.atual}</span>
                  {m.pct !== null && <span className="text-[14px] font-semibold tracking-normal text-gray-500"> de {m.meta}</span>}
                </p>
                {m.pct !== null ? (
                  <>
                    <div className="mt-2 h-2 rounded-full bg-surface-500 overflow-hidden" aria-hidden>
                      <div className="h-full rounded-full" style={{ width: `${Math.min(m.pct, 100)}%`, background: m.pct >= 100 ? 'var(--wrap-ok)' : 'var(--wrap-accent)' }} />
                    </div>
                    <p className={`mt-2 text-[13px] font-semibold ${m.pct >= 100 ? 'text-emerald-400' : 'text-gray-500'}`}>{m.falta}</p>
                  </>
                ) : <p className="mt-1 text-[13px] text-gray-500">Sem meta definida</p>}
              </section>
            ))}
          </div>
        </>
      )}

      {e.aba === 'acessos' && <AcessosEquipe />}
      {e.aba === 'atividade' && <AtividadeLoja />}

      {/* ── Pessoa ── */}
      <Modal
        isOpen={pessoaAberta}
        onClose={fechar}
        title={e.editando ? e.form.nome || 'Pessoa' : 'Nova pessoa'}
        size="sm"
        rodape={confirmando ? (
          <div>
            <p className="text-[15px] font-semibold text-ui-text mb-3">
              {e.servicosDoEditando > 0
                ? `Tem ${e.servicosDoEditando} ${e.servicosDoEditando === 1 ? 'serviço' : 'serviços'} no nome dessa pessoa. Se ela só saiu da loja, desligue “Trabalha na loja” em vez de excluir.`
                : 'Excluir essa pessoa? Não dá pra desfazer.'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="secondary" className="h-12" onClick={() => setConfirmando(false)}>Voltar</Button>
              <Button variant="danger" className="h-12" onClick={() => { e.excluirPessoa(); fechar() }}>Excluir</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2.5">
            {e.editando && (
              <button type="button" onClick={() => setConfirmando(true)} aria-label="Excluir pessoa" className="w-[52px] h-[52px] rounded-[14px] flex items-center justify-center bg-red-500/10 text-red-400 shrink-0"><Trash2 size={19} /></button>
            )}
            <ActionButton onClick={() => { if (!e.salvarPessoa()) return false; fechar() }} disabled={!e.form.nome.trim()} size="xl" className="flex-1">
              {e.form.nome.trim() ? 'Salvar' : 'Falta o nome'}
            </ActionButton>
          </div>
        )}
      >
        <div className="space-y-5">
          <label className="block">
            <span className="block text-[13px] font-semibold text-gray-500 mb-1">Nome</span>
            <input autoFocus={!e.editando} autoComplete="off" value={e.form.nome} onChange={ev => e.setForm(f => ({ ...f, nome: ev.target.value }))} placeholder="Nome da pessoa" className={campoCls} />
          </label>
          <div>
            <p className="text-[13px] font-semibold text-gray-500 mb-1.5">O que faz</p>
            <div className="flex flex-wrap gap-2">
              {e.especialidades.map(x => {
                const ativo = e.form.especialidades.includes(x)
                return (
                  <button key={x} type="button" aria-pressed={ativo} onClick={() => e.alternarEspecialidade(x)}
                    className={`min-h-[44px] px-3.5 rounded-[12px] border-2 text-[14px] font-bold transition-colors ${ativo ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text md:hover:border-gray-500'}`}>
                    {x}
                  </button>
                )
              })}
            </div>
          </div>
          <label className="block">
            <span className="block text-[13px] font-semibold text-gray-500 mb-1">Comissão <span className="font-medium">(se tiver)</span></span>
            <span className="relative block max-w-[150px]">
              <input inputMode="decimal" autoComplete="off" value={e.form.comissao} onChange={ev => e.setForm(f => ({ ...f, comissao: ev.target.value.replace(/[^\d.,]/g, '') }))} placeholder="0" aria-label="Comissão em %" className={`${campoCls} pr-10`} />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[16px] font-bold text-gray-500 pointer-events-none">%</span>
            </span>
          </label>
          <label className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer select-none">
            <span>
              <span className="block text-[15px] font-bold text-ui-text">Trabalha na loja</span>
              <span className="block text-[13px] text-gray-500">Desligado, não aparece mais pra escolher na OS.</span>
            </span>
            <Chave ligada={e.form.ativo} onChange={ativo => e.setForm(f => ({ ...f, ativo }))} />
          </label>
        </div>
      </Modal>

      {/* ── Metas do mês ── */}
      <Modal
        isOpen={mudandoMetas}
        onClose={() => setMudandoMetas(false)}
        title="Metas do mês"
        size="sm"
        rodape={<ActionButton onClick={() => { e.salvarMeta(); setMudandoMetas(false) }} size="xl" className="w-full">Salvar metas</ActionButton>}
      >
        <div className="space-y-4">
          {CAMPOS_META.map(m => (
            <label key={m.campo} className="block">
              <span className="block text-[13px] font-semibold text-gray-500 mb-1">{m.titulo}</span>
              <span className="relative block">
                {m.dinheiro && <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-gray-500 pointer-events-none">R$</span>}
                <input
                  inputMode={m.dinheiro ? 'decimal' : 'numeric'} autoComplete="off" placeholder="sem meta" value={e.metaForm[m.campo]}
                  onChange={ev => e.setMetaForm(f => ({ ...f, [m.campo]: ev.target.value.replace(m.dinheiro ? /[^\d.,]/g : /\D/g, '') }))}
                  className={`${campoCls} ${m.dinheiro ? 'pl-11' : ''}`}
                />
              </span>
            </label>
          ))}
        </div>
      </Modal>
    </div>
  )
}
