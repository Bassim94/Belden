-- AlterTable
ALTER TABLE "provider_category" ADD COLUMN     "standard_rate_amount" INTEGER;

-- AlterTable
ALTER TABLE "work_order" ADD COLUMN     "auto_dispatched" BOOLEAN NOT NULL DEFAULT false;
