CREATE TABLE "ProductImage" (
  id TEXT PRIMARY KEY REFERENCES "Product"(id) ON DELETE CASCADE,
  data BYTEA NOT NULL,
  mime TEXT NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp'))
);
