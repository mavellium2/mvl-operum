-- Conversa do "Perguntar ao mapa" (SDD mapa-mental-eap, E9): histórico curto por pessoa e mapa.
CREATE TABLE "MapaMentalMensagem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mapaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "papel" VARCHAR(10) NOT NULL,
    "texto" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MapaMentalMensagem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MapaMentalMensagem_tenantId_mapaId_userId_createdAt_idx" ON "MapaMentalMensagem"("tenantId", "mapaId", "userId", "createdAt");

ALTER TABLE "MapaMentalMensagem" ADD CONSTRAINT "MapaMentalMensagem_mapaId_fkey" FOREIGN KEY ("mapaId") REFERENCES "MapaMental"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MapaMentalMensagem" ADD CONSTRAINT "MapaMentalMensagem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
