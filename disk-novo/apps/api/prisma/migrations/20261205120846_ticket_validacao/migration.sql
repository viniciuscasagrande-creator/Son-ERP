-- CreateEnum
CREATE TYPE "TipoPedido" AS ENUM ('VENDA', 'CORTESIA', 'PROMOTOR');

-- CreateEnum
CREATE TYPE "ResultadoLeitura" AS ENUM ('LIBERADO', 'JA_UTILIZADO', 'CANCELADO', 'OUTRO_EVENTO', 'NAO_PAGO', 'INVALIDO');

-- AlterTable
ALTER TABLE "Pedido" ADD COLUMN     "destinatario" TEXT,
ADD COLUMN     "tipo" "TipoPedido" NOT NULL DEFAULT 'VENDA';

-- CreateTable
CREATE TABLE "LeituraPortaria" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "ingressoId" INTEGER,
    "codigoLido" TEXT NOT NULL,
    "resultado" "ResultadoLeitura" NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "lidoEm" TIMESTAMP(3) NOT NULL,
    "offline" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeituraPortaria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeituraPortaria_eventoId_lidoEm_idx" ON "LeituraPortaria"("eventoId", "lidoEm");

-- CreateIndex
CREATE INDEX "LeituraPortaria_ingressoId_idx" ON "LeituraPortaria"("ingressoId");

-- CreateIndex
CREATE INDEX "Pedido_eventoId_tipo_idx" ON "Pedido"("eventoId", "tipo");

-- AddForeignKey
ALTER TABLE "Ingresso" ADD CONSTRAINT "Ingresso_validadoPorId_fkey" FOREIGN KEY ("validadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeituraPortaria" ADD CONSTRAINT "LeituraPortaria_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeituraPortaria" ADD CONSTRAINT "LeituraPortaria_ingressoId_fkey" FOREIGN KEY ("ingressoId") REFERENCES "Ingresso"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeituraPortaria" ADD CONSTRAINT "LeituraPortaria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

