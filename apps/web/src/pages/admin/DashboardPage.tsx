import { FormEvent, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { FunnelAnalyticsCard } from "@/components/admin/FunnelAnalyticsCard";
import { EmptyState } from "@/components/common/EmptyState";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import {
  AdminDashboardMetrics,
  fetchAdminDashboardMetricsFromSupabase,
  supabase,
} from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

interface StorageStatsResponse {
  r2: {
    configured: boolean;
    usedBytes: number;
    fileCount: number;
    limitBytes: number;
    availableBytes: number;
    usagePercent: number;
  };
  supabase?: {
    configured: boolean;
    storageUsedBytes: number;
    storageFileCount: number;
    storageLimitBytes: number;
    storageAvailableBytes: number;
    dbLimitBytes: number;
    totalRows: number;
  };
  tables: Record<string, number | null>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function AdminDashboardPage(): JSX.Element {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [storageStats, setStorageStats] = useState<StorageStatsResponse | null>(null);
  const [loadingStorage, setLoadingStorage] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchTarget, setSearchTarget] = useState<"/admin/products" | "/admin/orders" | "/admin/requests" | "/admin/grooming">("/admin/products");

  const loadStorageStats = async (): Promise<void> => {
    setLoadingStorage(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/admin/storage-stats", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        setStorageStats((await res.json()) as StorageStatsResponse);
      }
    } catch {
      // Ignore when running without Worker API
    } finally {
      setLoadingStorage(false);
    }
  };

  useEffect(() => {
    void fetchAdminDashboardMetricsFromSupabase()
      .then(setMetrics)
      .catch(() => setMetrics(null));
    void loadStorageStats();
  }, []);

  const handleDashboardSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    navigate(trimmed ? `${searchTarget}?q=${encodeURIComponent(trimmed)}` : searchTarget);
  };

  const cards = [
    {
      label: "Active Products",
      value: metrics ? String(metrics.totalProducts) : "—",
      detail: metrics ? `${metrics.lowStockProducts} low-stock items (≤ 5)` : "Loading live catalog…",
      to: "/admin/products",
    },
    {
      label: "Customer Orders",
      value: metrics ? String(metrics.totalOrders) : "—",
      detail: metrics ? `${metrics.pendingOrders} awaiting fulfillment` : "Loading orders…",
      to: "/admin/orders",
    },
    {
      label: "Product Requests",
      value: metrics ? String(metrics.pendingProductRequests) : "—",
      detail: "Pending shopper requests",
      to: "/admin/requests",
    },
    {
      label: "Grooming Bookings",
      value: metrics ? String(metrics.pendingGroomingBookings) : "—",
      detail: "Pending slot confirmations",
      to: "/admin/grooming",
    },
  ];

  return (
    <PageTransition className="min-h-screen bg-page">
      <main className="grid w-full gap-5 px-4 py-6 md:px-8 md:py-8 xl:grid-cols-[260px_1fr]">
        <Sidebar title="Admin Workspace" subtitle="Admin" links={adminLinks} />

        <div className="space-y-5">
          {!user?.approved ? (
            <EmptyState
              icon="⏳"
              title="Pending Approval"
              description="Your admin account is waiting for super admin approval. Product management stays locked until approved."
            />
          ) : null}

          <section className="card p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Dashboard</p>
            <h1 className="mt-2 text-3xl font-extrabold text-ink">Store Operations 🏪</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Live overview of your catalog, orders, product requests, and grooming bookings.
            </p>
            <form onSubmit={handleDashboardSearch} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products, orders, requests, or grooming bookings…"
                className="input flex-1 bg-white"
              />
              <select
                value={searchTarget}
                onChange={(e) =>
                  setSearchTarget(
                    e.target.value as "/admin/products" | "/admin/orders" | "/admin/requests" | "/admin/grooming",
                  )
                }
                className="input sm:w-44 bg-white"
              >
                <option value="/admin/products">Products</option>
                <option value="/admin/orders">Orders</option>
                <option value="/admin/requests">Product Requests</option>
                <option value="/admin/grooming">Grooming</option>
              </select>
              <button type="submit" className="btn-primary px-5 py-2.5 text-xs">
                Search
              </button>
            </form>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map((item) => (
                <Link key={item.label} to={item.to}>
                  <motion.div
                    whileHover={{ y: -4, scale: 1.01 }}
                    className="rounded-xl border border-brand-100 bg-brand-50/50 p-4 transition"
                  >
                    <p className="text-xs font-bold uppercase tracking-widest text-muted">{item.label}</p>
                    <p className="mt-3 text-2xl font-extrabold text-ink">{item.value}</p>
                    <p className="mt-1 text-xs text-muted">{item.detail}</p>
                  </motion.div>
                </Link>
              ))}
            </div>
          </section>

          <FunnelAnalyticsCard />

          <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="card p-6">
              <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Daily Focus</p>
              <div className="mt-4 space-y-3">
                {[
                  ["🧹 Catalog hygiene", "Review expiring batches and low-stock items before editing active products."],
                  ["📝 Shopper requests", "Check Customer Product Requests and stock high-demand items."],
                  ["🖼️ R2 Media CDN", "Uploads compress to WebP and serve globally via media.thehappypets.in."],
                ].map(([title, copy]) => (
                  <div key={title} className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                    <p className="text-sm font-bold text-ink">{title}</p>
                    <p className="mt-1 text-xs leading-6 text-muted">{copy}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-6">
              <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Workspace Status</p>
              <div className="mt-4 space-y-3">
                <div className="rounded-xl bg-brand-50/50 p-4">
                  <p className="text-xs text-muted">Account State</p>
                  <p className="mt-2 text-xl font-extrabold text-ink">
                    {user?.approved ? "✅ Approved Admin" : "⏳ Pending Approval"}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-widest text-muted">
                      Inline Storage Counter
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadStorageStats()}
                      disabled={loadingStorage}
                      className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-bold text-ink hover:bg-gray-100 disabled:opacity-50"
                    >
                      {loadingStorage ? "Refreshing…" : "↻ Refresh"}
                    </button>
                  </div>

                  {storageStats ? (
                    <div className="space-y-3 text-xs">
                      {/* Cloudflare R2 Bar */}
                      <div>
                        <div className="flex items-center justify-between font-semibold text-ink">
                          <span>Cloudflare R2 (Media)</span>
                          <span className="text-brand-700">{storageStats.r2.usagePercent}% used</span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                          <div
                            className="h-full rounded-full bg-brand-500 transition-all"
                            style={{
                              width: `${Math.max(
                                Math.min(100, storageStats.r2.usagePercent),
                                storageStats.r2.usedBytes > 0 ? 2 : 0,
                              )}%`,
                            }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          Used: {formatBytes(storageStats.r2.usedBytes)} ({storageStats.r2.fileCount} files) · Available:{" "}
                          {formatBytes(storageStats.r2.availableBytes)} of {formatBytes(storageStats.r2.limitBytes)}
                        </p>
                      </div>

                      {/* Supabase Storage & DB Bar */}
                      {storageStats.supabase ? (
                        <div>
                          <div className="flex items-center justify-between font-semibold text-ink">
                            <span>Supabase Storage &amp; DB</span>
                            <span className="text-emerald-700">
                              {storageStats.supabase.totalRows} DB rows
                            </span>
                          </div>
                          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{
                                width: `${Math.max(
                                  Math.min(
                                    100,
                                    (storageStats.supabase.storageUsedBytes /
                                      storageStats.supabase.storageLimitBytes) *
                                      100,
                                  ),
                                  storageStats.supabase.storageUsedBytes > 0 ? 2 : 0,
                                )}%`,
                              }}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-muted">
                            Storage: {formatBytes(storageStats.supabase.storageUsedBytes)} ({storageStats.supabase.storageFileCount} files) of{" "}
                            {formatBytes(storageStats.supabase.storageLimitBytes)} · DB Quota:{" "}
                            {formatBytes(storageStats.supabase.dbLimitBytes)}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs leading-6 text-muted">
                      Loading live R2 &amp; Supabase storage usage…
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </PageTransition>
  );
}
