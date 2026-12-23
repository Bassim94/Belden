-- AlterEnum
ALTER TYPE "RequestSource" ADD VALUE 'WHATSAPP';

-- AlterEnum
ALTER TYPE "SourceApp" ADD VALUE 'WHATSAPP';

-- AlterTable
ALTER TABLE "service_category" ADD COLUMN     "key" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "request_number_sequence" (
    "year" INTEGER NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "request_number_sequence_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_category_key_key" ON "service_category"("key");

