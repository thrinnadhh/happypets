import { useEffect, useMemo, useState } from "react";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalog } from "@/contexts/CatalogContext";
import { getCategoryLabel, productCategories } from "@/data/catalog";
import { calculateDiscountedPrice, formatInr } from "@/lib/commerce";
import {
  createPosBillInSupabase,
  fetchRecentPosBills,
  PosBillRecord,
  PosPaymentMethod,
  syncProductStockInSupabase,
} from "@/lib/posBilling";
import { adminLinks } from "@/pages/admin/navigation";
import { Product } from "@/types";

interface BillLine {
  product: Product;
  quantity: number;
}

export function AdminBillingCounterPage(): JSX.Element {
  const { user } = useAuth();
  const { products, loading, refreshProducts } = useCatalog();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"name_asc" | "price_asc" | "stock_asc">("name_asc");
  const [billLines, setBillLines] = useState<BillLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>("cash");
  const [discountInr, setDiscountInr] = useState<string>("0");
  const [notes, setNotes] = useState("");

  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [syncingProductId, setSyncingProductId] = useState<string | null>(null);
  const [submittingBill, setSubmittingBill] = useState(false);

  const [recentBills, setRecentBills] = useState<PosBillRecord[]>([]);
  const [loadingBills, setLoadingBills] = useState(true);
  const [activeReceipt, setActiveReceipt] = useState<PosBillRecord | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadBills = async (): Promise<void> => {
    try {
      setRecentBills(await fetchRecentPosBills(25));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load counter bills.");
    } finally {
      setLoadingBills(false);
    }
  };

  useEffect(() => {
    void loadBills();
  }, []);

  useEffect(() => {
    const next: Record<string, number> = {};
    products.forEach((p) => {
      next[p.id] = p.quantity;
    });
    setStockDrafts(next);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (selectedCategory !== "All" && p.category !== selectedCategory) {
          return false;
        }
        if (inStockOnly && p.quantity <= 0) {
          return false;
        }
        if (!q) return true;
        return `${p.name} ${p.brand} ${p.category} ${p.weight} ${p.id}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "price_asc") return a.price - b.price;
        if (sortBy === "stock_asc") return a.quantity - b.quantity;
        return a.name.localeCompare(b.name);
      });
  }, [inStockOnly, products, search, selectedCategory, sortBy]);

  const billQtyById = useMemo(() => {
    const map = new Map<string, number>();
    billLines.forEach((line) => map.set(line.product.id, line.quantity));
    return map;
  }, [billLines]);

  const addToBill = (product: Product): void => {
    setError("");
    if (product.quantity <= 0) {
      setError(`"${product.name}" is out of stock online. Sync stock first to bill it.`);
      return;
    }
    setBillLines((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) {
          setError(`Only ${product.quantity} unit(s) of "${product.name}" available in stock.`);
          return prev;
        }
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateBillLineQty = (productId: string, nextQty: number): void => {
    setError("");
    if (nextQty <= 0) {
      setBillLines((prev) => prev.filter((l) => l.product.id !== productId));
      return;
    }
    setBillLines((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const clamped = Math.min(nextQty, l.product.quantity);
        if (nextQty > l.product.quantity) {
          setError(`Only ${l.product.quantity} unit(s) of "${l.product.name}" available.`);
        }
        return { ...l, quantity: clamped };
      }),
    );
  };

  const subtotalInr = useMemo(
    () =>
      billLines.reduce(
        (sum, line) =>
          sum + calculateDiscountedPrice(line.product.price, line.product.discount) * line.quantity,
        0,
      ),
    [billLines],
  );

  const numericDiscount = Math.min(Math.max(Number(discountInr) || 0, 0), subtotalInr);
  const grandTotalInr = Math.max(subtotalInr - numericDiscount, 0);

  const handleSyncStock = async (product: Product, targetQty: number): Promise<void> => {
    setSyncingProductId(product.id);
    setError("");
    setMessage("");
    try {
      const updatedQty = await syncProductStockInSupabase(product.id, targetQty);
      await refreshProducts();
      setBillLines((prev) =>
        prev
          .map((l) =>
            l.product.id === product.id
              ? {
                  ...l,
                  product: { ...l.product, quantity: updatedQty },
                  quantity: Math.min(l.quantity, updatedQty),
                }
              : l,
          )
          .filter((l) => l.quantity > 0),
      );
      setMessage(`Synced "${product.name}" stock to ${updatedQty} across counter & online store.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sync product stock.");
    } finally {
      setSyncingProductId(null);
    }
  };

  const handleCompleteBill = async (): Promise<void> => {
    if (!billLines.length) {
      setError("Add at least one item to generate a counter bill.");
      return;
    }
    setSubmittingBill(true);
    setError("");
    setMessage("");
    try {
      const created = await createPosBillInSupabase({
        customerName: customerName.trim() || "Walk-in Customer",
        customerPhone: customerPhone.trim() || undefined,
        paymentMethod,
        discountInr: numericDiscount,
        notes: notes.trim() || undefined,
        items: billLines.map((l) => ({
          productId: l.product.id,
          quantity: l.quantity,
        })),
      });

      const receipt: PosBillRecord = {
        id: created.id,
        billNumber: created.billNumber,
        customerName: customerName.trim() || "Walk-in Customer",
        customerPhone: customerPhone.trim() || null,
        paymentMethod,
        subtotalInr: created.subtotalInr,
        discountInr: created.discountInr,
        totalInr: created.totalInr,
        notes: notes.trim() || null,
        createdAt: created.createdAt,
        items: billLines.map((l) => {
          const unit = calculateDiscountedPrice(l.product.price, l.product.discount);
          return {
            id: l.product.id,
            productId: l.product.id,
            productName: l.product.name,
            quantity: l.quantity,
            unitPriceInr: unit,
            totalInr: unit * l.quantity,
          };
        }),
      };

      setActiveReceipt(receipt);
      setBillLines([]);
      setCustomerName("");
      setCustomerPhone("");
      setDiscountInr("0");
      setNotes("");
      setMessage(`Bill ${created.billNumber} completed & online stock updated!`);

      await Promise.all([refreshProducts(), loadBills()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete counter bill.");
    } finally {
      setSubmittingBill(false);
    }
  };

  return (
    <PageTransition className="min-h-screen bg-page">
      <div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-6 lg:grid-cols-[260px_1fr] md:px-6">
        <div className="print:hidden">
          <Sidebar
            title={user?.shopName || "HappyPets Admin"}
            subtitle="Admin Panel"
            links={adminLinks}
          />
        </div>

        <main className="space-y-6">
          {/* Header */}
          <div className="card p-5 md:p-6 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-ink">🧾 Shop Billing Counter (POS)</h1>
                <p className="mt-1 text-sm text-muted">
                  Bill walk-in customers and sync shelf quantities directly with the online store in real time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshProducts()}
                className="btn-secondary px-4 py-2 text-xs"
              >
                ↻ Refresh Online Stock
              </button>
            </div>

            {error ? (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                {error}
              </div>
            ) : null}
            {message ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                {message}
              </div>
            ) : null}
          </div>

          {/* Printable Receipt Modal / Panel */}
          {activeReceipt ? (
            <section className="card border-2 border-brand-300 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-gray-300 pb-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-brand-700">
                    The Happy Pets · Counter Receipt
                  </p>
                  <h2 className="mt-1 text-xl font-extrabold text-ink">{activeReceipt.billNumber}</h2>
                  <p className="text-xs text-muted">
                    {new Date(activeReceipt.createdAt).toLocaleString()} · Customer:{" "}
                    <span className="font-semibold text-ink">{activeReceipt.customerName}</span>
                    {activeReceipt.customerPhone ? ` (${activeReceipt.customerPhone})` : ""}
                  </p>
                </div>
                <div className="flex gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn-primary px-4 py-2 text-xs"
                  >
                    🖨️ Print Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveReceipt(null)}
                    className="btn-secondary px-3 py-2 text-xs"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-xs uppercase text-muted">
                      <th className="py-2">Item</th>
                      <th className="py-2 text-right">Qty</th>
                      <th className="py-2 text-right">Rate</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {activeReceipt.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 font-semibold text-ink">{item.productName}</td>
                        <td className="py-2 text-right">{item.quantity}</td>
                        <td className="py-2 text-right">{formatInr(item.unitPriceInr)}</td>
                        <td className="py-2 text-right font-bold">{formatInr(item.totalInr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-col items-end gap-1 border-t border-dashed border-gray-300 pt-3 text-sm">
                <p className="text-muted">Subtotal: {formatInr(activeReceipt.subtotalInr)}</p>
                {activeReceipt.discountInr > 0 ? (
                  <p className="text-emerald-700">Discount: -{formatInr(activeReceipt.discountInr)}</p>
                ) : null}
                <p className="text-lg font-extrabold text-ink">
                  Total Paid ({activeReceipt.paymentMethod.toUpperCase()}):{" "}
                  {formatInr(activeReceipt.totalInr)}
                </p>
              </div>
            </section>
          ) : null}

          {/* Main POS Split: Left Product Picker & Stock Sync | Right Current Bill */}
          <div className="grid gap-6 xl:grid-cols-[1fr_400px] print:hidden">
            {/* Left: Catalog + Quick Online Stock Sync */}
            <section className="card space-y-4 p-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product by name, brand, weight, or ID…"
                  className="input min-w-[200px] flex-1 py-2 text-sm"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-ink">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-brand-500"
                  />
                  In Stock Only
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "name_asc" | "price_asc" | "stock_asc")}
                  className="input py-2 text-xs font-semibold"
                >
                  <option value="name_asc">Sort: Name (A → Z)</option>
                  <option value="price_asc">Sort: Price (Low → High)</option>
                  <option value="stock_asc">Sort: Stock (Low → High)</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                {["All", ...productCategories].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      selectedCategory === cat
                        ? "border-brand-400 bg-brand-50 text-brand-800"
                        : "border-gray-200 bg-white text-muted hover:text-ink"
                    }`}
                  >
                    {cat === "All" ? "All" : getCategoryLabel(cat as Product["category"])}
                  </button>
                ))}
              </div>

              {loading ? (
                <Loader label="Loading catalog & live stock…" />
              ) : (
                <div className="max-h-[620px] space-y-2.5 overflow-y-auto pr-1">
                  {filteredProducts.map((product) => {
                    const unitPrice = calculateDiscountedPrice(product.price, product.discount);
                    const inBillQty = billQtyById.get(product.id) ?? 0;
                    const draftQty = stockDrafts[product.id] ?? product.quantity;
                    const stockChanged = draftQty !== product.quantity;

                    return (
                      <div
                        key={product.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-gray-50/50 p-3 transition hover:border-brand-200 hover:bg-white"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <img
                            src={product.image}
                            alt={product.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-gray-200 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-extrabold text-ink">{product.name}</p>
                            <p className="text-xs text-muted">
                              {product.brand || product.category}
                              {product.weight ? ` · ${product.weight}` : ""} ·{" "}
                              <span className="font-bold text-brand-700">{formatInr(unitPrice)}</span>
                            </p>
                          </div>
                        </div>

                        {/* Online/Offline Stock Sync Controls */}
                        <div className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2 py-1">
                          <span className="text-[10px] font-bold uppercase text-muted">Stock:</span>
                          <button
                            type="button"
                            onClick={() =>
                              setStockDrafts((prev) => ({
                                ...prev,
                                [product.id]: Math.max(0, (prev[product.id] ?? product.quantity) - 1),
                              }))
                            }
                            className="h-6 w-6 rounded-md bg-gray-100 text-xs font-bold text-ink hover:bg-gray-200"
                            aria-label="Decrease stock"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={draftQty}
                            onChange={(e) =>
                              setStockDrafts((prev) => ({
                                ...prev,
                                [product.id]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-12 rounded border border-gray-200 py-0.5 text-center text-xs font-bold text-ink"
                            aria-label={`Stock for ${product.name}`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setStockDrafts((prev) => ({
                                ...prev,
                                [product.id]: (prev[product.id] ?? product.quantity) + 1,
                              }))
                            }
                            className="h-6 w-6 rounded-md bg-gray-100 text-xs font-bold text-ink hover:bg-gray-200"
                            aria-label="Increase stock"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            disabled={!stockChanged || syncingProductId === product.id}
                            onClick={() => void handleSyncStock(product, draftQty)}
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                              stockChanged
                                ? "bg-brand-500 text-white hover:bg-brand-600"
                                : "bg-gray-100 text-gray-400 cursor-not-allowed"
                            }`}
                          >
                            {syncingProductId === product.id ? "…" : "Sync"}
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={product.quantity <= 0}
                          onClick={() => addToBill(product)}
                          className="btn-primary shrink-0 px-3.5 py-2 text-xs disabled:opacity-45"
                        >
                          {inBillQty > 0 ? `+ Add (${inBillQty})` : "+ Bill"}
                        </button>
                      </div>
                    );
                  })}

                  {!filteredProducts.length ? (
                    <p className="py-8 text-center text-sm text-muted">No matching products found.</p>
                  ) : null}
                </div>
              )}
            </section>

            {/* Right: Current Counter Bill */}
            <aside className="card flex flex-col gap-4 p-5 h-fit sticky top-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h2 className="text-lg font-extrabold text-ink">Current Bill</h2>
                {billLines.length ? (
                  <button
                    type="button"
                    onClick={() => setBillLines([])}
                    className="text-xs font-bold text-rose-600 hover:underline"
                  >
                    Clear
                  </button>
                ) : null}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer Name (default: Walk-in)"
                  className="input py-2 text-xs"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="WhatsApp / Mobile (optional)"
                  className="input py-2 text-xs"
                />
              </div>

              {billLines.length ? (
                <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                  {billLines.map((line) => {
                    const unit = calculateDiscountedPrice(line.product.price, line.product.discount);
                    return (
                      <div
                        key={line.product.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50 p-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-ink">{line.product.name}</p>
                          <p className="text-[11px] text-muted">
                            {formatInr(unit)} × {line.quantity} ={" "}
                            <span className="font-bold text-ink">{formatInr(unit * line.quantity)}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateBillLineQty(line.product.id, line.quantity - 1)}
                            className="h-6 w-6 rounded bg-white border border-gray-200 text-xs font-bold"
                          >
                            −
                          </button>
                          <span className="w-6 text-center text-xs font-bold">{line.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateBillLineQty(line.product.id, line.quantity + 1)}
                            className="h-6 w-6 rounded bg-white border border-gray-200 text-xs font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/50 py-8 text-center text-xs text-muted">
                  Click <strong>+ Bill</strong> on products to start a counter bill.
                </div>
              )}

              <div className="space-y-3 border-t border-gray-100 pt-3">
                <div>
                  <label className="block text-[11px] font-bold text-muted">Payment Method</label>
                  <div className="mt-1 grid grid-cols-3 gap-1.5">
                    {(["cash", "upi", "card"] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`rounded-xl border py-2 text-xs font-bold uppercase transition ${
                          paymentMethod === method
                            ? "border-brand-400 bg-brand-50 text-brand-800"
                            : "border-gray-200 bg-white text-muted"
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-bold text-muted">
                    Discount (₹)
                    <input
                      type="number"
                      min={0}
                      value={discountInr}
                      onChange={(e) => setDiscountInr(e.target.value)}
                      className="input mt-1 w-full py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-[11px] font-bold text-muted">
                    Notes
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional"
                      className="input mt-1 w-full py-1.5 text-xs"
                    />
                  </label>
                </div>

                <div className="space-y-1 rounded-xl bg-brand-50/60 p-3 text-sm">
                  <div className="flex justify-between text-xs text-muted">
                    <span>Subtotal</span>
                    <span>{formatInr(subtotalInr)}</span>
                  </div>
                  {numericDiscount > 0 ? (
                    <div className="flex justify-between text-xs text-emerald-700">
                      <span>Counter Discount</span>
                      <span>−{formatInr(numericDiscount)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-brand-200/60 pt-1.5 text-base font-extrabold text-ink">
                    <span>Grand Total</span>
                    <span>{formatInr(grandTotalInr)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!billLines.length || submittingBill}
                  onClick={() => void handleCompleteBill()}
                  className="btn-primary w-full justify-center py-3 text-sm disabled:opacity-50"
                >
                  {submittingBill ? "Generating Bill & Syncing…" : "Complete Bill & Sync Online Stock"}
                </button>
              </div>
            </aside>
          </div>

          {/* Recent Counter Bills */}
          <section className="card p-5 print:hidden">
            <h2 className="text-lg font-extrabold text-ink">Recent Counter Bills</h2>
            {loadingBills ? (
              <Loader label="Loading recent bills…" />
            ) : recentBills.length ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-muted uppercase">
                      <th className="py-2 pr-3">Bill #</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Items</th>
                      <th className="py-2 pr-3">Method</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {recentBills.map((bill) => (
                      <tr key={bill.id} className="hover:bg-gray-50/70">
                        <td className="py-2.5 pr-3 font-bold text-ink">{bill.billNumber}</td>
                        <td className="py-2.5 pr-3">
                          {bill.customerName}
                          {bill.customerPhone ? (
                            <span className="block text-[10px] text-muted">{bill.customerPhone}</span>
                          ) : null}
                        </td>
                        <td className="py-2.5 pr-3 text-muted">
                          {bill.items.map((it) => `${it.productName} ×${it.quantity}`).join(", ")}
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-semibold text-brand-700">
                          {bill.paymentMethod}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-extrabold text-ink">
                          {formatInr(bill.totalInr)}
                        </td>
                        <td className="py-2.5 pr-3 text-muted">
                          {new Date(bill.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(bill)}
                            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 font-bold text-ink hover:bg-gray-50"
                          >
                            View / Print
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">No counter bills recorded yet.</p>
            )}
          </section>
        </main>
      </div>
    </PageTransition>
  );
}
