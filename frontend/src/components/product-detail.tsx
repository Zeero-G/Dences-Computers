"use client";
import Link from "next/link";
import {
  ArrowRight,
  Heart,
  ShoppingBag,
  ChevronRight,
  ShieldCheck,
  MessageCircle,
  Truck,
} from "lucide-react";
import { useState } from "react";
import { money, groupProducts, type Product } from "@/lib/products";
import { useStore } from "./store-provider";
import { ProductCard } from "./product-card";

export function ProductDetail({ product }: { product: Product }) {
  const [selectedId, setSelectedId] = useState(product.id);
  const [image, setImage] = useState(product.image);
  const { saved, toggleSaved, add, products } = useStore();
  const variants = product.groupName
    ? products.filter(
        (v) => v.shopId === product.shopId && v.groupName === product.groupName,
      )
    : [product];
  const p = variants.find((v) => v.id === selectedId) ?? product;
  const isSaved = saved.includes(p.id);
  return (
    <div className="container detail-page">
      <div className="breadcrumb">
        <Link href="/">Home</Link>
        <ChevronRight size={13} />
        <Link href={`/shop?category=${p.category}`}>{p.category}</Link>
        <ChevronRight size={13} />
        <span>{p.name}</span>
      </div>
      <div className="product-detail-layout">
        <div className="detail-gallery">
          <div className="detail-main-image">
            <span
              className={`condition ${p.condition === "Used" ? "used" : ""}`}
            >
              {p.condition === "Used" ? "Pre-owned" : "Brand new"}
            </span>
            <img
              src={image.startsWith("/") ? image : `/products/${image}`}
              alt={p.name}
              width="650"
              height="580"
            />
            <button
              className="save-button"
              aria-label={`${isSaved ? "Unsave" : "Save"} ${p.name}`}
              aria-pressed={isSaved}
              onClick={() => toggleSaved(p.id)}
            >
              <Heart fill={isSaved ? "currentColor" : "none"} size={21} />
            </button>
          </div>
          {(p.gallery?.length ?? 0) > 1 && (
            <div className="gallery-thumbnails" aria-label="Product images">
              {p.gallery!.map((src, i) => (
                <button
                  key={src}
                  className={image === src ? "selected" : ""}
                  onClick={() => setImage(src)}
                  aria-label={`View ${p.name} image ${i + 1}`}
                  aria-pressed={image === src}
                >
                  <img src={`/products/${src}`} alt="" width="90" height="80" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="detail-info">
          <div className="detail-brand">
            {p.brand} <span>·</span> {p.category}
          </div>
          <h1>{p.name}</h1>
          <p className="detail-description">{p.summary}</p>
          <div className="detail-price">
            <strong>{money(p.price)}</strong>
            <span>
              {p.available > 0 ? `${p.available} available` : "Out of stock"}
            </span>
          </div>
          {product.groupName && (
            <label className="product-variant-picker">
              Colour / storage
              <select
                value={p.id}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  const next = variants.find((v) => v.id === e.target.value);
                  if (next) setImage(next.image);
                }}
              >
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {[v.color, v.storage, v.condition]
                      .filter(Boolean)
                      .join(" / ")}{" "}
                    — {money(v.price)}
                    {v.available < 1 ? " · Out of stock" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="color-selection">
            <span>
              Colour <strong>{p.color}</strong>
              {p.storage && (
                <>
                  {" "}
                  · Storage <strong>{p.storage}</strong>
                </>
              )}
            </span>
          </div>
          {p.specs.length > 0 && (
            <dl className="quick-specs">
              {p.specs.map(([title, value]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="detail-actions">
            <button
              className="button primary"
              disabled={p.available < 1}
              onClick={() => add(p.id)}
            >
              <ShoppingBag size={19} />
              Add to cart
              <ArrowRight size={18} />
            </button>
            <Link
              className="button secondary"
              href={`/quotation?product=${p.id}`}
            >
              Request a quotation
            </Link>
          </div>
          <div className="detail-promises">
            <div>
              <ShieldCheck size={19} />
              <span>{p.warranty}</span>
            </div>
            <div>
              <Truck size={19} />
              <span>Delivery arranged after confirmation</span>
            </div>
            <div>
              <MessageCircle size={19} />
              <Link href={`/contact?product=${p.id}`}>
                Ask the shop about this item
              </Link>
            </div>
          </div>
          <p className="detail-disclaimer">
            Availability is checked again before order acceptance. Warranty
            terms shown above apply to this item.
          </p>
        </div>
      </div>
      <section className="related-section">
        <div className="section-heading">
          <h2>A few more possibilities.</h2>
          <Link className="text-link" href="/shop">
            Explore all <ArrowRight size={18} />
          </Link>
        </div>
        <div className="product-grid">
          {groupProducts(products)
            .filter(
              (item) =>
                item.id !== p.id &&
                (!p.groupName || item.groupName !== p.groupName),
            )
            .sort(
              (a, b) =>
                Number(b.category === p.category) -
                Number(a.category === p.category),
            )
            .slice(0, 4)
            .map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
        </div>
      </section>
    </div>
  );
}
