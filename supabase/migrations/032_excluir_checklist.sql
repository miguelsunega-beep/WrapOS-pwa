-- 032 — Excluir o checklist de entrada (dez/2026)
--
-- Quem tem a permissão "Excluir" apaga o checklist de uma OS da própria loja. O que
-- tinha nele fica no histórico da OS (quem apagou, quando e o conteúdo). As fotos o app
-- tira do balde logo depois: a regra checklist_fotos_descartar (031) já deixa, porque
-- nenhum checklist salvo usa mais elas.

GRANT DELETE ON public.checklists TO authenticated;
DROP POLICY IF EXISTS checklists_excluir ON public.checklists;
CREATE POLICY checklists_excluir ON public.checklists FOR DELETE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()) AND (SELECT app_pode('excluir')));

-- Só registra quando foi uma pessoa que excluiu o checklist. Junto com a OS (cascade)
-- ou na limpeza de 5 anos, não: a exclusão da OS já tem a linha dela.
CREATE OR REPLACE FUNCTION public.app_hist_checklist_excluido() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_rot text;
  v_det text;
BEGIN
  BEGIN
    IF auth.uid() IS NULL THEN RETURN NULL; END IF;
    SELECT 'OS #' || o.numero,
           concat_ws(' · ', nullif(c.nome, ''), nullif(trim(concat_ws(' ', v.marca, v.modelo)), ''), nullif(v.placa, ''))
      INTO v_rot, v_det
      FROM ordens_servico o
      LEFT JOIN clientes c ON c."lojaId" = o."lojaId" AND c.id = o."clienteId"
      LEFT JOIN veiculos v ON v."lojaId" = o."lojaId" AND v.id = o."veiculoId"
     WHERE o."lojaId" = OLD."lojaId" AND o.id = OLD."osId";
    IF v_rot IS NULL THEN RETURN NULL; END IF;
    PERFORM app_registrar(OLD."lojaId", 'os', 'checklist_excluido', 'os', OLD."osId", v_rot, v_det,
      jsonb_build_object('antes', OLD.dados, 'feitoPor', OLD."feitoPor", 'feitoEm', OLD."feitoEm"), true);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (checklist excluido): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS historico_checklists_excluido ON public.checklists;
CREATE TRIGGER historico_checklists_excluido AFTER DELETE ON public.checklists
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_checklist_excluido();

REVOKE EXECUTE ON FUNCTION public.app_hist_checklist_excluido() FROM PUBLIC, anon, authenticated;
