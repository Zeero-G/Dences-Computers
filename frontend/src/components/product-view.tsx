"use client";
import Link from "next/link";
import { useStore } from "./store-provider";
import { ProductDetail } from "./product-detail";
export function ProductView({ id }: { id: string }) {
  const { byId, loading, error, reload } = useStore();
  const product = byId(id);
  if (product) return <ProductDetail key={id} product={product} />;
  return (
    <div className="container empty-state">
      <h1>
        {loading
          ? "Loading product…"
          : error
            ? "Unable to load this product"
            : "Product unavailable"}
      </h1>
      <p>{error || "Browse the catalogue for available products."}</p>
      {error ? (
        <button className="button primary" onClick={reload}>
          Try again
        </button>
      ) : (
        <Link className="button primary" href="/shop">
          Browse products
        </Link>
      )}
    </div>
  );
}
