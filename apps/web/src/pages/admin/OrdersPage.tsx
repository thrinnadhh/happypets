import { useEffect, useState } from "react";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { formatInr } from "@/lib/commerce";
import {
  AdminOrderSummary,
  fetchAdminOrdersFromSupabase,
  updateOrderStatusInSupabase,
} from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

const ORDER_STATUSES = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export function AdminOrdersPage(): JSX.Element {
  const [orders, setOrders] = useState<AdminOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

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

  return (
    <PageTransition className="min-h-screen bg-page">
      <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6 md:px-6 md:py-8 xl:grid-cols-[260px_1fr]">
        <Sidebar title="Admin Workspace" subtitle="Admin" links={adminLinks} />

        <div className="space-y-5">
          <section className="card p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Orders</p>
            <h1 className="mt-2 text-3xl font-extrabold text-ink">Customer Orders 📦</h1>
            <p className="mt-1 text-sm text-muted">
              Track customer orders and update fulfillment status. Changes reflect immediately in customer order history.
            </p>
          </section>

          {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-600">{error}</p> : null}

          {loading ? (
            <Loader label="Loading orders…" />
          ) : orders.length ? (
            <div className="space-y-3">
              {orders.map((order) => (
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

                  <label className="flex items-center gap-2 text-xs font-semibold text-muted">
                    Status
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
                  </label>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="📦"
              title="No customer orders yet"
              description="New orders placed by customers will appear here for fulfillment."
            />
          )}
        </div>
      </main>
    </PageTransition>
  );
}
