"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "@/lib/products";
import { normalizeCart, type CartLine } from "@/lib/cart";

type Store = {
  products: Product[];
  loading: boolean;
  error: string;
  reload: () => void;
  byId: (id: string) => Product | undefined;
  cart: CartLine[];
  saved: string[];
  add: (id: string) => void;
  setQuantity: (id: string, n: number) => void;
  toggleSaved: (id: string) => void;
  notice: string;
  announce: (message: string) => void;
};
const Context = createContext<Store | null>(null);
export const useStore = () => {
  const value = useContext(Context);
  if (!value) throw new Error("Missing store provider");
  return value;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision((n) => n + 1);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    fetch("/api/business/catalogue", {
      signal: abort.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            "The catalogue could not be loaded. Please try again.",
          );
        return response.json();
      })
      .then((data) => {
        setProducts(data);
        setError("");
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [revision]);
  useEffect(() => {
    if (loading || error) return;
    try {
      const ids = products.map((p) => p.id);
      setCart(
        normalizeCart(
          JSON.parse(localStorage.getItem("dences-cart-v1") ?? "[]"),
          ids,
        ),
      );
      const stored = JSON.parse(
        localStorage.getItem("dences-saved-v1") ?? "[]",
      );
      if (Array.isArray(stored))
        setSaved([
          ...new Set(
            stored.filter(
              (id): id is string => typeof id === "string" && ids.includes(id),
            ),
          ),
        ]);
    } catch {
      /* An invalid or unavailable browser store starts empty. */
    }
    setReady(true);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [loading, error, products]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("dences-cart-v1", JSON.stringify(cart));
        localStorage.setItem("dences-saved-v1", JSON.stringify(saved));
      } catch {
        /* The current session still works without persistence. */
      }
    }
  }, [cart, saved, ready]);
  function announce(message: string) {
    setNotice(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 3200);
  }
  function add(id: string) {
    const product = products.find((p) => p.id === id);
    if (!product || product.available < 1) {
      announce("This item is currently out of stock");
      return;
    }
    setCart((previous) =>
      normalizeCart(
        [...previous, { id, quantity: 1 }],
        products.map((p) => p.id),
      ),
    );
    announce(`${product.name} added to your cart`);
  }
  function setQuantity(id: string, quantity: number) {
    setCart((previous) =>
      quantity < 1
        ? previous.filter((p) => p.id !== id)
        : normalizeCart(
            previous.map((p) => (p.id === id ? { ...p, quantity } : p)),
            products.map((p) => p.id),
          ),
    );
  }
  function toggleSaved(id: string) {
    setSaved((previous) =>
      previous.includes(id)
        ? previous.filter((p) => p !== id)
        : [...previous, id],
    );
  }
  return (
    <Context.Provider
      value={{
        products,
        loading,
        error,
        reload,
        byId: (id) => products.find((p) => p.id === id),
        cart,
        saved,
        add,
        setQuantity,
        toggleSaved,
        notice,
        announce,
      }}
    >
      {children}
    </Context.Provider>
  );
}
