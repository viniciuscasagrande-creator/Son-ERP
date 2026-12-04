-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN     "aceitaEmail" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "aceitaSms" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "aceitaWhatsapp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consentimentoEm" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Cliente_celular_idx" ON "Cliente"("celular");

-- CreateIndex
CREATE INDEX "Cliente_telResidencial_idx" ON "Cliente"("telResidencial");

-- CreateIndex
CREATE INDEX "ClienteComentario_clienteId_idx" ON "ClienteComentario"("clienteId");

-- CreateIndex
CREATE INDEX "Endereco_clienteId_idx" ON "Endereco"("clienteId");

-- AddForeignKey
ALTER TABLE "ClienteComentario" ADD CONSTRAINT "ClienteComentario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
