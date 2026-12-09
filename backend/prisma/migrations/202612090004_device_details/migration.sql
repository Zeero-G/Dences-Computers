ALTER TABLE "StockUnit" ADD COLUMN "osVersion" TEXT NOT NULL DEFAULT '', ADD COLUMN "batteryHealth" INTEGER, ADD COLUMN "warranty" TEXT;
ALTER TABLE "StockUnit" ADD CONSTRAINT "StockUnit_batteryHealth_check" CHECK ("batteryHealth" IS NULL OR "batteryHealth" BETWEEN 0 AND 100);
ALTER TABLE "StockLot" ADD COLUMN "requestHash" TEXT;
