import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { REQUEST_FREQUENCY_LABELS } from "@/components/products/RequestedProductCard";
import {
  AdminProductRequest,
  fetchAdminProductRequestsFromSupabase,
  ProductRequestFrequency,
  ProductRequestStatus,
  updateProductRequestDetailsInSupabase,
  updateProductRequestStatusInSupabase,
} from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

const REQUEST_STATUSES: ProductRequestStatus[] = ["pending", "reviewed", "stocked", "declined"];
const FREQUENCIES: ProductRequestFrequency[] = ["weekly", "monthly", "occasionally", "one_time"];

export function AdminProductRequestsPage(): JSX.Element {
  const [searchParams] = useSearchParams();
  const [requests, setRequests] = useState<AdminProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [editingRequest, setEditingRequest] = useState<AdminProductRequest | null>(null);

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

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter((r) =>
      [r.productName, r.brand, r.petCategory, r.details, r.whatsappNumber, r.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [requests, searchQuery]);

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

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!editingRequest) return;
    setError("");
    setBusyId(editingRequest.id);
    try {
      await updateProductRequestDetailsInSupabase(editingRequest.id, {
        productName: editingRequest.productName,
        brand: editingRequest.brand,
        weightOrSize: editingRequest.weightOrSize,
        neededFrequency: editingRequest.neededFrequency,
        details: editingRequest.details,
        status: editingRequest.status as ProductRequestStatus,
      });
      setRequests((prev) => prev.map((r) => (r.id === editingRequest.id ? editingRequest : r)));
      setEditingRequest(null);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to save request changes.");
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
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
              Product Requests
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-ink">Customer Product Requests 📝</h1>
            <p className="mt-1 text-sm text-muted">
              Search, edit details, contact shoppers on WhatsApp, and update status.
            </p>
            <div className="mt-4">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search requests by product name, brand, pet, WhatsApp, or status…"
                className="input w-full bg-white"
              />
            </div>
          </section>

          {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-600">{error}</p> : null}

          {loading ? (
            <Loader label="Loading product requests…" />
          ) : filteredRequests.length ? (
            <div className="space-y-3">
              {filteredRequests.map((req) => (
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
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingRequest(req)}
                        className="rounded-full bg-brand-100 px-3 py-1.5 text-xs font-semibold text-brand-700"
                      >
                        Edit
                      </button>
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
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="📝"
              title="No matching product requests"
              description="Requests submitted from /request-product will show up here."
            />
          )}
        </div>
      </main>

      {editingRequest ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveEdit} className="card w-full max-w-lg space-y-4 p-6">
            <h2 className="text-xl font-extrabold text-ink">Edit Product Request</h2>
            <label className="field">
              <span>Product Name</span>
              <input
                value={editingRequest.productName}
                onChange={(e) => setEditingRequest({ ...editingRequest, productName: e.target.value })}
                className="input"
                required
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                <span>Brand</span>
                <input
                  value={editingRequest.brand}
                  onChange={(e) => setEditingRequest({ ...editingRequest, brand: e.target.value })}
                  className="input"
                />
              </label>
              <label className="field">
                <span>Weight / Size</span>
                <input
                  value={editingRequest.weightOrSize}
                  onChange={(e) => setEditingRequest({ ...editingRequest, weightOrSize: e.target.value })}
                  className="input"
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                <span>Need Frequency</span>
                <select
                  value={editingRequest.neededFrequency}
                  onChange={(e) =>
                    setEditingRequest({
                      ...editingRequest,
                      neededFrequency: e.target.value as ProductRequestFrequency,
                    })
                  }
                  className="input"
                >
                  {FREQUENCIES.map((f) => (
                    <option key={f} value={f}>{REQUEST_FREQUENCY_LABELS[f]}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Status</span>
                <select
                  value={editingRequest.status}
                  onChange={(e) =>
                    setEditingRequest({ ...editingRequest, status: e.target.value as ProductRequestStatus })
                  }
                  className="input"
                >
                  {REQUEST_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span>Details</span>
              <textarea
                value={editingRequest.details}
                onChange={(e) => setEditingRequest({ ...editingRequest, details: e.target.value })}
                className="input min-h-[80px] py-2"
                required
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingRequest(null)} className="btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busyId === editingRequest.id} className="btn-primary px-4 py-2 text-xs">
                {busyId === editingRequest.id ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </PageTransition>
  );
}
