-- Mapa mental: árvore canônica com ids estáveis de tópico (SDD mapa-mental-eap, E0).
-- Mapas antigos ficam nulos e são interpretados a partir do markdown até o próximo salvamento.
ALTER TABLE "MapaMental" ADD COLUMN "arvore" JSONB;
