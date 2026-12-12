ALTER TABLE "StockUnit" ADD COLUMN "importCountry" TEXT NOT NULL DEFAULT '';
UPDATE "StockUnit" u SET "importCountry" = p."importCountry" FROM "Product" p WHERE u."productId" = p.id;
ALTER TABLE "Product" DROP COLUMN "importCountry";
