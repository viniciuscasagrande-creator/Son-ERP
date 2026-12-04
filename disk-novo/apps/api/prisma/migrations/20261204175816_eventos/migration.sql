-- CreateEnum
CREATE TYPE "StatusEvento" AS ENUM ('RASCUNHO', 'PARA_VENDA', 'ESGOTADO', 'ENCERRADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "FormaVenda" AS ENUM ('SETOR', 'LUGAR_MARCADO');

-- CreateTable
CREATE TABLE "GrupoEvento" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrupoEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evento" (
    "id" SERIAL NOT NULL,
    "codigoLegado" INTEGER,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "StatusEvento" NOT NULL DEFAULT 'RASCUNHO',
    "localId" INTEGER NOT NULL,
    "grupoId" INTEGER,
    "formaVenda" "FormaVenda" NOT NULL DEFAULT 'SETOR',
    "dataShow" TIMESTAMP(3) NOT NULL,
    "aberturaCasa" TIMESTAMP(3),
    "inicioVenda" TIMESTAMP(3),
    "fimVenda" TIMESTAMP(3),
    "maxPorPedido" INTEGER,
    "maxPorCpf" INTEGER,
    "classificacaoEtaria" INTEGER NOT NULL DEFAULT 0,
    "impressaoPeloSistema" BOOLEAN NOT NULL DEFAULT true,
    "layoutImpressao" TEXT,
    "descricao" TEXT,
    "obsInternas" TEXT,
    "avisoVenda" TEXT,
    "politicaEntrega" TEXT,
    "avisoBordero" TEXT,
    "promocao1" TEXT,
    "promocao2" TEXT,
    "videoUrl" TEXT,
    "acessoSomentePorLink" BOOLEAN NOT NULL DEFAULT false,
    "preVendaAtiva" BOOLEAN NOT NULL DEFAULT false,
    "preVendaMascara" TEXT,
    "preVendaFim" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Evento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoModalidade" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "modalidadeModeloId" INTEGER,
    "nome" TEXT NOT NULL,
    "tipo" "TipoModalidade" NOT NULL,
    "percentualPreco" INTEGER NOT NULL,
    "percentualMaximo" INTEGER,
    "taxaPorDentro" BOOLEAN NOT NULL DEFAULT false,
    "habilitada" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EventoModalidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoPontoVenda" (
    "eventoId" INTEGER NOT NULL,
    "pontoVendaId" INTEGER NOT NULL,

    CONSTRAINT "EventoPontoVenda_pkey" PRIMARY KEY ("eventoId","pontoVendaId")
);

-- CreateTable
CREATE TABLE "EventoFormaPagamento" (
    "eventoId" INTEGER NOT NULL,
    "formaPagamentoId" INTEGER NOT NULL,
    "dataLimite" TIMESTAMP(3),

    CONSTRAINT "EventoFormaPagamento_pkey" PRIMARY KEY ("eventoId","formaPagamentoId")
);

-- CreateTable
CREATE TABLE "EventoModoEntrega" (
    "eventoId" INTEGER NOT NULL,
    "modoEntregaId" INTEGER NOT NULL,
    "dataLimite" TIMESTAMP(3),

    CONSTRAINT "EventoModoEntrega_pkey" PRIMARY KEY ("eventoId","modoEntregaId")
);

-- CreateTable
CREATE TABLE "EventoGenero" (
    "eventoId" INTEGER NOT NULL,
    "generoId" INTEGER NOT NULL,

    CONSTRAINT "EventoGenero_pkey" PRIMARY KEY ("eventoId","generoId")
);

-- CreateTable
CREATE TABLE "EventoProdutor" (
    "eventoId" INTEGER NOT NULL,
    "produtorId" INTEGER NOT NULL,
    "principal" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EventoProdutor_pkey" PRIMARY KEY ("eventoId","produtorId")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrupoEvento_codigoLegado_key" ON "GrupoEvento"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "GrupoEvento_nome_key" ON "GrupoEvento"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Evento_codigoLegado_key" ON "Evento"("codigoLegado");

-- CreateIndex
CREATE UNIQUE INDEX "Evento_slug_key" ON "Evento"("slug");

-- CreateIndex
CREATE INDEX "Evento_dataShow_idx" ON "Evento"("dataShow");

-- CreateIndex
CREATE INDEX "Evento_status_idx" ON "Evento"("status");

-- CreateIndex
CREATE INDEX "Evento_nome_idx" ON "Evento"("nome");

-- CreateIndex
CREATE INDEX "Evento_localId_idx" ON "Evento"("localId");

-- CreateIndex
CREATE UNIQUE INDEX "EventoModalidade_eventoId_nome_key" ON "EventoModalidade"("eventoId", "nome");

-- AddForeignKey
ALTER TABLE "Evento" ADD CONSTRAINT "Evento_localId_fkey" FOREIGN KEY ("localId") REFERENCES "Local"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evento" ADD CONSTRAINT "Evento_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "GrupoEvento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoModalidade" ADD CONSTRAINT "EventoModalidade_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoModalidade" ADD CONSTRAINT "EventoModalidade_modalidadeModeloId_fkey" FOREIGN KEY ("modalidadeModeloId") REFERENCES "ModalidadeModelo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoPontoVenda" ADD CONSTRAINT "EventoPontoVenda_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoPontoVenda" ADD CONSTRAINT "EventoPontoVenda_pontoVendaId_fkey" FOREIGN KEY ("pontoVendaId") REFERENCES "PontoVenda"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoFormaPagamento" ADD CONSTRAINT "EventoFormaPagamento_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoFormaPagamento" ADD CONSTRAINT "EventoFormaPagamento_formaPagamentoId_fkey" FOREIGN KEY ("formaPagamentoId") REFERENCES "FormaPagamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoModoEntrega" ADD CONSTRAINT "EventoModoEntrega_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoModoEntrega" ADD CONSTRAINT "EventoModoEntrega_modoEntregaId_fkey" FOREIGN KEY ("modoEntregaId") REFERENCES "ModoEntrega"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoGenero" ADD CONSTRAINT "EventoGenero_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoGenero" ADD CONSTRAINT "EventoGenero_generoId_fkey" FOREIGN KEY ("generoId") REFERENCES "Genero"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoProdutor" ADD CONSTRAINT "EventoProdutor_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoProdutor" ADD CONSTRAINT "EventoProdutor_produtorId_fkey" FOREIGN KEY ("produtorId") REFERENCES "Produtor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
