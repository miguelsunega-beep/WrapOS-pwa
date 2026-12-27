/**
 * Imprime com uma classe no body só enquanto a impressão está aberta: é ela que
 * diz, em index.css, o que sai no papel. No tema escuro, o papel sai no claro.
 */
export function imprimir(classe: 'imprimindo-orcamento' | 'imprimindo-relatorio' | 'imprimindo-checklist') {
  const { classList: raiz } = document.documentElement
  const escuro = raiz.contains('dark')
  const limpar = () => {
    document.body.classList.remove(classe)
    if (escuro) raiz.add('dark')
    window.removeEventListener('afterprint', limpar)
  }
  document.body.classList.add(classe)
  raiz.remove('dark')
  window.addEventListener('afterprint', limpar)
  window.print()
}
