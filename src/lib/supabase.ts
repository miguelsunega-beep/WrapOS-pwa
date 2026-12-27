import { createClient } from '@supabase/supabase-js';
import { travouPeloTeste } from './assinatura';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** Gravações que ainda não voltaram do banco (ver useListaDaLoja em dadosDaLoja.ts). */
let gravando = 0;
export const gravacoesPendentes = () => gravando;

/** Quando o banco barrou uma gravação porque o teste grátis venceu. Os avisos das telas perguntam logo em seguida (ver avisos.ts). */
let barrouEm = 0;
export const barradoPeloTeste = () => Date.now() - barrouEm < 3000;

/** Hora em que começou a última gravação que falhou (banco recusou ou caiu a internet). */
let falhaComecou = 0;
export const inicioDaFalha = () => falhaComecou;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  global: {
    fetch: async (pedido, opcoes) => {
      const metodo = (opcoes?.method ?? 'GET').toUpperCase();
      const endereco = typeof pedido === 'string' ? pedido : pedido instanceof URL ? pedido.href : pedido.url;
      const grava = metodo !== 'GET' && metodo !== 'HEAD' && endereco.includes('/rest/v1/');
      if (!grava) return fetch(pedido, opcoes);
      gravando++;
      const inicio = Date.now();
      try {
        const resposta = await fetch(pedido, opcoes);
        if (resposta.status === 400 && travouPeloTeste({ message: await resposta.clone().text().catch(() => '') })) barrouEm = Date.now();
        if (!resposta.ok) falhaComecou = inicio;
        return resposta;
      } catch (e) {
        falhaComecou = inicio;
        throw e;
      } finally { gravando--; }
    },
  },
});
