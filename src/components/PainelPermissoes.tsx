import { Check, Lock } from 'lucide-react'
import {
  GRUPOS_PERMISSOES, MODELOS, SEMPRE, SO_DONO, alternar, nomeDoAcesso,
  type Permissao,
} from '../lib/permissoes'

/**
 * O painel do dono: escolhe um modelo pronto e liga/desliga o que a pessoa
 * pode fazer. Mexeu em qualquer chave, vira "Personalizado".
 */
export function PainelPermissoes({ valor, onChange }: { valor: Permissao[]; onChange: (p: Permissao[]) => void }) {
  const nome = nomeDoAcesso(false, valor)
  const modelo = MODELOS.find(m => m.nome === nome)

  return (
    <div className="space-y-4">
      {/* Modelos prontos */}
      <div>
        <p className="text-[12px] font-semibold text-gray-500 mb-1.5">Começar com um modelo</p>
        <div className="grid grid-cols-3 gap-1.5">
          {MODELOS.map(m => {
            const ativo = modelo?.id === m.id
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChange([...m.permissoes])}
                className="h-10 rounded-[10px] text-[13.5px] font-bold border-2 transition-colors"
                style={ativo
                  ? { borderColor: 'var(--wrap-accent)', background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.08)', color: 'var(--wrap-accent)' }
                  : { borderColor: 'var(--wrap-border)', background: 'var(--wrap-surface)', color: 'var(--wrap-text)' }}
              >
                {m.nome}
              </button>
            )
          })}
        </div>
        <p className="text-[12px] text-gray-500 mt-1.5">
          {modelo ? modelo.resumo : <><b className="text-ui-text">Personalizado:</b> você ajustou as permissões dessa pessoa.</>}
        </p>
      </div>

      {/* Chaves */}
      {GRUPOS_PERMISSOES.map(g => (
        <div key={g.titulo}>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-500 mb-1.5">{g.titulo}</p>
          <div className="rounded-[12px] border border-ui-border divide-y divide-ui-border overflow-hidden">
            {g.itens.map(item => {
              const ligado = valor.includes(item.chave)
              return (
                <button
                  key={item.chave}
                  type="button"
                  role="switch"
                  aria-checked={ligado}
                  onClick={() => onChange(alternar(valor, item.chave, !ligado))}
                  className="w-full flex items-center gap-3 px-3.5 py-3 text-left bg-surface-800 hover:bg-surface-700 transition-colors"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-ui-text">{item.nome}</span>
                    <span className="block text-[12px] text-gray-500 leading-snug">{item.descricao}</span>
                  </span>
                  <span
                    className="relative w-11 h-[26px] rounded-full shrink-0 transition-colors"
                    style={{ background: ligado ? 'var(--wrap-accent)' : 'var(--wrap-border2)' }}
                  >
                    <span
                      className="absolute top-[3px] w-5 h-5 rounded-full bg-white shadow transition-all"
                      style={{ left: ligado ? 21 : 3 }}
                    />
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}

      {/* O que não depende de chave */}
      <div className="rounded-[12px] p-3 space-y-1.5" style={{ background: 'var(--wrap-surface2)' }}>
        <p className="flex items-start gap-2 text-[12px] text-gray-500">
          <Check size={14} className="mt-px shrink-0" style={{ color: 'var(--wrap-ok)' }} /> {SEMPRE}
        </p>
        <p className="flex items-start gap-2 text-[12px] text-gray-500">
          <Lock size={13} className="mt-px shrink-0" /> {SO_DONO}
        </p>
      </div>
    </div>
  )
}
