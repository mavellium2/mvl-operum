-- Conexões de IA em ordem de uso (com reserva: se a primeira falhar, tenta a próxima) no lugar
-- de uma única padrão. A padrão vira a primeira; as demais seguem a data de criação.
ALTER TABLE "IaConexao" ADD COLUMN "ordem" INTEGER NOT NULL DEFAULT 0;

UPDATE "IaConexao" c SET "ordem" = o.posicao
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "tenantId" ORDER BY "padrao" DESC, "createdAt" ASC) - 1 AS posicao
  FROM "IaConexao"
) o
WHERE c."id" = o."id";

DROP INDEX IF EXISTS "IaConexao_tenantId_padrao_unico";
DROP INDEX IF EXISTS "IaConexao_tenantId_ativo_idx";
ALTER TABLE "IaConexao" DROP COLUMN "padrao";
CREATE INDEX "IaConexao_tenantId_ativo_ordem_idx" ON "IaConexao"("tenantId", "ativo", "ordem");
