ALTER TABLE "Shop" ADD COLUMN "newPhoneWarranty" TEXT NOT NULL DEFAULT '', ADD COLUMN "accessoryWarranty" TEXT NOT NULL DEFAULT '', ADD COLUMN "billTerms" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Product" ADD COLUMN "labelPrintedAt" TIMESTAMP(3);
ALTER TABLE "StockUnit" ADD COLUMN "labelPrintedAt" TIMESTAMP(3);
ALTER TABLE "Sale" ADD COLUMN "termsSnapshot" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Employee" ADD COLUMN "userId" TEXT UNIQUE REFERENCES "User"("id") ON DELETE SET NULL;
INSERT INTO "Employee" ("id","userId","shopId","name","monthlySalary","active") SELECT 'worker-' || "id", "id", "shopId", "name", 0, true FROM "User" WHERE "role"='worker' AND "shopId" IS NOT NULL;
