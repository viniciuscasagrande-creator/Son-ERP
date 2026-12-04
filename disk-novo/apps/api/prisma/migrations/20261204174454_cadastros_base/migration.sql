-- CreateEnum
CREATE TYPE "TipoPontoVenda" AS ENUM ('ONLINE', 'SAC', 'LOJA', 'BILHETERIA_LOCAL');

-- CreateEnum
CREATE TYPE "TipoFormaPagamento" AS ENUM ('DINHEIRO', 'CREDITO', 'DEBITO', 'PIX', 'VOUCHER', 'OUTRO');

-- CreateEnum
CREATE TYPE "TipoModoEntrega" AS ENUM ('E_TICKET', 'IMPRESSO_EM_CASA', 'RETIRADA', 'ENTREGA_DOMICILIO');

-- CreateEnum
CREATE TYPE "TipoModalidade" AS ENUM ('INTEIRA', 'MEIA', 'GRATUIDADE', 'PROMOCIONAL');

-- CreateEnum
CREATE TYPE "TipoConta" AS ENUM ('CORRENTE', 'POUPANCA');

-- CreateTable
CREATE TABLE "Local" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "rua" TEXT,
    "numero" TEXT,
    "complemento" TEXT,
    "bairro" TEXT,
    "cidade" TEXT NOT NULL,
    "uf" CHAR(2) NOT NULL,
    "cep" TEXT,
    "capacidade" INTEGER,
    "telefone" TEXT,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Local_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Produtor" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "razaoSocial" TEXT NOT NULL,
    "nomeFantasia" TEXT NOT NULL,
    "sigla" TEXT,
    "documento" TEXT,
    "email" TEXT,
    "telefone" TEXT,
    "banco" TEXT,
    "agencia" TEXT,
    "conta" TEXT,
    "tipoConta" "TipoConta",
    "chavePix" TEXT,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Produtor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PontoVenda" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "tipo" "TipoPontoVenda" NOT NULL,
    "localId" INTEGER,
    "cidade" TEXT,
    "uf" CHAR(2),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PontoVenda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FormaPagamento" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "tipo" "TipoFormaPagamento" NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FormaPagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModoEntrega" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "tipo" "TipoModoEntrega" NOT NULL,
    "exigeEndereco" BOOLEAN NOT NULL DEFAULT false,
    "instrucoes" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModoEntrega_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Genero" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Genero_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModalidadeModelo" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "tipo" "TipoModalidade" NOT NULL,
    "percentualPreco" INTEGER NOT NULL DEFAULT 100,
    "percentualMaximo" INTEGER,
    "documentoExigido" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModalidadeModelo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Local_codigoLegado_key" ON "Local"("codigoLegado");

-- CreateIndex
CREATE INDEX "Local_nome_idx" ON "Local"("nome");

-- CreateIndex
CREATE INDEX "Local_cidade_idx" ON "Local"("cidade");

-- CreateIndex
CREATE UNIQUE INDEX "Produtor_codigoLegado_key" ON "Produtor"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "Produtor_documento_key" ON "Produtor"("documento");

-- CreateIndex
CREATE INDEX "Produtor_nomeFantasia_idx" ON "Produtor"("nomeFantasia");

-- CreateIndex
CREATE INDEX "Produtor_razaoSocial_idx" ON "Produtor"("razaoSocial");

-- CreateIndex
CREATE UNIQUE INDEX "PontoVenda_codigoLegado_key" ON "PontoVenda"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "PontoVenda_nome_key" ON "PontoVenda"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "FormaPagamento_codigoLegado_key" ON "FormaPagamento"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "FormaPagamento_nome_key" ON "FormaPagamento"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "ModoEntrega_codigoLegado_key" ON "ModoEntrega"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "ModoEntrega_nome_key" ON "ModoEntrega"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Genero_codigoLegado_key" ON "Genero"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "Genero_nome_key" ON "Genero"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "ModalidadeModelo_codigoLegado_key" ON "ModalidadeModelo"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "ModalidadeModelo_nome_key" ON "ModalidadeModelo"("nome");

-- AddForeignKey
ALTER TABLE "PontoVenda" ADD CONSTRAINT "PontoVenda_localId_fkey" FOREIGN KEY ("localId") REFERENCES "Local"("id") ON DELETE SET NULL ON UPDATE CASCADE;
