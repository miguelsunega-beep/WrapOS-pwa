-- Dados da loja que saem no cabeçalho da OS impressa (dez/2026).
-- Três colunas opcionais (NULL = não preenchido): nenhuma loja existente
-- precisa de valor, e a trigger handle_novo_usuario() (migration 024) continua
-- funcionando sem mudança, já que não lista essas colunas no INSERT.
--
-- `logo` guarda a imagem já reduzida no navegador (máx. ~360px de largura)
-- como data URL — texto, sem bucket de Storage nem policy nova. RLS de
-- "configuracoes" (configuracoes_por_loja) já cobre as colunas novas.
--
-- Escrito à mão (prisma migrate diff não roda neste ambiente: o download do
-- schema-engine é bloqueado); equivale ao diff de schema.prisma.

ALTER TABLE "configuracoes"
  ADD COLUMN IF NOT EXISTS "cnpj" TEXT,
  ADD COLUMN IF NOT EXISTS "endereco" TEXT,
  ADD COLUMN IF NOT EXISTS "logo" TEXT;
