-- A chave de API de uma conexão de IA nunca é exibida, nem o final dela: o campo some.
ALTER TABLE "IaConexao" DROP COLUMN "apiKeyFinal";
