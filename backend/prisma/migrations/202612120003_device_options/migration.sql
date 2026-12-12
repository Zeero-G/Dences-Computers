ALTER TABLE "StockUnit" ADD COLUMN "color" TEXT NOT NULL DEFAULT '', ADD COLUMN "storage" TEXT NOT NULL DEFAULT '';
UPDATE "StockUnit" u SET "color" = p.color, "storage" = p.storage FROM "Product" p WHERE u."productId" = p.id;
