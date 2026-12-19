import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AdminFilterBar } from "@/components/admin/AdminFilterBar";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { formatInr } from "@/lib/commerce";
import {
  AdminOrderSummary,
  fetchAdminOrdersFromSupabase,
  updateOrderDetailsInSupabase,
  updateOrderStatusInSupabase,
} from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

const ORDER_STATUSES = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export function AdminOrdersPage(): JSX.Element {
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState<AdminOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<string>("newest");
  const [editingOrder, setEditingOrder] = useState<AdminOrderSummary | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setOrders(await fetchAdminOrdersFromSupabase());
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Unable to load orders.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const paymentOptions = useMemo(() => {
    const unique = Array.from(
      new Set(orders.map((o) => (o.paymentStatus || "").trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));
    return [
      { value: "ALL", label: "All Payments" },
      ...unique.map((p) => ({ value: p, label: p })),
    ];
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return orders
      .filter((o) => {
        if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
        if (paymentFilter !== "ALL" && (o.paymentStatus || "").trim() !== paymentFilter) return false;
        if (dateFilter !== "ALL") {
          const ts = new Date(o.createdAt).getTime();
          if (dateFilter === "TODAY" && ts < startOfToday.getTime()) return false;
          if (dateFilter === "7D" && now - ts > 7 * 24 * 60 * 60 * 1000) return false;
          if (dateFilter === "30D" && now - ts > 30 * 24 * 60 * 60 * 1000) return false;
        }
        if (!q) return true;
        return [o.orderNumber, o.status, o.paymentStatus, o.deliveryAddress, o.mobileNumber]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "oldest":
            return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          case "total_desc":
            return b.totalInr - a.totalInr;
          case "total_asc":
            return a.totalInr - b.totalInr;
          default:
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
      });
  }, [dateFilter, orders, paymentFilter, searchQuery, sortBy, statusFilter]);

  const hasOrderFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== "ALL" ||
    paymentFilter !== "ALL" ||
    dateFilter !== "ALL" ||
    sortBy !== "newest";

  const handleStatusChange = async (orderId: string, nextStatus: string): Promise<void> => {
    setError("");
    setBusyId(orderId);
    try {
      await updateOrderStatusInSupabase(orderId, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o)));
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to update order status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!editingOrder) return;
    setError("");
    setBusyId(editingOrder.id);
    try {
      await updateOrderDetailsInSupabase(editingOrder.id, {
        status: editingOrder.status,
        deliveryAddress: editingOrder.deliveryAddress,
        mobileNumber: editingOrder.mobileNumber,
        deliveryTime: editingOrder.deliveryTime,
      });
      setOrders((prev) => prev.map((o) => (o.id === editingOrder.id ? editingOrder : o)));
      setEditingOrder(null);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to save order edits.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageTransition className="min-h-screen bg-page">
      <main className="grid w-full gap-5 px-4 py-6 md:px-8 md:py-8 xl:grid-cols-[260px_1fr]">
        <Sidebar title="Admin Workspace" subtitle="Admin" links={adminLinks} />

        <div className="space-y-5">
          <section className="card p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Orders</p>
            <h1 className="mt-2 text-3xl font-extrabold text-ink">Customer Orders 📦</h1>
            <p className="mt-1 text-sm text-muted">
              Search, edit delivery details, and update fulfillment status.
            </p>
            <div className="mt-4">
              <AdminFilterBar
                searchValue={searchQuery}
                searchPlaceholder="Search by order number, address, mobile…"
                onSearchChange={setSearchQuery}
                filters={[
                  {
                    id: "status",
                    label: "Status",
                    value: statusFilter,
                    onChange: setStatusFilter,
                    options: [
                      { value: "ALL", label: "All Statuses" },
                      ...ORDER_STATUSES.map((s) => ({
                        value: s,
                        label: s.charAt(0).toUpperCase() + s.slice(1),
                      })),
                    ],
                  },
                  {
                    id: "payment",
                    label: "Payment",
                    value: paymentFilter,
                    onChange: setPaymentFilter,
                    options: paymentOptions,
                  },
                  {
                    id: "date",
                    label: "Date Range",
                    value: dateFilter,
                    onChange: setDateFilter,
                    options: [
                      { value: "ALL", label: "All Time" },
                      { value: "TODAY", label: "Today" },
                      { value: "7D", label: "Last 7 Days" },
                      { value: "30D", label: "Last 30 Days" },
                    ],
                  },
                ]}
                sortValue={sortBy}
                onSortChange={setSortBy}
                sortOptions={[
                  { value: "newest", label: "Newest First" },
                  { value: "oldest", label: "Oldest First" },
                  { value: "total_desc", label: "Total: High → Low" },
                  { value: "total_asc", label: "Total: Low → High" },
                ]}
                shownCount={filteredOrders.length}
                totalCount={orders.length}
                hasActiveFilters={hasOrderFilters}
                onClear={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                  setPaymentFilter("ALL");
                  setDateFilter("ALL");
                  setSortBy("newest");
                }}
              />
            </div>
          </section>

          {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-600">{error}</p> : null}

          {loading ? (
            <Loader label="Loading orders…" />
          ) : filteredOrders.length ? (
            <div className="space-y-3">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className="card flex flex-wrap items-center justify-between gap-4 p-5"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-ink">
                      Order #{order.orderNumber} · {formatInr(order.totalInr)}
                    </p>
                    <p className="text-xs text-muted">
                      {order.itemCount} item{order.itemCount === 1 ? "" : "s"} · Payment:{" "}
                      <span className="font-semibold">{order.paymentStatus}</span> ·{" "}
                      {new Date(order.createdAt).toLocaleString()}
                    </p>
                    {order.deliveryAddress ? (
                      <p className="text-xs text-muted">
                        📍 {order.deliveryAddress}
                        {order.mobileNumber ? ` · 📱 ${order.mobileNumber}` : ""}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingOrder(order)}
                      className="rounded-full bg-brand-100 px-3 py-1.5 text-xs font-semibold text-brand-700"
                    >
                      Edit
                    </button>
                    <select
                      value={order.status}
                      disabled={busyId === order.id}
                      onChange={(e) => void handleStatusChange(order.id, e.target.value)}
                      className="input py-1.5 text-xs font-bold"
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="📦"
              title="No matching orders"
              description="Orders placed by customers will appear here for fulfillment."
            />
          )}
        </div>
      </main>

      {editingOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveEdit} className="card w-full max-w-lg space-y-4 p-6">
            <h2 className="text-xl font-extrabold text-ink">Edit Order #{editingOrder.orderNumber}</h2>
            <label className="field">
              <span>Status</span>
              <select
                value={editingOrder.status}
                onChange={(e) => setEditingOrder({ ...editingOrder, status: e.target.value })}
                className="input"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Delivery Address</span>
              <input
                value={editingOrder.deliveryAddress}
                onChange={(e) => setEditingOrder({ ...editingOrder, deliveryAddress: e.target.value })}
                className="input"
              />
            </label>
            <label className="field">
              <span>Mobile / WhatsApp Number</span>
              <input
                value={editingOrder.mobileNumber}
                onChange={(e) => setEditingOrder({ ...editingOrder, mobileNumber: e.target.value })}
                className="input"
              />
            </label>
            <label className="field">
              <span>Delivery Time</span>
              <input
                value={editingOrder.deliveryTime}
                onChange={(e) => setEditingOrder({ ...editingOrder, deliveryTime: e.target.value })}
                className="input"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingOrder(null)} className="btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busyId === editingOrder.id} className="btn-primary px-4 py-2 text-xs">
                {busyId === editingOrder.id ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </PageTransition>
  );
}
