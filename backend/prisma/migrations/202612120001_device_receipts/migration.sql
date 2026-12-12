ALTER TABLE "Product" ADD COLUMN "importCountry" TEXT NOT NULL DEFAULT '';
ALTER TABLE "StockUnit" ADD COLUMN "unitCost" INTEGER, ADD COLUMN "grade" TEXT NOT NULL DEFAULT '', ADD COLUMN "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, ADD COLUMN "soldAt" TIMESTAMP(3);
UPDATE "StockUnit" u SET "unitCost" = l."unitCost", "receivedAt" = l."createdAt" FROM "StockLot" l WHERE u."lotId" = l.id;
UPDATE "StockUnit" u SET "soldAt" = s."paidAt" FROM "Sale" s WHERE u."saleId" = s.id;
ALTER TABLE "Sale" ADD COLUMN "customerAddress" TEXT NOT NULL DEFAULT '', ADD COLUMN "workerName" TEXT NOT NULL DEFAULT '', ADD COLUMN "soldByName" TEXT NOT NULL DEFAULT '';
UPDATE "Sale" s SET "workerName" = u.name FROM "User" u WHERE s."actorId" = u.id;
ALTER TABLE "Expense" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';
UPDATE "Shop" SET name = 'Dences Computers & Mobile';
