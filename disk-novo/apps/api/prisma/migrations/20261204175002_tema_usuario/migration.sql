-- CreateEnum
CREATE TYPE "TemaUsuario" AS ENUM ('CLARO', 'ESCURO', 'SISTEMA');

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "tema" "TemaUsuario" NOT NULL DEFAULT 'SISTEMA';
