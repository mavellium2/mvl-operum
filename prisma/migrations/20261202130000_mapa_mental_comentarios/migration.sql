-- Comentários por tópico do mapa mental (SDD mapa-mental-eap, E7).
CREATE TABLE "MapaMentalComentario" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mapaId" TEXT NOT NULL,
    "topicoId" VARCHAR(200) NOT NULL,
    "autorId" TEXT,
    "texto" VARCHAR(2000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "MapaMentalComentario_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MapaMentalComentario_tenantId_mapaId_deletedAt_idx" ON "MapaMentalComentario"("tenantId", "mapaId", "deletedAt");

ALTER TABLE "MapaMentalComentario" ADD CONSTRAINT "MapaMentalComentario_mapaId_fkey" FOREIGN KEY ("mapaId") REFERENCES "MapaMental"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MapaMentalComentario" ADD CONSTRAINT "MapaMentalComentario_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
