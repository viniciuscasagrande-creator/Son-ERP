-- CreateEnum
CREATE TYPE "TipoUsuario" AS ENUM ('INTERNO', 'PRODUTOR');

-- CreateEnum
CREATE TYPE "TipoImagemEvento" AS ENUM ('GALERIA', 'BANNER');

-- CreateEnum
CREATE TYPE "StatusDocumento" AS ENUM ('PENDENTE', 'APROVADO', 'RECUSADO');

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "produtorId" INTEGER,
ADD COLUMN     "tipo" "TipoUsuario" NOT NULL DEFAULT 'INTERNO';

-- CreateTable
CREATE TABLE "EventoResponsavel" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "produtorId" INTEGER NOT NULL,
    "permissoes" TEXT[],

    CONSTRAINT "EventoResponsavel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoImagem" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "tipo" "TipoImagemEvento" NOT NULL DEFAULT 'GALERIA',
    "principal" BOOLEAN NOT NULL DEFAULT false,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "chave" TEXT NOT NULL,
    "nomeOriginal" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "largura" INTEGER,
    "altura" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoImagem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoDocumento" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "comentario" TEXT,
    "status" "StatusDocumento" NOT NULL DEFAULT 'PENDENTE',
    "chave" TEXT NOT NULL,
    "nomeArquivo" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "enviadoPorId" INTEGER,
    "enviadoPor" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventoDocumento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EventoResponsavel_eventoId_usuarioId_key" ON "EventoResponsavel"("eventoId", "usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "EventoImagem_chave_key" ON "EventoImagem"("chave");

-- CreateIndex
CREATE UNIQUE INDEX "EventoDocumento_chave_key" ON "EventoDocumento"("chave");

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_produtorId_fkey" FOREIGN KEY ("produtorId") REFERENCES "Produtor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoResponsavel" ADD CONSTRAINT "EventoResponsavel_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoResponsavel" ADD CONSTRAINT "EventoResponsavel_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoResponsavel" ADD CONSTRAINT "EventoResponsavel_produtorId_fkey" FOREIGN KEY ("produtorId") REFERENCES "Produtor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoImagem" ADD CONSTRAINT "EventoImagem_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoDocumento" ADD CONSTRAINT "EventoDocumento_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
