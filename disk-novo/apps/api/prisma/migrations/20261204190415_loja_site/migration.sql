-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StatusPagamento" ADD VALUE 'RECUSADO';
ALTER TYPE "StatusPagamento" ADD VALUE 'CANCELADO';

-- AlterEnum
ALTER TYPE "StatusPedido" ADD VALUE 'EXPIRADO';

-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN     "bloqueadoAte" TIMESTAMP(3),
ADD COLUMN     "senhaHash" TEXT,
ADD COLUMN     "tentativasLogin" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "versaoToken" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Pagamento" ADD COLUMN     "dadosGateway" JSONB;

-- AlterTable
ALTER TABLE "Pedido" ADD COLUMN     "expiraEm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PedidoItem" ADD COLUMN     "titulares" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX "Pagamento_codigoTransacao_key" ON "Pagamento"("codigoTransacao");

-- CreateIndex
CREATE INDEX "Pedido_status_expiraEm_idx" ON "Pedido"("status", "expiraEm");

