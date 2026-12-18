import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Navbar } from "@/components/layout/Navbar";
import { ProductCard } from "@/components/products/ProductCard";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useCatalog } from "@/contexts/CatalogContext";
import { formatInr, isProductExpired } from "@/lib/commerce";
import { fetchGroomingBookingsFromSupabase, GroomingBooking } from "@/lib/supabase";

export function HistoryPage(): JSX.Element {
  const { user } = useAuth();
  const { orders, ordersLoading } = useCart();
  const { products } = useCatalog();
  const [groomingBookings, setGroomingBookings] = useState<GroomingBooking[]>([]);
  const [groomingLoading, setGroomingLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setGroomingBookings([]);
      setGroomingLoading(false);
      return;
    }

    setGroomingLoading(true);
    void fetchGroomingBookingsFromSupabase()
      .then(setGroomingBookings)
      .catch(() => setGroomingBookings([]))
      .finally(() => setGroomingLoading(false));
  }, [user?.id]);

  const previouslyOrderedAvailable = useMemo(() => {
    if (!orders.length || !products.length) return [];
    const seen = new Set<string>();
    const available = [];
    for (const order of orders) {
      for (const item of order.items ?? []) {
        if (!item.productId || seen.has(item.productId)) continue;
        const match = products.find(
          (p) => p.id === item.productId && p.quantity > 0 && !isProductExpired(p.expiryDate),
        );
        if (match) {
          seen.add(match.id);
          available.push(match);
        }
      }
    }
    return available;
  }, [orders, products]);

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-5 px-3 pt-4 pb-24 md:space-y-6 md:px-6 md:py-8 md:pb-8">
        <section className="card p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
            Customer Activity
          </p>
          <h1 className="mt-2 text-2xl font-extrabold text-ink md:text-3xl">
            Purchase &amp; Grooming History 🕒
          </h1>
          <p className="mt-2 text-sm text-muted">
            Quickly reorder products you&apos;ve purchased before (available in shop) and review your grooming bookings.
          </p>
        </section>

        {!user ? (
          <section className="card p-6 text-center">
            <p className="text-3xl">💬</p>
            <h2 className="mt-2 text-lg font-extrabold text-ink">
              Sign in with your WhatsApp number to view your history
            </h2>
            <p className="mt-1 text-sm text-muted">
              Once signed in, your past orders and grooming bookings will appear here.
            </p>
            <Link to="/login" className="btn-primary mt-4 inline-flex px-5 py-2.5 text-sm">
              Sign In with WhatsApp
            </Link>
          </section>
        ) : (
          <>
            {/* Buy Again (In Stock) */}
            <section className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-ink">
                    Previously Ordered (Available in Shop)
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Items from your past orders that are currently in stock
                  </p>
                </div>
                <Link to="/orders" className="btn-secondary px-3 py-1.5 text-xs">
                  View All Orders
                </Link>
              </div>

              {ordersLoading ? (
                <div className="mt-4">
                  <Loader label="Loading your order history…" />
                </div>
              ) : previouslyOrderedAvailable.length ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {previouslyOrderedAvailable.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    icon="🛍️"
                    title="No past purchases in stock yet"
                    description="Products you order will appear here so you can easily reorder them."
                  />
                </div>
              )}
            </section>

            {/* Past Orders Summary */}
            {orders.length ? (
              <section className="card p-6">
                <h2 className="text-lg font-extrabold text-ink">Recent Orders ({orders.length})</h2>
                <div className="mt-4 space-y-3">
                  {orders.slice(0, 10).map((order) => (
                    <div
                      key={order.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-soft"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-ink">
                          Order #{order.id.slice(0, 8)}
                        </p>
                        <p className="text-xs text-muted">
                          {order.items?.length ?? 0} item{(order.items?.length ?? 0) === 1 ? "" : "s"} ·{" "}
                          {new Date(order.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-brand-700">
                          {order.status}
                        </span>
                        <span className="text-sm font-extrabold text-ink">
                          {formatInr(order.total)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Grooming Booking History */}
            <section className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-ink">Grooming History</h2>
                  <p className="mt-0.5 text-xs text-muted">Your past and upcoming pet grooming sessions</p>
                </div>
                <Link to="/grooming" className="btn-primary px-3 py-1.5 text-xs">
                  + Book Grooming
                </Link>
              </div>

              {groomingLoading ? (
                <div className="mt-4">
                  <Loader label="Loading grooming bookings…" />
                </div>
              ) : groomingBookings.length ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {groomingBookings.map((booking) => (
                    <div
                      key={booking.id}
                      className="rounded-xl border border-gray-100 bg-white p-4 shadow-soft"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-extrabold text-ink">{booking.serviceName}</p>
                        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-brand-700">
                          {booking.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {booking.petName} ({booking.petType}) · {booking.preferredDate} · {booking.preferredSlot}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    icon="✂️"
                    title="No grooming bookings yet"
                    description="Book a pet grooming session and your booking history will show up here."
                  />
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </PageTransition>
  );
}
