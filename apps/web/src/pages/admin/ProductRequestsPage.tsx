import { useEffect, useState } from "react";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { REQUEST_FREQUENCY_LABELS } from "@/components/products/RequestedProductCard";
import {
  AdminProductRequest,
  fetchAdminProductRequestsFromSupabase,
  ProductRequestStatus,
  updateProductRequestStatusInSupabase,
} from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

const REQUEST_STATUSES: ProductRequestStatus[] = ["pending", "reviewed", "stocked", "declined"];

export function AdminProductRequestsPage(): JSX.Element {
  const [requests, setRequests] = useState<AdminProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setRequests(await fetchAdminProductRequestsFromSupabase());
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Unable to load product requests.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleStatusChange = async (
    requestId: string,
    nextStatus: ProductRequestStatus,
  ): Promise<void> => {
    setError("");
    setBusyId(requestId);
    try {
      await updateProductRequestStatusInSupabase(requestId, nextStatus);
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: nextStatus } : r)),
      );
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to update request status.");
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
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
              Product Requests
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-ink">Customer Product Requests 📝</h1>
            <p className="mt-1 text-sm text-muted">
              Review items requested by shoppers, contact them on WhatsApp, and update status (marking Declined hides it from the public list).
            </p>
          </section>

          {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-600">{error}</p> : null}

          {loading ? (
            <Loader label="Loading product requests…" />
          ) : requests.length ? (
            <div className="space-y-3">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="card flex flex-wrap items-start justify-between gap-4 p-5"
                >
                  <div className="flex items-start gap-3">
                    {req.imageUrl ? (
                      <img
                        src={req.imageUrl}
                        alt={req.productName}
                        className="h-16 w-16 shrink-0 rounded-xl border border-gray-100 object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-2xl">
                        🐾
                      </div>
                    )}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-extrabold text-ink">{req.productName}</p>
                        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                          {REQUEST_FREQUENCY_LABELS[req.neededFrequency]}
                        </span>
                        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-bold text-ink">
                          Qty: {req.requestCount}
                        </span>
                        {req.deletedAt ? (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                            Deleted by customer ({req.deletionReason ?? "No reason"})
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted">
                        {[req.petCategory, req.brand, req.weightOrSize].filter(Boolean).join(" · ") || "General"}
                        {req.whatsappNumber ? ` · 💬 WhatsApp: ${req.whatsappNumber}` : ""}
                      </p>
                      <p className="text-xs text-ink/80">{req.details}</p>
                    </div>
                  </div>

                  {!req.deletedAt ? (
                    <label className="flex items-center gap-2 text-xs font-semibold text-muted">
                      Status
                      <select
                        value={req.status}
                        disabled={busyId === req.id}
                        onChange={(e) =>
                          void handleStatusChange(req.id, e.target.value as ProductRequestStatus)
                        }
                        className="input py-1.5 text-xs font-bold"
                      >
                        {REQUEST_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="📝"
              title="No product requests yet"
              description="Requests submitted from /request-product will show up here."
            />
          )}
        </div>
      </main>
    </PageTransition>
  );
}
