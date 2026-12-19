"use client";
import {
  DeviceFields,
  DeviceSuggestions,
  readDeviceFields,
} from "./device-fields";
import { FinanceCorrectionForm } from "./finance-correction-form";
import { CorrectionDetails } from "./record-correction-details";
import { QuickStock } from "./quick-stock";
import { MoneyInput } from "./money-input";
import { PasswordField } from "./password-field";
import { QuantityInput } from "./quantity-input";
import { ExchangePanel } from "./exchange-panel";
import { StatisticsPanel } from "./statistics-panel";
import { normalizeDeviceOs } from "../../../backend/src/lib/device-os";
import { DEFAULT_MOBILE_TERMS } from "../../../backend/src/lib/billing-copy";
import { matchesInventoryItem } from "@/lib/inventory-tree";
import { PhonePresetPicker, PhoneColorField } from "./phone-preset-picker";
import { operationId } from "@/lib/operation-id";
import { scannedItem } from "@/lib/scanner";
import { workspaceShopId } from "@/lib/workspace-shop";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChartNoAxesCombined,
  ArrowLeft,
  Barcode,
  Boxes,
  ClipboardList,
  LogOut,
  ReceiptText,
  Settings,
  Users,
  Wallet,
  Plus,
  Printer,
  Search,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import {
  staffApi,
  asMinor,
  cash,
  type StaffUser,
  type Shop,
  type Item,
} from "@/lib/staff-api";

type Bill = {
  id: string;
  number: string;
  status: string;
  customer: string;
  total: number;
  createdAt: string;
};
type RequestRow = {
  id: string;
  number: string;
  kind: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  message: string;
  status: string;
  saleId: string | null;
  paymentReference: string;
  evidenceType: string | null;
  lines: {
    productId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    shopId: string;
  }[];
};
type Finances = {
  revenue: number;
  cashCollected: number;
  phoneMargin: number;
  exchangeCollected: number;
  cost: number;
  grossProfit: number;
  expenseTotal: number;
  salaryTotal: number;
  netProfit: number;
  paidBills: number;
  employees: {
    id: string;
    userId: string | null;
    name: string;
    monthlySalary: number;
  }[];
  payments: {
    id: string;
    version: number;
    employeeId: string;
    method: string;
    reference: string;
    period: string;
    amount: number;
    employee: { name: string };
    createdAt: string;
  }[];
  expenses: {
    id: string;
    version: number;
    method: string;
    reference: string;
    title: string;
    description: string;
    amount: number;
    createdAt: string;
  }[];
};
const blankProduct = {
  name: "",
  brand: "",
  category: "Accessories",
  condition: "New",
  serialized: false,
  sellingPrice: 0,
  lowStock: 3,
  published: false,
  image: "placeholder.svg",
  summary: "",
  color: "",
  warranty: "No warranty",
  specs: [],
};
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="staff-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="staff-empty">{children}</div>;
}
function idempotent(
  ref: { current: { signature: string; id: string } },
  payload: unknown,
) {
  const signature = JSON.stringify(payload);
  if (ref.current.signature !== signature)
    ref.current = { signature, id: operationId() };
  return { ...(payload as object), operationId: ref.current.id };
}
export function StaffWorkspace() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [shops, setShops] = useState<Shop[]>([]);
  const router = useRouter();
  const params = useSearchParams();
  const shopId = workspaceShopId(shops, user, params.get("shop"));
  const requestedTab = params.get("tab") ?? "Billing";
  const allowedTabs = [
    "Billing",
    "Exchange",
    "Orders",
    "Inventory",
    "Sold items",
    "My account",
    ...(user?.role === "owner" || user?.role === "admin"
      ? ["Money & salaries", "Team", "Shop settings"]
      : []),
    ...(user?.role === "admin" ? ["Statistics", "System activity"] : []),
  ];
  const tab = allowedTabs.includes(requestedTab) ? requestedTab : "Billing";
  function navigateWorkspace(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    router.push(`/staff?${next}`, { scroll: false });
  }
  const [period, setPeriod] = useState("month");
  const [clearDataOpen, setClearDataOpen] = useState(false);
  const [clearDataConfirmation, setClearDataConfirmation] = useState("");
  const clearDataOperation = useRef({ signature: "", id: "" });
  const [editingInventoryUnit, setEditingInventoryUnit] = useState<
    string | null
  >(null);
  const [deletedItems, setDeletedItems] = useState<Item[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [soldOffset, setSoldOffset] = useState(0);
  const [soldQuery, setSoldQuery] = useState("");
  const [soldSearch, setSoldSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSoldSearch(soldQuery.trim());
      setSoldOffset(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [soldQuery]);
  const [soldRows, setSoldRows] = useState<{
    items: {
      id: string;
      name: string;
      barcode: string;
      quantity: number;
      unitPrice: number;
      identifiers: {
        imei?: string;
        serial?: string;
        color?: string;
        storage?: string;
        importCountry?: string;
        receivedAt?: string;
        batteryHealth?: number | null;
      }[];
      sale: {
        id: string;
        number: string;
        customer: string;
        paidAt: string;
        soldByName: string;
      };
    }[];
    hasMore: boolean;
  }>({ items: [], hasMore: false });
  const [soldLoading, setSoldLoading] = useState(false);
  const [bills, setBills] = useState<Bill[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [finance, setFinance] = useState<Finances | null>(null);
  const [editingFinance, setEditingFinance] = useState<string | null>(null);
  const [salaryEmployee, setSalaryEmployee] = useState("");
  const [salaryAmount, setSalaryAmount] = useState("");
  const [salaryOverride, setSalaryOverride] = useState(false);
  useEffect(() => {
    if (!salaryOverride) {
      const employee = finance?.employees.find(
        (row) => row.id === salaryEmployee,
      );
      setSalaryAmount(
        employee?.monthlySalary
          ? (employee.monthlySalary / 100).toFixed(2)
          : "",
      );
    }
  }, [finance?.employees, salaryEmployee, salaryOverride]);
  useEffect(() => {
    setEditingFinance(null);
    setSalaryEmployee("");
    setSalaryAmount("");
    setSalaryOverride(false);
  }, [shopId]);
  const [team, setTeam] = useState<StaffUser[]>([]);
  const [audit, setAudit] = useState<
    {
      id: string;
      action: string;
      actorId: string;
      createdAt: string;
      details?: Record<string, unknown>;
    }[]
  >([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [stockFilter, setStockFilter] = useState("all");
  const visibleStock = items.filter(
    (p) =>
      p.available > 0 &&
      matchesInventoryItem(p, query) &&
      (stockFilter === "all" ||
        (stockFilter === "available" && p.available > 0) ||
        (stockFilter === "low" &&
          p.available > 0 &&
          p.available <= p.lowStock)),
  );
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setSoldOffset(0);
  }, [shopId]);
  useEffect(() => {
    if (!user || !shopId || tab !== "Sold items") return;
    let active = true;
    setSoldLoading(true);
    setError("");
    staffApi(
      `sold-items?shop=${encodeURIComponent(shopId)}&offset=${soldOffset}&q=${encodeURIComponent(soldSearch)}`,
    )
      .then((data) => {
        if (active) setSoldRows(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setSoldLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, shopId, tab, soldOffset, soldSearch, revision]);
  const [edit, setEdit] = useState<Item | null>(null);
  const [variantSource, setVariantSource] = useState<Item | null>(null);
  const [productOpen, setProductOpen] = useState(false);
  const [productSerialized, setProductSerialized] = useState(false);
  useEffect(() => {
    setProductSerialized((edit ?? variantSource)?.serialized ?? false);
  }, [edit, variantSource, productOpen]);
  const [receiveQuantity, setReceiveQuantity] = useState(1);
  const [receiveQuantityInput, setReceiveQuantityInput] = useState("1");
  const [receivedLot, setReceivedLot] = useState<string | null>(null);
  const [receive, setReceive] = useState<Item | null>(null);
  const [receiveOpenVersion, setReceiveOpenVersion] = useState(0);
  const receiveForm = useRef<HTMLFormElement>(null);
  const receiveHeading = useRef<HTMLHeadingElement>(null);
  function openReceiveStock(item: Item) {
    setReceive(item);
    setProductOpen(false);
    setReceiveOpenVersion((value) => value + 1);
  }
  useEffect(() => {
    setReceiveQuantity(1);
    setReceiveQuantityInput("1");
  }, [receive?.id]);
  useEffect(() => {
    if (!receive?.id) return;
    const frame = requestAnimationFrame(() => {
      receiveHeading.current?.focus({ preventScroll: true });
      receiveForm.current?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [receive?.id, receiveOpenVersion]);
  useEffect(() => {
    setReceivedLot(null);
  }, [shopId]);
  const [basket, setBasket] = useState<
    {
      barcode: string;
      name: string;
      quantity: number;
      price: number;
      catalogPrice: number;
      batteryHealth: number | null;
      serialized: boolean;
      warranty: string;
      batteryWarranty: string;
      phone: boolean;
    }[]
  >([]);
  const [billPaid, setBillPaid] = useState(true);
  const [scan, setScan] = useState("");
  const [lastScan, setLastScan] = useState<{
    code: string;
    added: boolean;
  } | null>(null);
  const scanInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tab === "Billing" && user && shopId) scanInput.current?.focus();
  }, [tab, user, shopId]);
  const [lastBill, setLastBill] = useState<Bill | null>(null);
  const billOperation = useRef({ signature: "", id: "" });
  const stockOperation = useRef({ signature: "", id: "" });
  const financeOperation = useRef({ signature: "", id: "" });
  const canManage = user?.role === "owner" || user?.role === "admin";
  useEffect(() => {
    setBasket([]);
    setScan("");
    setLastScan(null);
    setLastBill(null);
    setReceive(null);
    setProductOpen(false);
  }, [shopId]);
  useEffect(() => {
    staffApi("session")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);
  useEffect(() => {
    if (user)
      staffApi("shops")
        .then((data: Shop[]) => {
          setShops(data);
        })
        .catch((e) => setError(e.message));
  }, [user, revision]);
  useEffect(() => {
    if (!user || !shopId) return;
    let alive = true;
    setLoading(true);
    setError("");
    const suffix = `?shop=${encodeURIComponent(shopId)}`;
    Promise.all([
      staffApi("inventory" + suffix),
      staffApi("sales" + suffix),
      staffApi("requests" + suffix),
      canManage
        ? staffApi("finances" + suffix + `&period=${period}`)
        : Promise.resolve(null),
      canManage ? staffApi("staff") : Promise.resolve([]),
      user.role === "admin" ? staffApi("audit") : Promise.resolve([]),
      canManage
        ? staffApi("inventory" + suffix + "&deleted=true")
        : Promise.resolve([]),
    ])
      .then(([inventory, sales, orders, money, people, events, deleted]) => {
        if (!alive) return;
        setItems(inventory);
        setDeletedItems(deleted);
        setBills(sales);
        setRequests(orders);
        setFinance(money ?? null);
        setTeam(people ?? []);
        setAudit(events ?? []);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [user, shopId, revision, canManage, period]);
  async function act(work: () => Promise<void>, message: string) {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await work();
      setSuccess(message);
      setRevision((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again");
    } finally {
      setBusy(false);
    }
  }
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(async () => {
      const r = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: f.get("email"),
          password: f.get("password"),
        }),
      });
      if (!r.ok)
        throw new Error(
          "Could not sign in. Check your email/password, or ask the admin to enable your account.",
        );
      const signedIn: StaffUser = await staffApi("session");
      if (signedIn.role === "admin") {
        const available: Shop[] = await staffApi("shops");
        setShops(available);
        if (workspaceShopId(available, signedIn, null) === "mobile") {
          const next = new URLSearchParams(params.toString());
          next.set("shop", "mobile");
          router.replace(`/staff?${next}`, { scroll: false });
        }
      }
      setUser(signedIn);
    }, "Signed in");
  }
  async function logout() {
    await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    setUser(null);
    setItems([]);
    setFinance(null);
    setTeam([]);
    setBasket([]);
    setSuccess("");
    setError("");
  }
  function addBarcode(value: string) {
    let match: ReturnType<typeof scannedItem>;
    try {
      match = scannedItem(items, value);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not identify scanned item",
      );
      return false;
    }
    const p = match?.product;
    if (!p) {
      setError(
        "Barcode not found in this shop. Check the label or search by name.",
      );
      return false;
    }
    if (p.available < 1) {
      setError("This product is out of stock.");
      return false;
    }
    const device = match?.unit;
    if (p.serialized && !device) {
      setError(
        "Choose or scan the individual device to use its selling price.",
      );
      return false;
    }
    value = device?.barcode ?? p.barcode;
    const serialUnit = !!device;
    const sellingPrice = device?.sellingPrice ?? p.sellingPrice;
    setBasket((old) => {
      const row = old.find((l) => l.barcode === value);
      if (row)
        return old.map((l) =>
          l.barcode === value
            ? {
                ...l,
                quantity: serialUnit
                  ? 1
                  : Math.min(l.quantity + 1, p.available),
              }
            : l,
        );
      return [
        ...old,
        {
          barcode: value,
          name: [
            p.groupName || p.name,
            ...(device ? [device.color, device.storage] : [p.color, p.storage]),
          ]
            .filter(Boolean)
            .join(" · "),
          quantity: 1,
          price: sellingPrice,
          catalogPrice: sellingPrice,
          batteryHealth: device?.batteryHealth ?? null,
          serialized: serialUnit,
          phone: p.category === "Phones",
          batteryWarranty: "",
          warranty:
            p.category === "Accessories"
              ? p.warranty || (shop?.accessoryWarranty ?? "")
              : p.category === "Phones" && p.condition === "New"
                ? (shop?.newPhoneWarranty ?? "")
                : "",
        },
      ];
    });
    setScan("");
    scanInput.current?.focus();
    setError("");
    setLastBill(null);
    return true;
  }
  function submitScan(value: string) {
    const code = value.trim();
    if (!code) return;
    if (loading || busy) {
      setError("Wait for shop records to finish loading, then scan again.");
      return;
    }
    const added = addBarcode(code);
    setLastScan({ code, added });
    setScan("");
    scanInput.current?.focus();
  }
  async function deleteItem(item: Item) {
    const name = [
      item.groupName || item.name,
      item.storage,
      item.color,
      item.condition,
    ]
      .filter(Boolean)
      .join(" · ");
    if (
      !window.confirm(
        `Delete ${name}? This removes this option from active inventory, billing and the website. Its ${item.available} available items and all history are retained. You can restore it from Deleted items.`,
      )
    )
      return;
    await act(async () => {
      await staffApi(`products/${item.id}`, "DELETE");
      setProductOpen(false);
      setReceive(null);
      setEdit(null);
      setVariantSource(null);
    }, "Item deleted. Restore it from Deleted items if needed.");
  }
  async function saveProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await act(async () => {
      const payload = {
        shopId,
        ...blankProduct,
        sellingPrice: undefined,
        warranty: edit?.warranty ?? "No warranty",
        name: f.get("name"),
        brand: f.get("brand"),
        category: f.get("category"),
        stockGroup: f.get("stockGroup") ?? "",
        condition: f.get("condition"),
        serialized: f.get("serialized") === "on",
        lowStock: Number(f.get("lowStock")),
        published: f.get("published") === "on",
        summary: f.get("summary"),
        color: f.get("color") ?? (edit ?? variantSource)?.color ?? "",
        storage: f.get("storage") ?? (edit ?? variantSource)?.storage ?? "",
        groupName: f.get("groupName"),

        image: edit?.image ?? "placeholder.svg",
        specs: String(f.get("specs") ?? "")
          .split("\n")
          .filter(Boolean)
          .map((line) => {
            const [key, ...value] = line.split(":");
            return [key.trim(), value.join(":").trim()];
          }),
      };
      await staffApi(
        edit ? `products/${edit.id}` : "products",
        edit ? "PATCH" : "POST",
        payload,
      );
      setProductOpen(false);
      setEdit(null);
    }, "Product saved. Receive stock to make quantities available.");
  }
  async function receiveStock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!receive) return;
    const f = new FormData(e.currentTarget);
    await act(async () => {
      const units = receive.serialized
        ? Array.from({ length: Number(f.get("quantity")) }, (_, i) => {
            const prefix = `device-${i}-`;
            const imei = String(f.get(`${prefix}imei`) ?? "").trim();
            const imei2 = String(f.get(`${prefix}imei2`) ?? "").trim();
            return {
              serial: String(f.get(`${prefix}serial`) ?? "").trim() || imei,
              ...(imei ? { imei } : {}),
              ...(imei2 ? { imei2 } : {}),
              ...readDeviceFields(f, prefix),
            };
          })
        : [];
      const received = await staffApi(
        "stock",
        "POST",
        idempotent(stockOperation, {
          productId: receive.id,
          quantity: Number(f.get("quantity")),
          unitCost: receive.serialized ? 0 : asMinor(f.get("cost")),
          ...(!receive.serialized
            ? {
                sellingPrice: asMinor(f.get("sellingPrice")),
                warranty: String(f.get("warranty")),
              }
            : {}),
          supplier: "",
          reference: "",
          units,
        }),
      );
      setReceivedLot(receive.serialized ? received.id : null);
      setReceive(null);
      setReceiveQuantity(1);
      setReceiveQuantityInput("1");
      stockOperation.current = { signature: "", id: "" };
    }, "Stock received and recorded in movement history.");
  }
  async function bill(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(async () => {
      const data = await staffApi(
        "sales",
        "POST",
        idempotent(billOperation, {
          shopId,
          customerAddress: f.get("customerAddress"),
          customer: f.get("customer"),
          phone: f.get("phone"),
          paid: f.get("paid") === "on",
          method: f.get("method"),
          reference: f.get("reference"),
          lines: basket.map((l) => ({
            barcode: l.barcode,
            quantity: l.quantity,
            unitPrice: l.price,
            warranty: l.warranty,
            batteryWarranty: l.batteryWarranty,
          })),
        }),
      );
      setLastBill(data);
      setBasket([]);
      billOperation.current = { signature: "", id: "" };
    }, "Bill saved. Use Print bill to issue a copy.");
  }
  if (checking)
    return (
      <div className="staff-login">
        <p role="status">Checking your session…</p>
      </div>
    );
  if (!user)
    return (
      <div className="staff-login">
        <Link className="text-link" href="/">
          <ArrowLeft size={16} />
          Back to the shop
        </Link>
        <img
          className="staff-logo"
          src="/brand/dences-original.jpg"
          alt="Dences"
          width={58}
          height={58}
        />
        <h1>Welcome to the shop.</h1>
        <p>Sign in to bill customers and manage your workspace.</p>
        <form onSubmit={login}>
          <Field label="Email">
            <input name="email" type="email" autoComplete="username" required />
          </Field>
          <PasswordField
            label="Password"
            name="password"

            autoComplete="current-password"
            required
          />
          {error && (
            <p className="staff-error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <small>
          Accounts are created by your owner or admin. There is no public staff
          registration.
        </small>
      </div>
    );
  const shop = shops.find((s) => s.id === shopId);
  const tabs = [
    { name: "My account", icon: ShieldCheck },
    { name: "Billing", icon: ReceiptText },
    { name: "Exchange", icon: ReceiptText },
    { name: "Inventory", icon: Boxes },
    { name: "Sold items", icon: ReceiptText },
    { name: "Orders", icon: ClipboardList },
    ...(canManage
      ? [
          { name: "Money & salaries", icon: Wallet },
          { name: "Team", icon: Users },
          { name: "Shop settings", icon: Settings },
        ]
      : []),
    ...(user.role === "admin"
      ? [
          { name: "Statistics", icon: ChartNoAxesCombined },
          { name: "System activity", icon: ShieldCheck },
        ]
      : []),
  ];
  return (
    <div className="staff-workspace">
      <aside className="staff-sidebar">
        <Link href="/" className="staff-brand">
          <img
            src="/brand/dences-original.jpg"
            width={42}
            height={42}
            alt="Dences"
          />
          <span>
            DENCES<small>Computers &amp; Mobile</small>
          </span>
        </Link>
        <nav aria-label="Staff workspace">
          {tabs.map(({ name, icon: Icon }) => (
            <button
              key={name}
              aria-current={tab === name ? "page" : undefined}
              onClick={() => {
                navigateWorkspace("tab", name);
                setError("");
                setSuccess("");
              }}
            >
              <Icon size={19} />
              {name}
              {name === "Orders" &&
                requests.filter((r) => r.status === "NEW").length > 0 && (
                  <span className="staff-count">
                    {requests.filter((r) => r.status === "NEW").length}
                  </span>
                )}
            </button>
          ))}
        </nav>
        <div className="staff-profile">
          <strong>{user.name}</strong>
          <span>{user.role === "worker" ? "Employee" : user.role}</span>
          <button onClick={logout}>
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </aside>
      <section className="staff-main">
        <header className="staff-top">
          <div>
            <h1>{tab}</h1>
            <p>
              {tab === "Billing"
                ? "Scan, check the bill, then record payment."
                : tab === "Exchange"
                  ? "Trade in a customer phone and settle the difference."
                  : tab === "Inventory"
                    ? "Every item, in its right shop."
                    : tab === "Orders"
                      ? "Customer requests, payment evidence and handover."
                      : tab === "Statistics"
                        ? "Sales, stock performance and recorded business costs."
                        : tab === "Sold items"
                          ? "Completed sales and device history for this shop."
                          : tab === "Money & salaries"
                            ? "Recorded sales, operating costs and salary payments."
                            : tab === "Team"
                              ? "Individual accounts with clear responsibilities."
                              : tab === "Shop settings"
                                ? "The details printed on new bills."
                                : "A record of privileged and business actions."}
            </p>
          </div>
          <Field label="Current shop">
            <select
              value={shopId}
              onChange={(e) => {
                navigateWorkspace("shop", e.target.value);
                setBasket([]);
                setLastBill(null);
                setReceive(null);
                setProductOpen(false);
              }}
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.id}
                </option>
              ))}
            </select>
          </Field>
        </header>
        <div className="staff-messages" aria-live="polite">
          {error && (
            <p role="alert" className="staff-error">
              {error}
            </p>
          )}
          {success && <p className="staff-success">{success}</p>}
          {loading && <p role="status">Refreshing shop records…</p>}
        </div>
        {tab === "Exchange" && (
          <ExchangePanel
            key={shopId}
            shopId={shopId}
            items={items}
            canManage={canManage}
            onComplete={() => setRevision((n) => n + 1)}
          />
        )}
        {tab === "Billing" && (
          <>
            <div className="staff-billing">
              <div>
                <form
                  className="staff-scan"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitScan(scanInput.current?.value ?? scan);
                  }}
                >
                  <Barcode size={25} />
                  <input
                    ref={scanInput}
                    autoFocus
                    aria-label="Scan barcode, QR, IMEI or serial"
                    aria-describedby="scanner-instructions scanner-result"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!e.repeat) submitScan(e.currentTarget.value);
                      }
                    }}
                    value={scan}
                    onChange={(e) => setScan(e.target.value)}
                    placeholder="Scan barcode, QR or IMEI, then Enter"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                  <button
                    className="button primary"
                    disabled={!scan.trim() || loading || busy}
                  >
                    Add item
                  </button>
                </form>
                <p className="staff-hint" id="scanner-instructions">
                  Click the scan box, then scan a Dences label, IMEI or serial.
                  Your scanner should send Enter. You can also click Add item.
                </p>
                <p
                  className="staff-hint scanner-result"
                  id="scanner-result"
                  role="status"
                >
                  {lastScan
                    ? `${lastScan.added ? "Added to bill" : "Not added"}: ${lastScan.code}${lastScan.added ? ". Ready for the next scan." : ". Check the message above, then scan again."}`
                    : "Ready to scan."}
                </p>
                <label className="staff-search">
                  <Search size={18} />
                  <input
                    aria-label="Search products for billing"
                    placeholder="Or find an item by name"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <div className="staff-picker">
                  {items
                    .filter((p) => matchesInventoryItem(p, query))
                    .flatMap((p) =>
                      p.serialized
                        ? p.units
                            .filter((u) => !u.sold)
                            .map((u) => (
                              <button
                                key={u.id}
                                onClick={() => addBarcode(u.barcode)}
                              >
                                <span>
                                  <strong>{p.groupName || p.name}</strong>
                                  <small>
                                    {[u.storage, u.color, p.condition]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </small>
                                  <small>
                                    {u.imei || u.serial} ·{" "}
                                    {u.batteryHealth == null
                                      ? "Battery unknown"
                                      : `Battery ${u.batteryHealth}%`}
                                  </small>
                                </span>
                                <b>{cash(u.sellingPrice ?? p.sellingPrice)}</b>
                                <Plus size={17} />
                              </button>
                            ))
                        : [
                            <button
                              key={p.id}
                              disabled={p.available < 1}
                              onClick={() => addBarcode(p.barcode)}
                            >
                              <span>
                                <strong>{p.name}</strong>
                                <small>
                                  {p.available} available · {p.condition} ·{" "}
                                  {[p.color, p.storage]
                                    .filter(Boolean)
                                    .join(" / ")}
                                </small>
                              </span>
                              <b>{cash(p.sellingPrice)}</b>
                              <Plus size={17} />
                            </button>,
                          ],
                    )}
                  {!items.length && (
                    <Empty>
                      No products yet. The owner or admin can add items in
                      Inventory.
                    </Empty>
                  )}
                </div>
              </div>
              <form className="staff-bill" onSubmit={bill}>
                <h2>
                  Current bill <span>{basket.length} lines</span>
                </h2>
                {!basket.length && (
                  <Empty>Scan or select an item to start a bill.</Empty>
                )}
                {basket.map((l, index) => (
                  <div className="staff-basket-line" key={l.barcode}>
                    <strong>
                      {l.name}
                      {l.batteryHealth != null
                        ? ` · Battery ${l.batteryHealth}%`
                        : ""}
                    </strong>
                    <small>{l.barcode}</small>
                    <small>
                      Stock price: {cash(l.catalogPrice)} each. Change the
                      agreed price for this bill below.
                    </small>
                    {l.price < l.catalogPrice && (
                      <p className="staff-line-discount">
                        Discount:{" "}
                        {cash((l.catalogPrice - l.price) * l.quantity)} total
                      </p>
                    )}
                    <div>
                      <Field label="Qty">
                        <QuantityInput
                          min={1}
                          max={l.serialized ? 1 : 1000}
                          value={l.quantity}
                          required
                          onValueChange={(value) =>
                            setBasket((old) =>
                              old.map((x, i) =>
                                i === index ? { ...x, quantity: value } : x,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label="Agreed unit price (LKR)">
                        <MoneyInput
                          min="0"
                          defaultValue={l.price / 100}
                          required
                          onValueChange={(value) => {
                            if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) return;
                            setBasket((old) =>
                              old.map((x, i) =>
                                i === index
                                  ? { ...x, price: asMinor(value) }
                                  : x,
                              ),
                            );
                          }}
                        />
                      </Field>
                      <Field label="Warranty agreed at sale *">
                        <input
                          required
                          maxLength={500}
                          list="sale-warranty-options"
                          value={l.warranty}
                          placeholder="Choose or enter warranty"
                          onChange={(e) =>
                            setBasket((old) =>
                              old.map((x, i) =>
                                i === index
                                  ? { ...x, warranty: e.target.value }
                                  : x,
                              ),
                            )
                          }
                        />
                      </Field>
                      {l.phone && (
                        <Field label="Battery warranty">
                          <input
                            maxLength={500}
                            value={l.batteryWarranty}
                            placeholder="e.g. 3 months or No battery warranty"
                            onChange={(e) =>
                              setBasket((old) =>
                                old.map((x, i) =>
                                  i === index
                                    ? { ...x, batteryWarranty: e.target.value }
                                    : x,
                                ),
                              )
                            }
                          />
                        </Field>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${l.name}`}
                        onClick={() =>
                          setBasket((old) => old.filter((_, i) => i !== index))
                        }
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="staff-bill-total">
                  <span>Total</span>
                  <strong>
                    {cash(basket.reduce((s, l) => s + l.quantity * l.price, 0))}
                  </strong>
                </div>
                <Field label="Customer address *">
                  <textarea name="customerAddress" maxLength={500} required />
                </Field>
                <Field label="Customer name *">
                  <input name="customer" maxLength={150} required />
                </Field>
                <Field label="Customer phone *">
                  <input
                    name="phone"
                    type="tel"
                    maxLength={30}
                    minLength={7}
                    pattern="[+0-9 ()-]{7,30}"
                    required
                  />
                </Field>
                <PaymentFields requireReference={billPaid} chooseMethod />
                <datalist id="sale-warranty-options">
                  {[
                    "7 days",
                    "1 month",
                    "3 months",
                    "6 months",
                    "12 months",
                    "Manufacturer warranty — see supplied terms",
                    "No additional commercial warranty",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </datalist>
                <label className="staff-check">
                  <input
                    name="paid"
                    type="checkbox"
                    checked={billPaid}
                    onChange={(e) => setBillPaid(e.target.checked)}
                  />
                  Full payment received and checked
                </label>
                <p className="staff-hint">
                  Uncheck to create an unpaid bill. Unpaid bills do not deduct
                  stock; goods must stay in the shop.
                </p>
                <button
                  className="button primary"
                  disabled={busy || !basket.length || loading}
                >
                  Save bill
                </button>
                {lastBill && (
                  <Link
                    className="button secondary"
                    href={`/staff/bills/${lastBill.id}`}
                    target="_blank"
                  >
                    <Printer size={17} />
                    Print {lastBill.number}
                  </Link>
                )}
              </form>
            </div>
            <h2 className="staff-section-title">Recent bills</h2>
            <div className="staff-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Bill</th>
                    <th>Customer</th>
                    <th>Status</th>
                    <th>Total</th>
                    <th>Copy</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b.id}>
                      <td>{b.number}</td>
                      <td>{b.customer || "Walk-in"}</td>
                      <td>
                        <span
                          className={`staff-status ${b.status === "PAID" ? "good" : ""}`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td>{cash(b.total)}</td>
                      <td>
                        <Link href={`/staff/bills/${b.id}`} target="_blank">
                          View / print
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!bills.length && <Empty>No bills recorded for this shop.</Empty>}
            </div>
          </>
        )}
        {tab === "Statistics" && user.role === "admin" && (
          <StatisticsPanel shopId={shopId} revision={revision} />
        )}
        {tab === "Sold items" && (
          <section className="inventory-flat-table sold-items-table">
            <h2>Sold items</h2>
            <label className="staff-search">
              <Search size={18} />
              <input
                type="search"
                value={soldQuery}
                maxLength={200}
                onChange={(e) => setSoldQuery(e.target.value)}
                placeholder="Search IMEI, serial, item, barcode or bill"
                aria-label="Search sold items"
              />
            </label>
            {soldLoading ? (
              <p role="status">Loading sold items…</p>
            ) : (
              <>
                <div className="staff-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Qty</th>
                        <th>Sold price</th>
                        <th>Customer / worker</th>
                        <th>Sold date</th>
                        <th>Bill</th>
                      </tr>
                    </thead>
                    <tbody>
                      {soldRows.items.map((row) => (
                        <tr key={row.id}>
                          <td data-label="Item">
                            <strong>{row.name}</strong>
                            {row.identifiers.map((u, i) => (
                              <small key={i}>
                                {[
                                  u.imei || u.serial,
                                  u.color,
                                  u.storage,
                                  u.importCountry
                                    ? `Imported from ${u.importCountry}`
                                    : "",
                                  u.batteryHealth != null
                                    ? `Battery ${u.batteryHealth}%`
                                    : "",
                                  u.receivedAt
                                    ? `Received ${new Date(u.receivedAt).toLocaleDateString("en-LK", { timeZone: "Asia/Colombo" })}`
                                    : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </small>
                            ))}
                          </td>
                          <td data-label="Quantity">{row.quantity}</td>
                          <td data-label="Sold price">{cash(row.unitPrice)}</td>
                          <td data-label="Customer / worker">
                            {row.sale.customer}
                            <small>
                              {row.sale.soldByName || "Not recorded"}
                            </small>
                          </td>
                          <td data-label="Sold date">
                            {new Date(row.sale.paidAt).toLocaleDateString(
                              "en-LK",
                              { timeZone: "Asia/Colombo" },
                            )}
                          </td>
                          <td data-label="Bill">
                            <Link
                              href={`/staff/bills/${row.sale.id}`}
                              target="_blank"
                            >
                              {row.sale.number}
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!soldRows.items.length && (
                  <Empty>
                    {soldSearch
                      ? "No sold items match this search."
                      : "No sold items recorded for this shop."}
                  </Empty>
                )}
                <div className="staff-row-actions">
                  <button
                    disabled={soldOffset === 0}
                    onClick={() => setSoldOffset((n) => Math.max(0, n - 100))}
                  >
                    Previous
                  </button>
                  <span>Page {soldOffset / 100 + 1}</span>
                  <button
                    disabled={!soldRows.hasMore}
                    onClick={() => setSoldOffset((n) => n + 100)}
                  >
                    Next
                  </button>
                </div>
              </>
            )}
          </section>
        )}
        {tab === "Inventory" && (
          <>
            <div className="staff-actions">
              <label className="staff-search">
                <Search size={18} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search names, brands or barcodes"
                  aria-label="Search inventory"
                />
              </label>
              {canManage && (
                <button
                  className="button primary"
                  onClick={() => {
                    setProductOpen(true);
                    setEdit(null);
                    setVariantSource(null);
                    setReceive(null);
                  }}
                >
                  <Plus size={17} />
                  Add product
                </button>
              )}
            </div>
            {canManage && (
              <QuickStock
                key={shopId}
                shopId={shopId}
                items={items}
                onSaved={() => setRevision((n) => n + 1)}
              />
            )}
            {canManage && (
              <Link
                className="button secondary"
                href={`/staff/labels/all?shop=${encodeURIComponent(shopId)}`}
              >
                Choose stickers to print
              </Link>
            )}
            {canManage && productOpen && (
              <form
                className="staff-editor"
                key={
                  edit?.id ??
                  (variantSource ? `option-${variantSource.id}` : "new")
                }
                onSubmit={saveProduct}
              >
                <div className="staff-editor-heading">
                  <h2>
                    {edit
                      ? "Edit product"
                      : variantSource
                        ? "Add a colour / storage option"
                        : "Add a product"}
                  </h2>
                  <button type="button" onClick={() => setProductOpen(false)}>
                    Close
                  </button>
                </div>
                <PhonePresetPicker
                  key={edit?.id ?? variantSource?.id ?? "new"}
                  onPhoneSelected={() => setProductSerialized(true)}
                  canApply={!edit && !variantSource}
                  initialModel={
                    (edit ?? variantSource)?.groupName ||
                    (edit ?? variantSource)?.name ||
                    ""
                  }
                  initialBrand={(edit ?? variantSource)?.brand || ""}
                />
                <div className="staff-form-grid">
                  <Field label="Product name *">
                    <input
                      name="name"
                      defaultValue={(edit ?? variantSource)?.name}
                      required
                      maxLength={200}
                    />
                  </Field>
                  <Field label="Accessory group (optional)">
                    <input
                      name="stockGroup"
                      maxLength={100}
                      defaultValue={edit?.stockGroup ?? ""}
                      placeholder="e.g. Cables, Docks, Back Covers"
                    />
                  </Field>
                  <Field label="Brand">
                    <input
                      name="brand"
                      defaultValue={(edit ?? variantSource)?.brand}
                      maxLength={100}
                    />
                  </Field>
                  <Field label="Item type">
                    <select
                      name="category"
                      onChange={(e) => {
                        if (e.target.value === "Phones" && !edit) {
                          setProductSerialized(true);
                          const tracking =
                            e.currentTarget.form?.elements.namedItem(
                              "serialized",
                            );
                          if (tracking instanceof HTMLInputElement)
                            tracking.checked = true;
                        }
                      }}
                      defaultValue={
                        (edit ?? variantSource)?.category ?? "Accessories"
                      }
                    >
                      {["Accessories", "Phones", "Laptops"].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Condition">
                    <select
                      name="condition"
                      defaultValue={(edit ?? variantSource)?.condition ?? "New"}
                    >
                      <option>New</option>
                      <option>Used</option>
                    </select>
                  </Field>
                  <Field label="Low-stock alert at">
                    <input
                      name="lowStock"
                      type="number"
                      min={0}
                      max={10000}
                      defaultValue={(edit ?? variantSource)?.lowStock ?? 3}
                      required
                    />
                  </Field>
                  <Field label="Model / product group (optional)">
                    <input
                      name="groupName"
                      maxLength={150}
                      defaultValue={(edit ?? variantSource)?.groupName ?? ""}
                      list="product-model-groups"
                      placeholder="e.g. iPhone 14"
                    />
                    <datalist id="product-model-groups">
                      {[
                        ...new Set(
                          items.map((p) => p.groupName).filter(Boolean),
                        ),
                      ].map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </Field>
                  {!productSerialized && (
                    <>
                      <Field label="Storage (optional)">
                        <input
                          name="storage"
                          list="phone-storage-options"
                          maxLength={100}
                          defaultValue={edit?.storage ?? ""}
                          placeholder="e.g. 128 GB"
                        />
                      </Field>
                      <PhoneColorField
                        model={
                          (edit ?? variantSource)?.groupName ||
                          (edit ?? variantSource)?.name ||
                          ""
                        }
                        brand={(edit ?? variantSource)?.brand || ""}
                        initialColor={edit?.color ?? ""}
                      />
                    </>
                  )}
                </div>
                <Field label="Description">
                  <textarea
                    name="summary"
                    defaultValue={(edit ?? variantSource)?.summary}
                    rows={3}
                    maxLength={2000}
                  />
                </Field>
                <Field label="Specifications (one per line, e.g. Storage: 128 GB)">
                  <textarea
                    name="specs"
                    rows={3}
                    defaultValue={(edit ?? variantSource)?.specs
                      .map((s) => s.join(": "))
                      .join("\n")}
                  />
                </Field>
                <label className="staff-check">
                  <input
                    name="serialized"
                    type="checkbox"
                    checked={productSerialized}
                    onChange={(e) => setProductSerialized(e.target.checked)}
                    disabled={!!edit}
                  />
                  {edit && (
                    <input
                      name="serialized"
                      type="hidden"
                      value={edit.serialized ? "on" : ""}
                    />
                  )}
                  Track individual serial / IMEI numbers
                </label>
                <label className="staff-check">
                  <input
                    name="published"
                    type="checkbox"
                    defaultChecked={(edit ?? variantSource)?.published}
                  />
                  Publish on the customer website
                </label>
                <p className="staff-hint">
                  Use the same model group for all colours/storage options. Each
                  option keeps its own price, barcode and stock. Leave the group
                  blank for a standalone item.
                </p>
                <p className="staff-hint">
                  A unique stock ID is generated automatically. Each received
                  device gets its own QR sticker. Product photos use the neutral
                  placeholder until an image is configured.
                </p>
                <button className="button primary" disabled={busy}>
                  Save product
                </button>
              </form>
            )}
            {canManage && receive && (
              <form
                className="staff-editor receive-stock-editor"
                ref={receiveForm}
                aria-labelledby="receive-stock-heading"
                onSubmit={receiveStock}
                key={receive.id}
              >
                <div className="staff-editor-heading">
                  <h2
                    id="receive-stock-heading"
                    ref={receiveHeading}
                    tabIndex={-1}
                  >
                    Receive · {receive.name}
                  </h2>
                  <button type="button" onClick={() => setReceive(null)}>
                    Close
                  </button>
                </div>
                <div className="staff-form-grid">
                  <Field label="Quantity *">
                    <input
                      name="quantity"
                      type="number"
                      min={1}
                      max={receive.serialized ? 500 : 10000}
                      step={1}
                      value={receiveQuantityInput}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (!/^\d*$/.test(value)) return;
                        setReceiveQuantityInput(value);
                        const quantity = Number(value);
                        // Keep entered device details mounted while the quantity
                        // is temporarily blank or invalid during editing.
                        if (
                          quantity >= 1 &&
                          quantity <= (receive.serialized ? 500 : 10000)
                        )
                          setReceiveQuantity(quantity);
                      }}
                      required
                    />
                  </Field>
                  {!receive.serialized && (
                    <Field label="Selling price per item (LKR) *">
                      <MoneyInput
                        name="sellingPrice"
                        min="0.01"
                        required
                        defaultValue={
                          receive.sellingPrice > 0
                            ? receive.sellingPrice / 100
                            : ""
                        }
                      />
                    </Field>
                  )}
                  {!receive.serialized && (
                    <Field label="Warranty *">
                      <input
                        name="warranty"
                        required
                        maxLength={500}
                        defaultValue={
                          receive.warranty === "No warranty"
                            ? ""
                            : receive.warranty
                        }
                        placeholder="e.g. 6 months or No warranty"
                      />
                    </Field>
                  )}
                  {!receive.serialized && (
                    <Field label="Purchase cost per item (LKR) *">
                      <MoneyInput name="cost" min="0" required />
                    </Field>
                  )}
                </div>
                {receive.serialized && (
                  <div className="device-receive-list">
                    <p className="staff-hint">
                      One row per physical device. Phones need an IMEI; other
                      devices need a serial. Version and battery health must
                      come from the actual device; leave unknown values blank.
                    </p>
                    {Array.from({ length: receiveQuantity }, (_, i) => (
                      <fieldset key={i} className="device-receive-row">
                        <legend>Device {i + 1}</legend>
                        <div className="staff-form-grid">
                          {receive.category !== "Phones" && (
                            <Field label="Serial number">
                              <input
                                name={`device-${i}-serial`}
                                maxLength={100}
                                required
                              />
                            </Field>
                          )}
                          <Field label="IMEI">
                            <input
                              name={`device-${i}-imei`}
                              required={receive.category === "Phones"}
                              inputMode="numeric"
                              pattern="[0-9]{15}"
                              maxLength={15}
                            />
                          </Field>
                          <Field label="Second IMEI">
                            <input
                              name={`device-${i}-imei2`}
                              inputMode="numeric"
                              pattern="[0-9]{15}"
                              maxLength={15}
                            />
                          </Field>
                        </div>
                        <DeviceFields
                          prefix={`device-${i}-`}
                          receiving
                          product={receive}
                        />
                      </fieldset>
                    ))}
                  </div>
                )}
                <button className="button primary" disabled={busy}>
                  Receive stock
                </button>
              </form>
            )}
            <DeviceSuggestions
              versions={items.flatMap((p) => p.units.map((u) => u.osVersion))}
            />
            {canManage && (
              <>
                <div className="staff-row-actions inventory-print-actions">
                  <Link
                    className="button secondary"
                    href={`/staff/labels/all?shop=${encodeURIComponent(shopId)}`}
                    target="_blank"
                  >
                    All available device stickers
                  </Link>
                  {receivedLot && (
                    <Link
                      className="button secondary"
                      target="_blank"
                      href={`/staff/labels/all?shop=${encodeURIComponent(shopId)}&lot=${encodeURIComponent(receivedLot)}`}
                    >
                      Stickers from last receiving
                    </Link>
                  )}
                </div>
              </>
            )}
            <section
              className="inventory-flat-table"
              aria-labelledby="inventory-table-heading"
            >
              <h2 id="inventory-table-heading">Stock overview</h2>
              <div className="inventory-stock-toolbar">
                <p className="staff-hint" role="status">
                  {visibleStock.reduce((total, p) => total + p.available, 0)}{" "}
                  units available · {visibleStock.length} product variants
                </p>
                <label className="staff-field">
                  Show stock
                  <select
                    value={stockFilter}
                    onChange={(e) => setStockFilter(e.target.value)}
                  >
                    <option value="all">Available items</option>
                    <option value="available">In stock</option>
                    <option value="low">Low stock</option>
                  </select>
                </label>
              </div>
              <div className="staff-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Product / variant</th>
                      <th>Available</th>
                      <th>Selling price</th>
                      {canManage && <th>Stock cost</th>}
                      <th>Website</th>
                      {canManage && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleStock.map((p) => (
                      <tr key={p.id}>
                        <td data-label="Product">
                          <strong>{p.groupName || p.name}</strong>
                          <small>
                            {[
                              p.serialized
                                ? [
                                    ...new Set(
                                      p.units
                                        .filter((u) => !u.sold)
                                        .map((u) => u.color)
                                        .filter(Boolean),
                                    ),
                                  ].join(" / ")
                                : p.color,
                              p.serialized
                                ? [
                                    ...new Set(
                                      p.units
                                        .filter((u) => !u.sold)
                                        .map((u) => u.storage)
                                        .filter(Boolean),
                                    ),
                                  ].join(" / ")
                                : p.storage,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                          <small>
                            {p.condition} · {p.category}
                            {p.serialized ? " · Serialized" : ""}
                          </small>
                          <small className="staff-code">{p.barcode}</small>
                        </td>
                        <td
                          data-label="Available"
                          className="inventory-stock-count"
                        >
                          <strong>{p.available}</strong>
                          <span
                            className={`staff-status ${p.available <= p.lowStock ? "warn" : "good"}`}
                          >
                            {p.available === 0
                              ? "Out of stock"
                              : p.available <= p.lowStock
                                ? "Low stock"
                                : "In stock"}
                          </span>
                        </td>
                        <td data-label="Selling price">
                          {p.sellingPrice > 0 ? (
                            <>
                              {cash(p.sellingPrice)}
                              {p.sellingPriceMax != null &&
                              p.sellingPriceMax !== p.sellingPrice
                                ? ` – ${cash(p.sellingPriceMax)}`
                                : ""}
                            </>
                          ) : (
                            "Set when receiving"
                          )}
                        </td>
                        {canManage && (
                          <td data-label="Stock cost">
                            {cash(p.stockValue ?? 0)}
                          </td>
                        )}
                        <td data-label="Website">
                          {p.published ? "Published" : "Hidden"}
                        </td>
                        {canManage && (
                          <td data-label="Manage">
                            <details className="inventory-product-actions">
                              <summary>Manage product</summary>
                              <div className="staff-row-actions">
                                <button
                                  className="staff-danger"
                                  disabled={busy}
                                  onClick={() => {
                                    void deleteItem(p);
                                  }}
                                >
                                  Delete item
                                </button>
                                <button
                                  onClick={() => {
                                    setEdit(p);
                                    setVariantSource(null);
                                    setProductOpen(true);
                                    setReceive(null);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => {
                                    openReceiveStock(p);
                                  }}
                                >
                                  Receive
                                </button>
                                {p.groupName && (
                                  <button
                                    onClick={() => {
                                      setEdit(null);
                                      setVariantSource(p);
                                      setProductOpen(true);
                                      setReceive(null);
                                    }}
                                  >
                                    Add option
                                  </button>
                                )}
                                <Link
                                  target="_blank"
                                  href={`/staff/labels/${p.barcode}`}
                                >
                                  Labels
                                </Link>
                                <label className="staff-photo-action">
                                  Photo
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    aria-label={`Update photo for ${p.name}`}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      void act(async () => {
                                        if (file.size > 2 * 1024 * 1024)
                                          throw new Error(
                                            "Use an image up to 2 MB",
                                          );
                                        const response = await fetch(
                                          `/api/business/images/${p.id}`,
                                          {
                                            method: "POST",
                                            headers: {
                                              "Content-Type": file.type,
                                            },
                                            body: file,
                                          },
                                        );
                                        if (!response.ok)
                                          throw new Error(
                                            (await response.json()).error ??
                                              "Photo upload failed",
                                          );
                                      }, "Product photo saved");
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                              </div>
                            </details>
                            {p.serialized && (
                              <details className="inventory-device-list">
                                <summary>
                                  View available devices (
                                  {p.units.filter((u) => !u.sold).length})
                                </summary>
                                <p className="staff-hint">
                                  {p.units.filter((u) => !u.sold).length}{" "}
                                  available devices
                                </p>
                                {p.units
                                  .filter((u) => !u.sold)
                                  .map((u) => (
                                    <div className="staff-unit" key={u.id}>
                                      <span>
                                        {p.category === "Phones"
                                          ? `IMEI: ${u.imei || "Not recorded"}`
                                          : u.serial}
                                      </span>
                                      <strong>
                                        {cash(u.sellingPrice ?? p.sellingPrice)}
                                      </strong>
                                      <span className="staff-hint">
                                        {[
                                          u.imei2 ? `IMEI 2: ${u.imei2}` : "",
                                          u.batteryHealth == null
                                            ? "Battery health unknown"
                                            : `Battery ${u.batteryHealth}%`,
                                          u.color,
                                          u.storage,
                                          u.importCountry
                                            ? `Imported from ${u.importCountry}`
                                            : "",
                                          u.grade ? `Grade ${u.grade}` : "",
                                          normalizeDeviceOs(p, u.osVersion) ||
                                            "OS version unknown",
                                          `Received: ${new Date(u.receivedAt).toLocaleDateString("en-LK", { timeZone: "Asia/Colombo" })}`,
                                          u.soldAt
                                            ? `Sold: ${new Date(u.soldAt).toLocaleDateString("en-LK", { timeZone: "Asia/Colombo" })}`
                                            : "Available",
                                          canManage && u.unitCost != null
                                            ? `Cost: ${cash(u.unitCost)}`
                                            : "",
                                          u.barcode,
                                        ]
                                          .filter(Boolean)
                                          .join(" · ")}
                                      </span>
                                      <Link
                                        href={`/staff/labels/${u.barcode}`}
                                        target="_blank"
                                      >
                                        Print device label
                                      </Link>
                                      <button
                                        type="button"
                                        disabled={busy || u.sold}
                                        onClick={() =>
                                          setEditingInventoryUnit(
                                            editingInventoryUnit === u.id
                                              ? null
                                              : u.id,
                                          )
                                        }
                                      >
                                        {editingInventoryUnit === u.id
                                          ? "Cancel editing"
                                          : "Edit device details"}
                                      </button>
                                      {editingInventoryUnit === u.id && (
                                        <form
                                          onSubmit={(e) => {
                                            e.preventDefault();
                                            const details = readDeviceFields(
                                              new FormData(e.currentTarget),
                                            );
                                            void act(async () => {
                                              await staffApi(
                                                `devices/${u.id}`,
                                                "PATCH",
                                                details,
                                              );
                                              setEditingInventoryUnit(null);
                                            }, "Device details saved");
                                          }}
                                        >
                                          <DeviceFields
                                            prefix=""
                                            unit={u}
                                            product={p}
                                          />
                                          <button
                                            className="button secondary"
                                            disabled={busy}
                                          >
                                            Save device details
                                          </button>
                                        </form>
                                      )}
                                    </div>
                                  ))}
                                {!p.units.length && (
                                  <p className="staff-hint">
                                    No available devices. Receive stock to add
                                    devices.
                                  </p>
                                )}
                              </details>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {items.length > 0 && !visibleStock.length && (
                  <Empty>
                    No products match this search and stock filter. Clear the
                    search or select All stock.
                  </Empty>
                )}
                {!items.length && (
                  <Empty>
                    {canManage
                      ? "Add your first product, then receive its stock. No sample inventory has been loaded."
                      : "The owner or admin has not added stock yet."}
                  </Empty>
                )}
              </div>
            </section>
            {canManage && (
              <details className="inventory-table-details">
                <summary>Products without available stock</summary>
                <p className="staff-hint">
                  Receive stock for an existing product or finish a new product.
                </p>
                {items
                  .filter(
                    (p) => p.available === 0 && matchesInventoryItem(p, query),
                  )
                  .map((p) => (
                    <div className="inventory-device" key={p.id}>
                      <strong>
                        {[p.groupName || p.name, p.color, p.storage]
                          .filter(Boolean)
                          .join(" · ")}
                      </strong>
                      <div className="staff-row-actions">
                        <button
                          onClick={() => {
                            openReceiveStock(p);
                          }}
                        >
                          Receive stock
                        </button>
                        <button
                          onClick={() => {
                            setEdit(p);
                            setVariantSource(null);
                            setProductOpen(true);
                            setReceive(null);
                          }}
                        >
                          Edit product
                        </button>
                        <button
                          type="button"
                          className="staff-danger"
                          disabled={busy}
                          onClick={() => {
                            void deleteItem(p);
                          }}
                        >
                          Delete item
                        </button>
                      </div>
                    </div>
                  ))}
              </details>
            )}
            {canManage && (
              <details className="inventory-table-details">
                <summary>Deleted items ({deletedItems.length})</summary>
                <p className="staff-hint">
                  Deleted items are unavailable for sales and hidden from the
                  website. Stock and history remain recorded. Restoring keeps
                  the item unpublished until you publish it again.
                </p>
                {deletedItems.map((p) => (
                  <div className="inventory-device" key={p.id}>
                    <strong>
                      {[p.groupName || p.name, p.storage, p.color, p.condition]
                        .filter(Boolean)
                        .join(" · ")}
                    </strong>
                    <p>
                      {p.available} in retained stock ·{" "}
                      {cash(p.stockValue ?? 0)} stock cost
                    </p>
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() => {
                        void act(async () => {
                          await staffApi(`products/${p.id}/restore`, "PATCH");
                        }, "Item restored. Publish it when ready.");
                      }}
                    >
                      Restore item
                    </button>
                  </div>
                ))}
                {!deletedItems.length && (
                  <p className="staff-hint">No deleted items in this shop.</p>
                )}
              </details>
            )}
          </>
        )}
        {tab === "Orders" && (
          <>
            <div className="staff-actions">
              <span>{requests.length} recent requests</span>
              <button
                className="button secondary"
                onClick={() => setRevision((n) => n + 1)}
              >
                Refresh
              </button>
            </div>
            {!requests.length && (
              <Empty>
                Customer requests and quotation enquiries will appear here.
              </Empty>
            )}
            <div className="staff-requests">
              {requests.map((r) => (
                <article className="staff-request" key={r.id}>
                  <div className="staff-editor-heading">
                    <div>
                      <h2>{r.number}</h2>
                      <small>
                        {r.kind} · {r.name} · {r.phone}
                      </small>
                    </div>
                    <span className="staff-status">
                      {r.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <p>{r.address}</p>
                  {r.lines.map((l, i) => (
                    <p key={i}>
                      {l.quantity} × {l.name} · {cash(l.unitPrice)}
                    </p>
                  ))}
                  <p>{r.message}</p>
                  {r.paymentReference && (
                    <p>Payment trace: {r.paymentReference}</p>
                  )}
                  {r.evidenceType && (
                    <a
                      className="text-link"
                      href={`/api/business/evidence/${r.id}`}
                    >
                      Download private receipt
                    </a>
                  )}
                  <form
                    className="staff-form-row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void act(async () => {
                        await staffApi(`requests/${r.id}`, "PATCH", {
                          status: f.get("status"),
                          saleId: f.get("saleId") || undefined,
                        });
                      }, "Request updated");
                    }}
                  >
                    <Field label="Status">
                      <select name="status" defaultValue={r.status}>
                        {[
                          "NEW",
                          "QUOTED",
                          "AWAITING_PAYMENT",
                          "ACCEPTED",
                          "PREPARING",
                          "DISPATCHED",
                          "COMPLETED",
                          "REJECTED",
                        ].map((s) => (
                          <option key={s} value={s}>
                            {s.replaceAll("_", " ")}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Linked paid bill">
                      <select name="saleId" defaultValue={r.saleId ?? ""}>
                        <option value="">Choose paid bill</option>
                        {bills
                          .filter((b) => b.status === "PAID")
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.number}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <button className="button secondary" disabled={busy}>
                      Save status
                    </button>
                  </form>
                  <small>
                    Verify the actual payment and create its paid bill in
                    Billing before acceptance or delivery.
                  </small>
                </article>
              ))}
            </div>
          </>
        )}
        {tab === "Money & salaries" && canManage && finance && (
          <>
            <div className="staff-actions">
              <Field label="Report period (Asia/Colombo)">
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                >
                  {[
                    ["day", "Today"],
                    ["week", "This week"],
                    ["month", "This month"],
                    ["year", "This year"],
                    ["all", "All recorded dates"],
                  ].map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <dl className="statistics-totals">
              {[
                ["Shop sales value", finance.revenue],
                ["Payments collected", finance.cashCollected],
                ["Cost of sold items", finance.cost],
                ["Shop phone / item margin", finance.phoneMargin],
                ["Exchange balances", finance.exchangeCollected],
                ["Total profit before expenses", finance.grossProfit],
                ["Expenses", finance.expenseTotal],
                ["Salaries paid", finance.salaryTotal],
                ["Net recorded profit", finance.netProfit],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <dt>{label}</dt>
                  <dd>{cash(Number(value))}</dd>
                </div>
              ))}
            </dl>
            <p className="staff-hint">
              Selected period for this shop. Weeks begin Monday. Unpaid bills
              are excluded. These figures include recorded expenses and salary
              payments, not a statutory accounting ledger. For exchanges, total
              profit includes the shop phone margin plus the balance collected.
              Payments collected excludes the customer phone’s agreed value.
            </p>
            <div className="staff-management-grid">
              <section>
                <h2>Salary payments</h2>
                <form
                  className="staff-editor compact"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    void act(async () => {
                      await staffApi(
                        "salaries",
                        "POST",
                        idempotent(financeOperation, {
                          employeeId: f.get("employeeId"),
                          period: f.get("period"),
                          amount: asMinor(f.get("amount")),
                          method: f.get("method"),
                          reference: f.get("reference"),
                        }),
                      );
                      financeOperation.current = { signature: "", id: "" };
                      form.reset();
                      setSalaryEmployee("");
                      setSalaryAmount("");
                      setSalaryOverride(false);
                    }, "Salary payment recorded");
                  }}
                >
                  <Field label="Employee">
                    <select
                      name="employeeId"
                      value={salaryEmployee}
                      onChange={(e) => {
                        setSalaryEmployee(e.target.value);
                        setSalaryOverride(false);
                      }}
                      required
                    >
                      <option value="">Choose employee</option>
                      {finance.employees
                        .filter((e) => e.userId)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name} · {cash(e.monthlySalary)} / month
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Salary month">
                    <input name="period" type="month" required />
                  </Field>
                  <Field label="Amount paid (LKR)">
                    <input
                      name="amount"
                      value={salaryAmount}
                      onChange={(e) => {
                        setSalaryAmount(e.target.value);
                        setSalaryOverride(true);
                      }}
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                    />
                  </Field>
                  <PaymentFields />
                  <button
                    className="button primary"
                    disabled={busy || !finance.employees.length}
                  >
                    Record salary payment
                  </button>
                </form>
                <h3>Employees</h3>
                {finance.employees
                  .filter((e) => e.userId)
                  .map((e) => (
                    <p key={e.id}>
                      {e.name} · {cash(e.monthlySalary)} / month
                    </p>
                  ))}
                <form
                  className="staff-editor compact"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    void act(async () => {
                      await staffApi("employees", "POST", {
                        shopId,
                        userId: f.get("userId"),
                        ...(f.get("legacyEmployeeId")
                          ? { legacyEmployeeId: f.get("legacyEmployeeId") }
                          : {}),
                        monthlySalary: asMinor(f.get("salary")),
                      });
                      form.reset();
                    }, "Employee salary saved");
                  }}
                >
                  <Field label="Employee account">
                    <select name="userId" required>
                      <option value="">Choose employee</option>
                      {team
                        .filter(
                          (p) => p.role === "worker" && p.shopId === shopId,
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  {finance.employees.some((e) => !e.userId) && (
                    <Field label="Link an earlier salary record (optional)">
                      <select name="legacyEmployeeId">
                        <option value="">
                          Use this account's salary record
                        </option>
                        {finance.employees
                          .filter((e) => !e.userId)
                          .map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                  )}
                  <Field label="Monthly salary (LKR)">
                    <input
                      name="salary"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                    />
                  </Field>
                  <button className="button secondary" disabled={busy}>
                    Save employee salary
                  </button>
                </form>
              </section>
              <section>
                <h2>Shop expenses</h2>
                <form
                  className="staff-editor compact"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    void act(async () => {
                      await staffApi(
                        "expenses",
                        "POST",
                        idempotent(financeOperation, {
                          shopId,
                          title: f.get("title"),
                          description: f.get("description"),
                          amount: asMinor(f.get("amount")),
                          method: f.get("method"),
                          reference: f.get("reference"),
                        }),
                      );
                      financeOperation.current = { signature: "", id: "" };
                      form.reset();
                    }, "Expense recorded");
                  }}
                >
                  <Field label="Expense title">
                    <input name="title" required maxLength={200} />
                  </Field>
                  <Field label="Description">
                    <textarea name="description" maxLength={2000} />
                  </Field>
                  <Field label="Amount (LKR)">
                    <input
                      name="amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                    />
                  </Field>
                  <PaymentFields />
                  <button className="button primary" disabled={busy}>
                    Record expense
                  </button>
                </form>
                <h3>Recent expenses</h3>
                {finance.expenses.slice(0, 20).map((row) => (
                  <div key={row.id}>
                    <div className="staff-ledger-row">
                      <span>
                        {row.title}
                        {row.description && <small>{row.description}</small>}
                      </span>
                      <strong>{cash(row.amount)}</strong>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() =>
                          setEditingFinance(
                            editingFinance === row.id ? null : row.id,
                          )
                        }
                      >
                        Edit expense
                      </button>
                    </div>
                    {editingFinance === row.id && (
                      <FinanceCorrectionForm
                        kind="expenses"
                        record={row}
                        employees={finance.employees}
                        onCancel={() => setEditingFinance(null)}
                        onSaved={() => {
                          setEditingFinance(null);
                          setSuccess(
                            "Expense corrected. The change is recorded in System activity.",
                          );
                          setRevision((n) => n + 1);
                        }}
                      />
                    )}
                  </div>
                ))}
                <h3>Salary history</h3>
                {finance.payments.slice(0, 20).map((row) => (
                  <div key={row.id}>
                    <div className="staff-ledger-row">
                      <span>
                        {row.employee.name} · {row.period}
                      </span>
                      <strong>{cash(row.amount)}</strong>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() =>
                          setEditingFinance(
                            editingFinance === row.id ? null : row.id,
                          )
                        }
                      >
                        Edit payment
                      </button>
                    </div>
                    {editingFinance === row.id && (
                      <FinanceCorrectionForm
                        kind="salaries"
                        record={row}
                        employees={finance.employees}
                        onCancel={() => setEditingFinance(null)}
                        onSaved={() => {
                          setEditingFinance(null);
                          setSuccess(
                            "Salary payment corrected. The change is recorded in System activity.",
                          );
                          setRevision((n) => n + 1);
                        }}
                      />
                    )}
                  </div>
                ))}
              </section>
            </div>
          </>
        )}
        {tab === "Team" && canManage && (
          <>
            <div className="staff-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Shop</th>
                    <th>Access</th>
                    {user.role === "admin" && <th>Delete account</th>}
                  </tr>
                </thead>
                <tbody>
                  {team.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.email}</td>
                      <td>{p.role === "worker" ? "Employee" : p.role}</td>
                      <td>
                        {shops.find((s) => s.id === p.shopId)?.name ??
                          "Both shops"}
                      </td>
                      <td>
                        {p.id !== user.id &&
                        p.role !== "admin" &&
                        (user.role === "admin" || p.role === "worker") ? (
                          <button
                            disabled={busy}
                            onClick={() =>
                              void act(async () => {
                                await staffApi(`staff/${p.id}`, "PATCH", {
                                  disabled: !p.disabled,
                                });
                              }, "Account access updated")
                            }
                          >
                            {p.disabled ? "Enable" : "Disable"}
                          </button>
                        ) : (
                          "Active"
                        )}
                      </td>
                      {user.role === "admin" && (
                        <td>
                          {p.id !== user.id && (
                            <button
                              type="button"
                              className="staff-danger"
                              disabled={busy}
                              onClick={() => {
                                if (
                                  !window.confirm(
                                    `Delete ${p.name}'s account? Their login and sessions will be permanently removed. Existing bills, salary records and audit history will remain.`,
                                  )
                                )
                                  return;
                                void act(async () => {
                                  await staffApi(`staff/${p.id}`, "DELETE", {
                                    confirmation: "DELETE ACCOUNT",
                                  });
                                }, "Account deleted; business history retained");
                              }}
                            >
                              Delete account
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form
              className="staff-editor"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = new FormData(form);
                void act(async () => {
                  await staffApi("staff", "POST", {
                    name: f.get("name"),
                    email: f.get("email"),
                    password: f.get("password"),
                    role: f.get("role"),
                    shopId: f.get("shopId") || null,
                  });
                  form.reset();
                }, "Staff account created");
              }}
            >
              <h2>Add a staff account</h2>
              <div className="staff-form-grid">
                <Field label="Name">
                  <input name="name" required maxLength={150} />
                </Field>
                <Field label="Email">
                  <input
                    name="email"
                    type="email"
                    required
                    autoComplete="off"
                  />
                </Field>
                <PasswordField
                  label="Initial password (at least 12 characters)"
                  name="password"

                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
                <Field label="Role">
                  <select name="role">
                    <option value="worker">Employee</option>
                    {user.role === "admin" && (
                      <>
                        <option value="owner">Owner</option>
                        <option value="admin">Admin</option>
                      </>
                    )}
                  </select>
                </Field>
                <Field label="Assigned shop (required for employee)">
                  <select name="shopId" defaultValue={shopId}>
                    <option value="">Both shops (owner/admin)</option>
                    {shops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.id}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <button className="button primary" disabled={busy}>
                Create account
              </button>
            </form>
          </>
        )}
        {tab === "Shop settings" && canManage && shop && (
          <form
            key={shop.id + revision}
            className="staff-editor"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void act(async () => {
                await staffApi("shops", "PATCH", {
                  id: shopId,
                  name: f.get("name"),
                  address: f.get("address"),
                  phone: f.get("phone"),
                  newPhoneWarranty: f.get("newPhoneWarranty"),
                  accessoryWarranty: f.get("accessoryWarranty"),
                  billTerms: f.get("billTerms"),
                });
              }, "Shop details saved for future bills");
            }}
          >
            <h2>Bill details</h2>
            <Field label="Shop name">
              <input
                name="name"
                defaultValue={shop.name}
                required
                maxLength={150}
              />
            </Field>
            <Field label="Address">
              <textarea
                name="address"
                defaultValue={shop.address}
                required
                maxLength={500}
                rows={3}
              />
            </Field>
            <Field label="Phone number">
              <input
                name="phone"
                type="tel"
                defaultValue={shop.phone}
                maxLength={30}
              />
            </Field>
            <Field label="Standard new-phone warranty">
              <input
                name="newPhoneWarranty"
                defaultValue={shop.newPhoneWarranty ?? ""}
                maxLength={500}
                placeholder="Set the shop's actual warranty"
              />
            </Field>
            <Field label="Standard accessory warranty">
              <input
                name="accessoryWarranty"
                defaultValue={shop.accessoryWarranty ?? ""}
                maxLength={500}
                placeholder="Set the shop's actual warranty"
              />
            </Field>
            <Field label="Bill terms and conditions">
              <textarea
                name="billTerms"
                defaultValue={shop.billTerms || DEFAULT_MOBILE_TERMS}
                maxLength={3000}
                rows={7}
              />
            </Field>
            <p className="staff-hint">
              The Dences logo is included automatically. Each bill keeps a
              snapshot of the details at issue time; edits do not rewrite old
              bills.
            </p>
            {!shop.phone && (
              <p className="staff-error">
                Add the shop phone number before issuing customer bills.
              </p>
            )}
            <button className="button primary" disabled={busy}>
              Save shop details
            </button>
          </form>
        )}
        {tab === "My account" && (
          <form
            className="staff-editor"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              void act(async () => {
                if (f.get("newPassword") !== f.get("confirm"))
                  throw new Error("The new passwords do not match");
                const response = await fetch("/api/auth/change-password", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    currentPassword: f.get("currentPassword"),
                    newPassword: f.get("newPassword"),
                    revokeOtherSessions: true,
                  }),
                });
                if (!response.ok)
                  throw new Error(
                    "Password could not be changed. Check your current password and try again.",
                  );
                form.reset();
              }, "Password updated; other sessions were signed out");
            }}
          >
            <h2>Change your password</h2>
            <PasswordField
              label="Current password"
              name="currentPassword"

              autoComplete="current-password"
              required
            />
            <PasswordField
              label="New password (at least 12 characters)"
              name="newPassword"

              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
            <PasswordField
              label="Confirm new password"
              name="confirm"

              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
            <button className="button primary" disabled={busy}>
              Change password
            </button>
          </form>
        )}
        {tab === "System activity" && user.role === "admin" && (
          <>
            <div className="staff-actions">
              <p className="staff-hint">Recent system and business activity.</p>
              <button
                className="button secondary"
                disabled={busy || clearDataOpen}
                onClick={() => {
                  setClearDataOpen(true);
                  setClearDataConfirmation("");
                }}
              >
                <Trash2 size={17} /> Clear business data
              </button>
            </div>
            {clearDataOpen && (
              <form
                className="staff-editor"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (clearDataConfirmation !== "CLEAR BUSINESS DATA" || busy)
                    return;
                  void act(async () => {
                    await staffApi(
                      "maintenance/clear-business-data",
                      "POST",
                      idempotent(clearDataOperation, {
                        confirmation: clearDataConfirmation,
                      }),
                    );
                    setItems([]);
                    setDeletedItems([]);
                    setBills([]);
                    setRequests([]);
                    setFinance(null);
                    setBasket([]);
                    setLastBill(null);
                    setReceive(null);
                    setEdit(null);
                    setVariantSource(null);
                    setProductOpen(false);
                    setReceivedLot(null);
                    setEditingInventoryUnit(null);
                    setClearDataOpen(false);
                    setClearDataConfirmation("");
                    clearDataOperation.current = { signature: "", id: "" };
                  }, "Business data cleared across all shops. Accounts, shop settings and system activity were kept.");
                }}
              >
                <div className="staff-editor-heading">
                  <h2>Clear business data in all shops?</h2>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setClearDataOpen(false);
                      setClearDataConfirmation("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
                <p>
                  This permanently deletes all products and photos, stock,
                  bills, customer requests and receipt uploads, expenses, salary
                  payments and payroll profiles across every shop. This cannot
                  be undone.
                </p>
                <p>
                  Staff accounts, sign-in access, shop settings, receipt
                  numbering and system activity are kept. The reset is recorded
                  below.
                </p>
                <Field label="Type CLEAR BUSINESS DATA to confirm">
                  <input
                    value={clearDataConfirmation}
                    onChange={(e) => setClearDataConfirmation(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    required
                    disabled={busy}
                  />
                </Field>
                <button
                  className="button primary"
                  disabled={
                    busy || clearDataConfirmation !== "CLEAR BUSINESS DATA"
                  }
                >
                  {busy
                    ? "Clearing business data…"
                    : "Permanently clear business data"}
                </button>
              </form>
            )}
            <div className="staff-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Action</th>
                    <th>Actor</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((e) => (
                    <tr key={e.id}>
                      <td>
                        {new Date(e.createdAt).toLocaleString("en-LK", {
                          timeZone: "Asia/Colombo",
                        })}
                      </td>
                      <td>
                        {e.action.replaceAll("_", " ")}
                        {e.details?.before != null &&
                          e.details?.after != null && (
                            <CorrectionDetails details={e.details} />
                          )}
                      </td>
                      <td>
                        {team.find((p) => p.id === e.actorId)?.name ??
                          e.actorId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
function PaymentFields({
  requireReference = true,
  chooseMethod = false,
}: {
  requireReference?: boolean;
  chooseMethod?: boolean;
}) {
  const [method, setMethod] = useState(chooseMethod ? "" : "CASH");
  return (
    <div className="staff-form-row">
      <Field label="Payment method *">
        <select
          name="method"
          required
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        >
          {chooseMethod && (
            <option value="" disabled>
              Select payment method
            </option>
          )}
          <option value="CASH">Cash</option>
          <option value="TRANSFER">Bank transfer</option>
          <option value="CARD">Card</option>
        </select>
      </Field>
      {method === "TRANSFER" ? (
        <Field label="Bank transfer reference">
          <input name="reference" required={requireReference} maxLength={100} />
        </Field>
      ) : (
        <input name="reference" type="hidden" value="" />
      )}
    </div>
  );
}
