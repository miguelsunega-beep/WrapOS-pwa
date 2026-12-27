-- 031 — Checklist de entrada: como o carro chegou (dez/2026)
--
-- Marcas no desenho do carro, fotos, combustível, km, o que ficou dentro e observação. Um por
-- OS, sempre opcional. Quem fez e a hora saem do banco (nunca do celular) e não
-- mudam mais; mexer depois fica marcado à parte e entra no histórico da OS com
-- o antes e o depois. Pela API ninguém apaga: sai junto com a OS (quando ela é
-- excluída) ou na limpeza de 5 anos.
--
-- Escrita à mão (o Prisma não baixa o schema-engine neste ambiente).
-- Aplicar em produção antes do push do código. Só acrescenta: o app que está no
-- ar não usa nada daqui.

-- ── O que a loja escolheu em Configurações ─────────────────────────────
-- { usar: boolean, itens: string[] } — NULL = padrão (ligado, lista pronta)
ALTER TABLE public.configuracoes ADD COLUMN IF NOT EXISTS checklist jsonb;

-- ── A tabela ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.checklists (
  "lojaId"      text        NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
  "osId"        text        NOT NULL,
  dados         jsonb       NOT NULL,   -- DadosChecklist (src/lib/checklist.ts)
  "feitoPor"    text        NOT NULL DEFAULT '',
  "feitoEm"     timestamptz NOT NULL DEFAULT now(),
  "alteradoPor" text,
  "alteradoEm"  timestamptz,
  CONSTRAINT checklists_pkey PRIMARY KEY ("lojaId", "osId"),
  CONSTRAINT checklists_os_fkey FOREIGN KEY ("lojaId", "osId")
    REFERENCES public.ordens_servico ("lojaId", id) ON DELETE CASCADE,
  CONSTRAINT checklists_dados_ok CHECK (jsonb_typeof(dados) = 'object' AND octet_length(dados::text) <= 20000)
);
-- A limpeza procura por data
CREATE INDEX IF NOT EXISTS checklists_feito_em ON public.checklists ("feitoEm");

-- ── Quem pode ──────────────────────────────────────────────────────────
-- Todo mundo ativo da loja vê e preenche (o técnico recebe o carro também).
-- Só as colunas do conteúdo são graváveis; o carimbo é do banco.
ALTER TABLE public.checklists ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checklists FROM anon, authenticated;
GRANT SELECT ON public.checklists TO authenticated;
GRANT INSERT ("lojaId", "osId", dados) ON public.checklists TO authenticated;
GRANT UPDATE (dados) ON public.checklists TO authenticated;
GRANT ALL ON public.checklists TO service_role;   -- só o servidor (a suíte e2e e o painel)

DROP POLICY IF EXISTS checklists_ver ON public.checklists;
CREATE POLICY checklists_ver ON public.checklists FOR SELECT TO authenticated
  USING ("lojaId" = (SELECT app_loja_id()));
DROP POLICY IF EXISTS checklists_criar ON public.checklists;
CREATE POLICY checklists_criar ON public.checklists FOR INSERT TO authenticated
  WITH CHECK ("lojaId" = (SELECT app_loja_id()));
DROP POLICY IF EXISTS checklists_editar ON public.checklists;
CREATE POLICY checklists_editar ON public.checklists FOR UPDATE TO authenticated
  USING ("lojaId" = (SELECT app_loja_id())) WITH CHECK ("lojaId" = (SELECT app_loja_id()));

-- ── Carimbo: quem e quando, sempre do banco ────────────────────────────
CREATE OR REPLACE FUNCTION public.app_carimbo_checklist() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_nome text;
BEGIN
  SELECT u.nome INTO v_nome FROM usuarios u WHERE u."authUserId" = auth.uid()::text LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      NEW."feitoPor" := coalesce(v_nome, '');
      NEW."feitoEm" := now();
      NEW."alteradoPor" := NULL;
      NEW."alteradoEm" := NULL;
    END IF;
    RETURN NEW;
  END IF;

  NEW."lojaId" := OLD."lojaId";
  NEW."osId" := OLD."osId";
  NEW."feitoPor" := OLD."feitoPor";
  NEW."feitoEm" := OLD."feitoEm";
  IF NEW.dados IS DISTINCT FROM OLD.dados THEN
    NEW."alteradoPor" := coalesce(v_nome, 'Sistema');
    NEW."alteradoEm" := now();
  ELSE
    NEW."alteradoPor" := OLD."alteradoPor";
    NEW."alteradoEm" := OLD."alteradoEm";
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS checklists_carimbo ON public.checklists;
CREATE TRIGGER checklists_carimbo BEFORE INSERT OR UPDATE ON public.checklists
  FOR EACH ROW EXECUTE FUNCTION public.app_carimbo_checklist();

-- ── Histórico da OS (mesmo jeito da 029: erro aqui nunca trava a loja) ──
CREATE OR REPLACE FUNCTION public.app_hist_checklist() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_rot text;
  v_det text;
BEGIN
  BEGIN
    SELECT 'OS #' || o.numero,
           concat_ws(' · ', nullif(c.nome, ''), nullif(trim(concat_ws(' ', v.marca, v.modelo)), ''), nullif(v.placa, ''))
      INTO v_rot, v_det
      FROM ordens_servico o
      LEFT JOIN clientes c ON c."lojaId" = o."lojaId" AND c.id = o."clienteId"
      LEFT JOIN veiculos v ON v."lojaId" = o."lojaId" AND v.id = o."veiculoId"
     WHERE o."lojaId" = NEW."lojaId" AND o.id = NEW."osId";

    IF TG_OP = 'INSERT' THEN
      PERFORM app_registrar(NEW."lojaId", 'os', 'checklist_feito', 'os', NEW."osId", v_rot, v_det,
        jsonb_build_object(
          'marcas', CASE WHEN jsonb_typeof(NEW.dados->'marcas') = 'array' THEN jsonb_array_length(NEW.dados->'marcas') ELSE 0 END,
          'noPapel', coalesce(NEW.dados->'noPapel' = 'true'::jsonb, false)));
    ELSIF NEW.dados IS DISTINCT FROM OLD.dados THEN
      PERFORM app_registrar(NEW."lojaId", 'os', 'checklist_alterado', 'os', NEW."osId", v_rot, v_det,
        jsonb_build_object('antes', OLD.dados, 'depois', NEW.dados));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico (checklist): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS historico_checklists ON public.checklists;
CREATE TRIGGER historico_checklists AFTER INSERT OR UPDATE ON public.checklists
  FOR EACH ROW EXECUTE FUNCTION public.app_hist_checklist();

REVOKE EXECUTE ON FUNCTION public.app_carimbo_checklist(), public.app_hist_checklist()
  FROM PUBLIC, anon, authenticated;

-- ── Fotos ──────────────────────────────────────────────────────────────
-- Balde privado, um arquivo por foto: loja/os/nome.jpg (o app encolhe pra 1280px
-- antes de subir). O checklist guarda só o nome. Vê e manda quem é da loja; foto
-- que já faz parte de um checklist salvo não sai mais pela API, nem dá pra trocar
-- (não há regra de UPDATE). Só some do balde a que foi tirada e descartada.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('checklist', 'checklist', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 1048576, allowed_mime_types = ARRAY['image/jpeg'];

DROP POLICY IF EXISTS checklist_fotos_ver ON storage.objects;
CREATE POLICY checklist_fotos_ver ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'checklist' AND (storage.foldername(name))[1] = (SELECT public.app_loja_id()));
DROP POLICY IF EXISTS checklist_fotos_mandar ON storage.objects;
CREATE POLICY checklist_fotos_mandar ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'checklist' AND (storage.foldername(name))[1] = (SELECT public.app_loja_id())
    AND EXISTS (SELECT 1 FROM public.ordens_servico o
                 WHERE o."lojaId" = (storage.foldername(objects.name))[1] AND o.id = (storage.foldername(objects.name))[2])
  );
DROP POLICY IF EXISTS checklist_fotos_descartar ON storage.objects;
CREATE POLICY checklist_fotos_descartar ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'checklist' AND (storage.foldername(name))[1] = (SELECT public.app_loja_id())
    AND NOT EXISTS (SELECT 1 FROM public.checklists c
                     WHERE c."lojaId" = (storage.foldername(objects.name))[1] AND c."osId" = (storage.foldername(objects.name))[2]
                       AND strpos(c.dados::text, storage.filename(objects.name)) > 0)
  );

-- ── Limpeza: todo dia 1º, 04:27 (Brasília), apaga o que tem mais de 5 anos ──
-- Só as linhas. Arquivo do balde só sai pela API de storage: a faxina das fotos velhas
-- (e das de OS excluída) fica pra uma função no servidor, antes do 5º ano.
SELECT cron.schedule(
  'limpar-checklists-5-anos',
  '27 7 1 * *',
  $limpeza$DELETE FROM public.checklists WHERE "feitoEm" < now() - interval '5 years'$limpeza$
);
