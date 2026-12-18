import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Navbar } from "@/components/layout/Navbar";
import { RequestedProductCard } from "@/components/products/RequestedProductCard";
import { useAuth } from "@/contexts/AuthContext";
import {
  deleteProductRequestInSupabase,
  fetchPublicProductRequestsFromSupabase,
  PublicProductRequest,
  updateProductRequestQuantityInSupabase,
} from "@/lib/supabase";

export function RequestedProductsPage(): JSX.Element {
  const { user } = useAuth();
  const [requests, setRequests] = useState<PublicProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loginNotice, setLoginNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setRequests(await fetchPublicProductRequestsFromSupabase());
      } catch {
        setRequests([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleQuantityChange = async (requestId: string, delta: -1 | 1): Promise<void> => {
    setActionError("");
    if (!user) {
      setLoginNotice("Please sign in with your WhatsApp number first to update the requested quantity.");
      return;
    }

    setLoginNotice("");
    setBusyId(requestId);
    try {
      const nextCount = await updateProductRequestQuantityInSupabase(requestId, delta);
      setRequests((prev) =>
        prev.map((item) => (item.id === requestId ? { ...item, requestCount: nextCount } : item)),
      );
    } catch (issue) {
      setActionError(issue instanceof Error ? issue.message : "Unable to update requested quantity.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (requestId: string, reason: string): Promise<void> => {
    setActionError("");
    setBusyId(requestId);
    try {
      await deleteProductRequestInSupabase(requestId, reason);
      setRequests((prev) => prev.filter((item) => item.id !== requestId));
    } catch (issue) {
      setActionError(issue instanceof Error ? issue.message : "Unable to delete request.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <main className="mx-auto max-w-6xl px-3 pt-4 pb-24 md:px-6 md:py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link to="/customer/home" className="text-sm font-semibold text-brand-700 hover:underline">
            ← Back to Shop
          </Link>
          <Link to="/request-product" className="btn-primary px-4 py-2 text-xs">
            + Request a Product
          </Link>
        </div>

        <section className="card mb-5 p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
            Community Requests
          </p>
          <h1 className="mt-2 text-2xl font-extrabold text-ink md:text-3xl">
            Requested Products 📝
          </h1>
          <p className="mt-2 text-sm text-muted">
            Browse items requested by shoppers. Sign in to increase requested quantities or delete your own request.
          </p>
        </section>

        {loginNotice ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <span>⚠️ {loginNotice}</span>
            <Link to="/login" className="btn-primary px-3 py-1.5 text-xs">
              Sign In
            </Link>
          </div>
        ) : null}

        {actionError ? (
          <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{actionError}</p>
        ) : null}

        {loading ? (
          <Loader label="Loading requested products…" />
        ) : requests.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {requests.map((req) => (
              <RequestedProductCard
                key={req.id}
                request={req}
                isAuthenticated={Boolean(user)}
                busy={busyId === req.id}
                onQuantityChange={handleQuantityChange}
                onDelete={handleDelete}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="📝"
            title="No requested products yet"
            description="Can't find an item in our store? Submit a product request and it will appear here."
          />
        )}
      </main>
    </PageTransition>
  );
}
