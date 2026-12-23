-- CreateEnum
CREATE TYPE "AttachmentStage" AS ENUM ('BEFORE', 'AFTER');

-- AlterTable
ALTER TABLE "attachment" ADD COLUMN     "stage" "AttachmentStage";
