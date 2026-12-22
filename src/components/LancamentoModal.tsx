import { Modal } from './Modal'
import { ActionButton } from './ActionButton'
import { DateField } from './DateField'
import { FORMAS_PAGAMENTO, type useFinanceiro } from '../hooks/useFinanceiro'
import { nomeCategoria } from '../lib/categorias'
import { reaisCurto } from '../lib/dinheiro'

const EXEMPLO: Record<string, string> = {
  OS: 'Ex.: lavagem avulsa', Adiantamento: 'Ex.: sinal do PPF do Jetta', Estoque: 'Ex.: shampoo e panos', Folha: 'Ex.: diária do ajudante',
  Aluguel: 'Ex.: galpão', Marketing: 'Ex.: anúncio no Instagram', Utilities: 'Ex.: conta de luz', 'Manutenção': 'Ex.: conserto do compressor',
}

const chipCls = (ativo: boolean) =>
  `min-h-[44px] px-3.5 rounded-[12px] border-2 text-[14px] font-bold transition-colors ${
    ativo ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text active:bg-surface-600 md:hover:border-gray-500'}`

const Titulo = ({ children, extra }: { children: string; extra?: string }) => (
  <p className="text-[14px] font-bold text-ui-text mb-2">{children}{extra && <span className="font-medium text-gray-500"> {extra}</span>}</p>
)

/** Lançar no caixa: valor, do que é e pronto. O resto já vem no jeito mais comum (hoje, PIX). */
export function LancamentoModal({ fin, aberto, onClose }: { fin: ReturnType<typeof useFinanceiro>; aberto: boolean; onClose: () => void }) {
  const { form, setForm, setTipo, categorias, valorForm, hoje, ontem } = fin
  const diaMes = new Date(form.data + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const outroDia = form.data !== hoje && form.data !== ontem

  return (
    <Modal
      isOpen={aberto}
      onClose={onClose}
      title="Lançar no caixa"
      size="md"
      rodape={
        <ActionButton
          onClick={() => { if (!fin.salvarLancamento()) return false; onClose() }}
          disabled={valorForm <= 0}
          size="xl"
          className="w-full"
        >
          {valorForm <= 0 ? 'Falta o valor' : `Lançar ${form.tipo === 'entrada' ? 'entrada' : 'saída'} de ${reaisCurto(valorForm)}`}
        </ActionButton>
      }
    >
      <div className="space-y-5">
        <div role="radiogroup" aria-label="Entrou ou saiu" className="grid grid-cols-2 gap-1 p-1 rounded-[13px] bg-surface-600">
          {(['saida', 'entrada'] as const).map(t => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={form.tipo === t}
              onClick={() => setTipo(t)}
              className={`h-11 rounded-[10px] text-[15px] font-bold transition-colors ${
                form.tipo === t ? 'bg-surface-800 shadow-sm ' + (t === 'entrada' ? 'text-emerald-400' : 'text-red-400') : 'text-gray-500'}`}
            >
              {t === 'entrada' ? 'Entrou' : 'Saiu'}
            </button>
          ))}
        </div>

        <label className="relative block">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[20px] font-extrabold text-gray-500 pointer-events-none">R$</span>
          <input
            autoFocus
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label="Valor"
            placeholder="0"
            value={form.valor}
            onChange={e => setForm(f => ({ ...f, valor: e.target.value.replace(/[^\d.,]/g, '') }))}
            className="w-full h-[60px] rounded-[14px] border-2 border-ui-border bg-surface-700 pl-14 pr-4 !text-[26px] font-extrabold text-ui-text placeholder-gray-600 focus:border-accent outline-none"
          />
        </label>

        <div>
          <Titulo>{form.tipo === 'entrada' ? 'De quê?' : 'Com o quê?'}</Titulo>
          <div role="radiogroup" aria-label="Categoria" className="flex flex-wrap gap-2">
            {categorias.map(c => (
              <button key={c} type="button" role="radio" aria-checked={form.categoria === c} onClick={() => setForm(f => ({ ...f, categoria: c }))} className={chipCls(form.categoria === c)}>
                {nomeCategoria(c)}
              </button>
            ))}
          </div>
          <input
            type="text"
            autoComplete="off"
            aria-label="Descrição"
            placeholder={EXEMPLO[form.categoria] ?? 'Detalhe (se quiser)'}
            value={form.descricao}
            onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
            className="mt-2.5 w-full h-12 rounded-[12px] border-2 border-ui-border bg-surface-700 px-3.5 text-[16px] font-semibold text-ui-text placeholder-gray-600 placeholder:font-medium focus:border-accent outline-none"
          />
        </div>

        <div>
          <Titulo>Quando?</Titulo>
          <div className="flex gap-2">
            <button type="button" aria-pressed={form.data === hoje} onClick={() => setForm(f => ({ ...f, data: hoje }))} className={chipCls(form.data === hoje)}>Hoje</button>
            <button type="button" aria-pressed={form.data === ontem} onClick={() => setForm(f => ({ ...f, data: ontem }))} className={chipCls(form.data === ontem)}>Ontem</button>
            <DateField value={form.data} onChange={data => setForm(f => ({ ...f, data }))} rotulo={outroDia ? diaMes : 'Outro dia'} className={chipCls(outroDia)} />
          </div>
        </div>

        <div>
          <Titulo>{form.tipo === 'entrada' ? 'Como recebeu?' : 'Como pagou?'}</Titulo>
          <div role="radiogroup" aria-label="Forma de pagamento" className="flex flex-wrap gap-2">
            {FORMAS_PAGAMENTO.map(f => (
              <button key={f.valor} type="button" role="radio" aria-checked={form.formaPagamento === f.valor} onClick={() => setForm(x => ({ ...x, formaPagamento: f.valor }))} className={chipCls(form.formaPagamento === f.valor)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}
