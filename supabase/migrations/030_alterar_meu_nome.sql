-- 030 — Cada pessoa muda o próprio nome (dez/2026)
--
-- usuarios não aceita escrita pela API (WITH CHECK false desde a 023 / sem
-- policy de escrita desde a 028). O nome muda só por esta função, e só o da
-- própria pessoa logada e ativa. Espaços extras saem; 2 a 60 caracteres.

CREATE OR REPLACE FUNCTION public.alterar_meu_nome(p_nome text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Faça login de novo.';
  END IF;
  IF length(v_nome) < 2 OR length(v_nome) > 60 THEN
    RAISE EXCEPTION 'O nome precisa ter de 2 a 60 letras.';
  END IF;
  UPDATE usuarios SET nome = v_nome
   WHERE "authUserId" = auth.uid()::text AND ativo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não encontrei seu cadastro.';
  END IF;
  RETURN v_nome;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.alterar_meu_nome(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alterar_meu_nome(text) TO authenticated;

-- Correção pontual (pedido do Miguel em 17/12/2026): a conta da Germany foi
-- criada à mão como teste em 20/07 com o nome "Germany (teste)".
UPDATE public.usuarios SET nome = 'Germany'
 WHERE email = 'germany@gmail.com' AND nome = 'Germany (teste)';
