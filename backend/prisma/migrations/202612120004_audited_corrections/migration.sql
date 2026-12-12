ALTER TABLE "Sale" ADD COLUMN version INTEGER NOT NULL DEFAULT 0, ADD COLUMN "allocationVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Expense" ADD COLUMN version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SalaryPayment" ADD COLUMN version INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "StockAllocation" (
 id TEXT PRIMARY KEY, "saleId" TEXT NOT NULL REFERENCES "Sale"(id) ON DELETE CASCADE,
 "saleLineId" TEXT NOT NULL REFERENCES "SaleLine"(id) ON DELETE CASCADE,
 "lotId" TEXT NOT NULL REFERENCES "StockLot"(id), "unitId" TEXT REFERENCES "StockUnit"(id),
 quantity INTEGER NOT NULL CHECK (quantity > 0), "unitCost" INTEGER NOT NULL CHECK ("unitCost" >= 0)
);
CREATE INDEX "StockAllocation_saleId_idx" ON "StockAllocation"("saleId");
CREATE INDEX "StockAllocation_saleLineId_idx" ON "StockAllocation"("saleLineId");
CREATE INDEX "StockAllocation_unitId_idx" ON "StockAllocation"("unitId");
CREATE TABLE "SaleRevision" (
 id TEXT PRIMARY KEY, "saleId" TEXT NOT NULL REFERENCES "Sale"(id) ON DELETE CASCADE,
 version INTEGER NOT NULL, snapshot JSONB NOT NULL, "actorId" TEXT NOT NULL, "actorName" TEXT NOT NULL,
 reason TEXT NOT NULL, "operationId" TEXT NOT NULL UNIQUE, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("saleId",version)
);
-- Exact physical-device allocations are recoverable from the issued unit IDs.
INSERT INTO "StockAllocation" (id,"saleId","saleLineId","lotId","unitId",quantity,"unitCost")
SELECT 'legacy-unit:' || l.id || ':' || u.id, s.id,l.id,u."lotId",u.id,1,COALESCE(u."unitCost",lot."unitCost")
FROM "SaleLine" l JOIN "Sale" s ON s.id=l."saleId" AND s.status='PAID'
CROSS JOIN LATERAL jsonb_array_elements_text(l."unitIds") ids(id)
JOIN "StockUnit" u ON u.id=ids.id AND u."saleId"=s.id AND u.sold=true
JOIN "StockLot" lot ON lot.id=u."lotId";
-- Reconstruct FIFO quantity allocations using the original sale movement order,
-- not invoice creation time (unpaid invoices may have been paid much later).
WITH lot_ranges AS (
 SELECT lot.*, SUM(lot.quantity) OVER(PARTITION BY lot."productId" ORDER BY lot."createdAt",lot.id ROWS UNBOUNDED PRECEDING) AS finish
 FROM "StockLot" lot JOIN "Product" p ON p.id=lot."productId" AND p.serialized=false
), sale_ranges AS (
 SELECT l.*, SUM(l.quantity) OVER(PARTITION BY l."productId" ORDER BY COALESCE(m.at,s."paidAt"),s.id,l.id ROWS UNBOUNDED PRECEDING) AS finish
 FROM "SaleLine" l JOIN "Sale" s ON s.id=l."saleId" AND s.status='PAID'
 JOIN "Product" p ON p.id=l."productId" AND p.serialized=false
 LEFT JOIN LATERAL (SELECT MIN("createdAt") AS at FROM "StockMovement" WHERE reference=s.id AND "productId"=l."productId" AND reason='SALE') m ON true
)
INSERT INTO "StockAllocation" (id,"saleId","saleLineId","lotId",quantity,"unitCost")
SELECT 'legacy-lot:' || s.id || ':' || l.id,s."saleId",s.id,l.id,
 (LEAST(s.finish,l.finish)-GREATEST(s.finish-s.quantity,l.finish-l.quantity))::integer,l."unitCost"
FROM sale_ranges s JOIN lot_ranges l ON l."productId"=s."productId"
WHERE LEAST(s.finish,l.finish)>GREATEST(s.finish-s.quantity,l.finish-l.quantity);
-- Enable stock-changing corrections only when every line, historical cost and
-- affected lot balance reconciles. Never invent missing legacy allocations.
UPDATE "Sale" s SET "allocationVerified"=true
WHERE s.status='PAID' AND EXISTS(SELECT 1 FROM "SaleLine" WHERE "saleId"=s.id)
AND NOT EXISTS(SELECT 1 FROM "SaleLine" l WHERE l."saleId"=s.id AND l.quantity<>(SELECT COALESCE(SUM(quantity),0) FROM "StockAllocation" WHERE "saleLineId"=l.id))
AND s.cost=(SELECT COALESCE(SUM(quantity::bigint*"unitCost"),0) FROM "StockAllocation" WHERE "saleId"=s.id)
AND NOT EXISTS(SELECT 1 FROM "StockAllocation" a JOIN "StockLot" lot ON lot.id=a."lotId" WHERE a."saleId"=s.id AND lot.remaining<>lot.quantity-(SELECT COALESCE(SUM(quantity),0) FROM "StockAllocation" WHERE "lotId"=lot.id));
