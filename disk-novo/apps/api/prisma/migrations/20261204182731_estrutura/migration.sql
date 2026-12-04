-- CreateEnum
CREATE TYPE "TipoTaxa" AS ENUM ('VALOR', 'PERCENTUAL');

-- CreateTable
CREATE TABLE "Area" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "eventoId" INTEGER NOT NULL,
    "paiId" INTEGER,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "cor" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "quantidadeInicial" INTEGER NOT NULL DEFAULT 0,
    "quantidadeDisponivel" INTEGER NOT NULL DEFAULT 0,
    "bloqueada" BOOLEAN NOT NULL DEFAULT false,
    "nominal" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AreaPreco" (
    "id" SERIAL NOT NULL,
    "areaId" INTEGER NOT NULL,
    "eventoModalidadeId" INTEGER NOT NULL,
    "valor" INTEGER NOT NULL,

    CONSTRAINT "AreaPreco_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AreaTaxa" (
    "id" SERIAL NOT NULL,
    "areaId" INTEGER NOT NULL,
    "pontoVendaId" INTEGER NOT NULL,
    "tipo" "TipoTaxa" NOT NULL,
    "valor" INTEGER NOT NULL,
    "comissao" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AreaTaxa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoVendaRapida" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "areaId" INTEGER NOT NULL,
    "eventoModalidadeId" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL,

    CONSTRAINT "EventoVendaRapida_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Area_codigoLegado_key" ON "Area"("codigoLegado");

-- CreateIndex
CREATE INDEX "Area_eventoId_idx" ON "Area"("eventoId");

-- CreateIndex
CREATE UNIQUE INDEX "AreaPreco_areaId_eventoModalidadeId_key" ON "AreaPreco"("areaId", "eventoModalidadeId");

-- CreateIndex
CREATE UNIQUE INDEX "AreaTaxa_areaId_pontoVendaId_key" ON "AreaTaxa"("areaId", "pontoVendaId");

-- CreateIndex
CREATE UNIQUE INDEX "EventoVendaRapida_eventoId_areaId_eventoModalidadeId_key" ON "EventoVendaRapida"("eventoId", "areaId", "eventoModalidadeId");

-- AddForeignKey
ALTER TABLE "Area" ADD CONSTRAINT "Area_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Area" ADD CONSTRAINT "Area_paiId_fkey" FOREIGN KEY ("paiId") REFERENCES "Area"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AreaPreco" ADD CONSTRAINT "AreaPreco_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AreaPreco" ADD CONSTRAINT "AreaPreco_eventoModalidadeId_fkey" FOREIGN KEY ("eventoModalidadeId") REFERENCES "EventoModalidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AreaTaxa" ADD CONSTRAINT "AreaTaxa_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AreaTaxa" ADD CONSTRAINT "AreaTaxa_pontoVendaId_fkey" FOREIGN KEY ("pontoVendaId") REFERENCES "PontoVenda"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoVendaRapida" ADD CONSTRAINT "EventoVendaRapida_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoVendaRapida" ADD CONSTRAINT "EventoVendaRapida_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoVendaRapida" ADD CONSTRAINT "EventoVendaRapida_eventoModalidadeId_fkey" FOREIGN KEY ("eventoModalidadeId") REFERENCES "EventoModalidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;
