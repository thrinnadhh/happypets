import { useState } from "react";
import { ProductRequestFrequency, PublicProductRequest } from "@/lib/supabase";

export const REQUEST_FREQUENCY_LABELS: Record<ProductRequestFrequency, string> = {
  weekly: "Weekly needed",
  monthly: "Monthly needed",
  occasionally: "Occasionally needed",
  one_time: "One-time needed",
};

export const DELETION_REASONS = [
  "Found the product elsewhere",
  "No longer needed",
  "Entered wrong details",
  "Price or budget changed",
  "Duplicate request",
  "Other",
];

type RequestedProductCardProps = {
  request: PublicProductRequest;
  isAuthenticated: boolean;
  busy: boolean;
  onQuantityChange: (requestId: string, delta: -1 | 1) => Promise<void>;
  onDelete: (requestId: string, reason: string) => Promise<void>;
};

export function RequestedProductCard({
  request,
  isAuthenticated,
  busy,
  onQuantityChange,
  onDelete,
}: RequestedProductCardProps): JSX.Element {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletionReason, setDeletionReason] = useState(DELETION_REASONS[0]);

  const handleConfirmDelete = async (): Promise<void> => {
    await onDelete(request.id, deletionReason);
    setConfirmingDelete(false);
  };

  return (
    <div className="flex flex-col justify-between rounded-xl border border-gray-100 bg-white p-4 shadow-soft">
      <div>
        <div className="flex items-start gap-3">
          {request.imageUrl ? (
            <img
              src={request.imageUrl}
              alt={request.productName}
              className="h-14 w-14 shrink-0 rounded-lg border border-gray-100 object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-2xl">
              🐾
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="truncate text-sm font-extrabold text-ink">{request.productName}</p>
              <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                {REQUEST_FREQUENCY_LABELS[request.neededFrequency]}
              </span>
            </div>
            <p className="text-xs text-muted">
              {[request.petCategory, request.brand, request.weightOrSize].filter(Boolean).join(" · ") || "Requested item"}
            </p>
            <p className="mt-1 line-clamp-2 text-xs text-muted">{request.details}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-gray-100 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted">Requested Qty</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy || (isAuthenticated && request.requestCount <= 1)}
              onClick={() => void onQuantityChange(request.id, -1)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-sm font-bold text-ink transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-40"
              aria-label={`Decrease quantity for ${request.productName}`}
            >
              −
            </button>
            <span className="min-w-[24px] text-center text-sm font-extrabold text-ink">
              {request.requestCount}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onQuantityChange(request.id, 1)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-sm font-bold text-ink transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-40"
              aria-label={`Increase quantity for ${request.productName}`}
            >
              +
            </button>
          </div>
        </div>

        {request.isMine ? (
          confirmingDelete ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
              <label className="block text-[11px] font-bold text-rose-800">
                Reason for deletion
                <select
                  value={deletionReason}
                  onChange={(e) => setDeletionReason(e.target.value)}
                  className="input mt-1 bg-white py-1.5 text-xs"
                >
                  {DELETION_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-lg px-2.5 py-1 text-xs font-semibold text-muted hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmDelete()}
                  className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                >
                  {busy ? "Deleting…" : "Confirm Delete"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmingDelete(true)}
                className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-40"
              >
                Delete my request
              </button>
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
