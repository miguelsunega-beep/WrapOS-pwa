import { Check, Plus } from 'lucide-react'
import { Button } from './Button'
import { useEscolherServicos } from '../hooks/useEscolherServicos'

interface EscolherServicosProps {
  /** Chamado depois de gravar, com a quantidade de serviços adicionados. */
  onConcluido?: (quantos: number) => void
  /** Texto do botão de salvar quando nada foi escolhido ainda. */
  rotuloVazio?: string
  /** Classes de altura/rolagem só da lista (o botão de salvar fica sempre à vista). */
  classeLista?: string
  /** Ocupa a altura do pai: a lista rola e o rodapé fica preso embaixo. */
  preencher?: boolean
  /** Texto do botão de salvar com N escolhidos (padrão: "Adicionar N serviços"). */
  rotuloSalvar?: (quantos: number) => string
}

/**
 * Lista de modelos prontos de serviço pra loja marcar os que faz (preço
 * opcional). Usada na janela de boas-vindas e dentro da Nova OS quando a loja
 * ainda não tem nenhum serviço.
 */
const rotuloPadrao = (n: number) => n === 1 ? 'Adicionar 1 serviço' : `Adicionar ${n} serviços`

export function EscolherServicos({
  onConcluido, rotuloVazio = 'Escolha os serviços', classeLista = '', preencher = false, rotuloSalvar = rotuloPadrao,
}: EscolherServicosProps) {
  const {
    grupos, extras,
    jaCadastrados, estaEscolhido, precoDe,
    alternar, setPreco,
    outroNome, setOutroNome, adicionarOutro,
    quantos, salvar,
  } = useEscolherServicos(onConcluido)

  const linha = (nome: string, dica?: string) => {
    const cadastrado = jaCadastrados(nome)
    const sel = cadastrado || estaEscolhido(nome)
    return (
      <div
        key={nome}
        className={`flex items-center justify-between gap-2 p-3 rounded-xl border transition-all ${
          cadastrado
            ? 'border-ui-border bg-surface-700 opacity-60'
            : sel
              ? 'border-accent/60 bg-accent/8 ring-1 ring-accent/20'
              : 'border-ui-border bg-surface-700 hover:border-gray-500'
        }`}
      >
        <button
          type="button"
          onClick={() => alternar(nome)}
          disabled={cadastrado}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left disabled:cursor-default"
        >
          <span className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all shrink-0 ${sel ? 'bg-accent border-accent' : 'border-gray-600'}`}>
            {sel && <Check size={12} className="text-white" />}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-ui-text leading-snug">{nome}</span>
            {cadastrado
              ? <span className="block text-[11px] text-gray-500">Já está no seu catálogo</span>
              : dica && <span className="block text-[11px] text-gray-500 truncate">{dica}</span>}
          </span>
        </button>
        {sel && !cadastrado && (
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[12px] text-gray-500">R$</span>
            <input
              type="number" min={0} step={10} inputMode="decimal"
              value={precoDe(nome)}
              onChange={e => setPreco(nome, e.target.value)}
              placeholder="Preço"
              aria-label={`Preço de ${nome}`}
              className="w-[88px] bg-surface-600 border border-ui-border rounded-lg px-2 py-1.5 text-sm text-right text-ui-text placeholder-gray-500 focus:border-accent/50 outline-none"
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={preencher ? 'flex flex-col h-full min-h-0 gap-4' : 'space-y-4'}>
      <div className={`space-y-4 ${preencher ? 'flex-1 min-h-0 overflow-y-auto pr-2 -mr-2' : ''} ${classeLista}`}>
      {grupos.map(g => (
        <section key={g.grupo} className="space-y-2">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">{g.grupo}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {g.modelos.map(m => linha(m.nome, m.dica))}
          </div>
        </section>
      ))}

      {extras.length > 0 && (
        <section className="space-y-2">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Seus serviços</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {extras.map(nome => linha(nome))}
          </div>
        </section>
      )}

      {/* Outro serviço que não está na lista */}
      <section className="space-y-2">
        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Faz outro serviço?</p>
        <div className="flex gap-2">
          <input
            value={outroNome}
            onChange={e => setOutroNome(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarOutro() } }}
            placeholder="Ex: Envelopamento de Moto"
            className="flex-1 min-w-0 bg-surface-700 border border-ui-border rounded-lg px-3 py-2 text-sm text-ui-text placeholder-gray-500 focus:border-accent/50 outline-none"
          />
          <Button type="button" variant="secondary" onClick={adicionarOutro} disabled={!outroNome.trim()}>
            <Plus size={14} /> Incluir
          </Button>
        </div>
      </section>
      </div>

      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-3 border-t border-ui-border">
        <p className="text-[11px] text-gray-500">
          Preço é opcional. Dá pra mudar tudo depois em Configurações.
        </p>
        <Button type="button" onClick={salvar} disabled={quantos === 0} className="w-full sm:w-auto shrink-0 whitespace-nowrap">
          <Check size={14} />
          {quantos === 0 ? rotuloVazio : rotuloSalvar(quantos)}
        </Button>
      </div>
    </div>
  )
}
