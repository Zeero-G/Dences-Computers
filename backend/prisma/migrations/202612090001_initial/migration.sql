-- Initial transactional Dences schema; reviewed alongside schema.prisma.
CREATE TABLE "User" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  "image" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'worker',
  "shopId" TEXT,
  "disabled" BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE "Session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL
);

CREATE TABLE "Account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMP(3),
  "refreshTokenExpiresAt" TIMESTAMP(3),
  "scope" TEXT,
  "password" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "Verification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "RateLimit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "count" INTEGER NOT NULL,
  "lastRequest" BIGINT NOT NULL
);

CREATE TABLE "Shop" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "phone" TEXT NOT NULL DEFAULT '',
  "billSequence" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE "Product" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "shopId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "brand" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "condition" TEXT NOT NULL,
  "barcode" TEXT NOT NULL UNIQUE,
  "serialized" BOOLEAN NOT NULL DEFAULT FALSE,
  "sellingPrice" INTEGER NOT NULL,
  "lowStock" INTEGER NOT NULL DEFAULT 3,
  "published" BOOLEAN NOT NULL DEFAULT FALSE,
  "image" TEXT NOT NULL DEFAULT 'placeholder.svg',
  "summary" TEXT NOT NULL DEFAULT '',
  "color" TEXT NOT NULL DEFAULT '',
  "warranty" TEXT NOT NULL DEFAULT 'No warranty',
  "specs" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "StockLot" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "productId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "remaining" INTEGER NOT NULL,
  "unitCost" INTEGER NOT NULL,
  "supplier" TEXT NOT NULL DEFAULT '',
  "reference" TEXT NOT NULL DEFAULT '',
  "operationId" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "StockUnit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "productId" TEXT NOT NULL,
  "lotId" TEXT NOT NULL,
  "barcode" TEXT NOT NULL UNIQUE,
  "serial" TEXT NOT NULL UNIQUE,
  "imei" TEXT UNIQUE,
  "imei2" TEXT UNIQUE,
  "sold" BOOLEAN NOT NULL DEFAULT FALSE,
  "saleId" TEXT
);

CREATE TABLE "StockMovement" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "productId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Sale" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "shopId" TEXT NOT NULL,
  "number" TEXT NOT NULL UNIQUE,
  "operationId" TEXT NOT NULL UNIQUE,
  "requestHash" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "customer" TEXT NOT NULL DEFAULT '',
  "phone" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'UNPAID',
  "total" INTEGER NOT NULL,
  "cost" INTEGER NOT NULL DEFAULT 0,
  "paymentMethod" TEXT,
  "paymentReference" TEXT NOT NULL DEFAULT '',
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "shopSnapshot" JSONB NOT NULL
);

CREATE TABLE "SaleLine" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "saleId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "barcode" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPrice" INTEGER NOT NULL,
  "catalogPrice" INTEGER NOT NULL,
  "warranty" TEXT NOT NULL,
  "condition" TEXT NOT NULL,
  "unitIds" JSONB NOT NULL DEFAULT '[]',
  "identifiers" JSONB NOT NULL DEFAULT '[]'
);

CREATE TABLE "CustomerRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "number" TEXT NOT NULL UNIQUE,
  "operationId" TEXT NOT NULL UNIQUE,
  "requestHash" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "email" TEXT NOT NULL DEFAULT '',
  "address" TEXT NOT NULL DEFAULT '',
  "delivery" TEXT NOT NULL DEFAULT '',
  "message" TEXT NOT NULL DEFAULT '',
  "paymentReference" TEXT NOT NULL DEFAULT '',
  "evidence" BYTEA,
  "evidenceType" TEXT,
  "evidenceName" TEXT,
  "status" TEXT NOT NULL DEFAULT 'NEW',
  "saleId" TEXT,
  "lines" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Employee" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "shopId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "monthlySalary" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE "SalaryPayment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "employeeId" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "method" TEXT NOT NULL,
  "reference" TEXT NOT NULL DEFAULT '',
  "actorId" TEXT NOT NULL,
  "operationId" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Expense" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "shopId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "method" TEXT NOT NULL,
  "reference" TEXT NOT NULL DEFAULT '',
  "actorId" TEXT NOT NULL,
  "operationId" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "AuditEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "details" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "OutboxEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "shopId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deliveredAt" TIMESTAMP(3)
);

CREATE INDEX "Session_userId_idx" ON "Session" ("userId");

CREATE UNIQUE INDEX "Account_providerId_accountId_key" ON "Account" ("providerId","accountId");

CREATE INDEX "Account_userId_idx" ON "Account" ("userId");

CREATE INDEX "Verification_identifier_idx" ON "Verification" ("identifier");

CREATE INDEX "Product_shopId_idx" ON "Product" ("shopId");

CREATE INDEX "StockLot_productId_createdAt_idx" ON "StockLot" ("productId","createdAt");

CREATE INDEX "StockUnit_productId_sold_idx" ON "StockUnit" ("productId","sold");

CREATE UNIQUE INDEX "SalaryPayment_employeeId_period_key" ON "SalaryPayment" ("employeeId","period");

ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;

ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;

ALTER TABLE "Product" ADD CONSTRAINT "Product_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE RESTRICT;

ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT;

ALTER TABLE "StockUnit" ADD CONSTRAINT "StockUnit_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT;

ALTER TABLE "StockUnit" ADD CONSTRAINT "StockUnit_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE RESTRICT;

ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT;

ALTER TABLE "Sale" ADD CONSTRAINT "Sale_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE RESTRICT;

ALTER TABLE "SaleLine" ADD CONSTRAINT "SaleLine_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT;

ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT;

ALTER TABLE "User" ADD CONSTRAINT "User_role_check" CHECK (role IN ('worker','owner','admin'));
ALTER TABLE "Product" ADD CONSTRAINT "Product_prices_check" CHECK ("sellingPrice" >= 0 AND "lowStock" >= 0);
ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_balance_check" CHECK (quantity > 0 AND remaining >= 0 AND remaining <= quantity AND "unitCost" >= 0);
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_amount_check" CHECK (total > 0 AND cost >= 0 AND status IN ('UNPAID','PAID'));
ALTER TABLE "SaleLine" ADD CONSTRAINT "SaleLine_amount_check" CHECK (quantity > 0 AND "unitPrice" >= 0 AND "catalogPrice" >= 0);
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_salary_check" CHECK ("monthlySalary" >= 0);
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_amount_check" CHECK (amount > 0);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_amount_check" CHECK (amount > 0);
