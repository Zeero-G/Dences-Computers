-- Additive: existing stock, identifiers, barcodes and bill snapshots remain unchanged.
ALTER TABLE "Product" ADD COLUMN "storage" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Product" ADD COLUMN "groupName" TEXT NOT NULL DEFAULT '';
CREATE INDEX "Product_shopId_groupName_idx" ON "Product"("shopId","groupName");
-- Ungrouped legacy items are intentionally exempt from option uniqueness.
CREATE UNIQUE INDEX "Product_group_option_unique" ON "Product"("shopId",lower("groupName"),lower(color),lower(storage),condition) WHERE "groupName" <> '';
