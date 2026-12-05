-- CreateEnum
CREATE TYPE "StatusFechamento" AS ENUM ('ATIVO', 'REABERTO');

-- CreateEnum
CREATE TYPE "FormaRepasse" AS ENUM ('PIX', 'TED', 'DINHEIRO', 'OUTRO');

-- CreateTable
CREATE TABLE "BorderoConfig" (
    "eventoId" INTEGER NOT NULL,
    "issPercentual" INTEGER NOT NULL DEFAULT 0,
    "taxaCredito" INTEGER NOT NULL DEFAULT 0,
    "taxaDebito" INTEGER NOT NULL DEFAULT 0,
    "taxaPix" INTEGER NOT NULL DEFAULT 0,
    "observacoes" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BorderoConfig_pkey" PRIMARY KEY ("eventoId")
);

-- CreateTable
CREATE TABLE "Despesa" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "descricao" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "valor" INTEGER NOT NULL,
    "data" DATE NOT NULL,
    "observacao" TEXT,
    "criadoPorId" INTEGER NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Despesa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FechamentoFinanceiro" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "status" "StatusFechamento" NOT NULL DEFAULT 'ATIVO',
    "dados" JSONB NOT NULL,
    "liquidoIngressos" INTEGER NOT NULL,
    "comissao" INTEGER NOT NULL,
    "impostos" INTEGER NOT NULL,
    "custosPagamento" INTEGER NOT NULL,
    "despesas" INTEGER NOT NULL,
    "repasse" INTEGER NOT NULL,
    "fechadoPorId" INTEGER NOT NULL,
    "fechadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reabertoPorId" INTEGER,
    "reabertoEm" TIMESTAMP(3),
    "motivoReabertura" TEXT,

    CONSTRAINT "FechamentoFinanceiro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Repasse" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "produtorId" INTEGER NOT NULL,
    "valor" INTEGER NOT NULL,
    "forma" "FormaRepasse" NOT NULL,
    "pagoEm" DATE NOT NULL,
    "comprovante" TEXT,
    "observacao" TEXT,
    "registradoPorId" INTEGER NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canceladoEm" TIMESTAMP(3),
    "canceladoPorId" INTEGER,
    "motivoCancelamento" TEXT,

    CONSTRAINT "Repasse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Despesa_eventoId_idx" ON "Despesa"("eventoId");

-- CreateIndex
CREATE INDEX "FechamentoFinanceiro_eventoId_status_idx" ON "FechamentoFinanceiro"("eventoId", "status");

-- CreateIndex
CREATE INDEX "Repasse_eventoId_idx" ON "Repasse"("eventoId");

-- AddForeignKey
ALTER TABLE "BorderoConfig" ADD CONSTRAINT "BorderoConfig_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Despesa" ADD CONSTRAINT "Despesa_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Despesa" ADD CONSTRAINT "Despesa_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FechamentoFinanceiro" ADD CONSTRAINT "FechamentoFinanceiro_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FechamentoFinanceiro" ADD CONSTRAINT "FechamentoFinanceiro_fechadoPorId_fkey" FOREIGN KEY ("fechadoPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FechamentoFinanceiro" ADD CONSTRAINT "FechamentoFinanceiro_reabertoPorId_fkey" FOREIGN KEY ("reabertoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repasse" ADD CONSTRAINT "Repasse_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repasse" ADD CONSTRAINT "Repasse_produtorId_fkey" FOREIGN KEY ("produtorId") REFERENCES "Produtor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repasse" ADD CONSTRAINT "Repasse_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repasse" ADD CONSTRAINT "Repasse_canceladoPorId_fkey" FOREIGN KEY ("canceladoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Só um fechamento ativo por evento.
CREATE UNIQUE INDEX "FechamentoFinanceiro_evento_ativo" ON "FechamentoFinanceiro"("eventoId") WHERE "status" = 'ATIVO';
