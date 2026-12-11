-- Preserve existing device prices; new catalogue definitions do not need a price.
ALTER TABLE "Product" ALTER COLUMN "sellingPrice" SET DEFAULT 0;
ALTER TABLE "StockUnit" ADD COLUMN "sellingPrice" INTEGER;
UPDATE "StockUnit" AS unit SET "sellingPrice" = product."sellingPrice"
FROM "Product" AS product WHERE unit."productId" = product.id;
ALTER TABLE "StockUnit" ADD CONSTRAINT "StockUnit_sellingPrice_check"
CHECK ("sellingPrice" IS NULL OR "sellingPrice" BETWEEN 0 AND 999999999);
