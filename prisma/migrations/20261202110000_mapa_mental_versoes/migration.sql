-- Histórico do mapa mental (SDD mapa-mental-eap, E6).
CREATE TABLE "MapaMentalVersao" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mapaId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "origem" VARCHAR(20) NOT NULL,
    "arvore" JSONB NOT NULL,
    "autorId" TEXT,
    "status" "DocumentVersionStatus",
    "aprovadoPorId" TEXT,
    "aprovadoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MapaMentalVersao_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MapaMentalVersao_mapaId_numero_key" ON "MapaMentalVersao"("mapaId", "numero");
CREATE INDEX "MapaMentalVersao_tenantId_mapaId_idx" ON "MapaMentalVersao"("tenantId", "mapaId");

ALTER TABLE "MapaMentalVersao" ADD CONSTRAINT "MapaMentalVersao_mapaId_fkey" FOREIGN KEY ("mapaId") REFERENCES "MapaMental"("id") ON DELETE CASCADE ON UPDATE CASCADE;
