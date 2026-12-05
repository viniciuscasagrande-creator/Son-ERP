-- AlterTable
ALTER TABLE "Despesa" ADD COLUMN     "excluidaEm" TIMESTAMP(3),
ADD COLUMN     "excluidaPorId" INTEGER;

-- AddForeignKey
ALTER TABLE "Despesa" ADD CONSTRAINT "Despesa_excluidaPorId_fkey" FOREIGN KEY ("excluidaPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

