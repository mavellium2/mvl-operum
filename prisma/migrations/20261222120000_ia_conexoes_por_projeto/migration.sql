-- A IA passa a ser configurada por projeto (ADR-133), e não por instituição.
-- As conexões que existiam eram da instituição e não têm projeto: por decisão do usuário
-- (22/12/2026) são removidas, e cada projeto conecta a sua. As chaves cifradas vão junto.
DELETE FROM "IaConexao";

ALTER TABLE "IaConexao" ADD COLUMN "projectId" TEXT NOT NULL;

ALTER TABLE "IaConexao" ADD CONSTRAINT "IaConexao_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "IaConexao_projectId_ativo_ordem_idx" ON "IaConexao"("projectId", "ativo", "ordem");
