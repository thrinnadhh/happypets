import { useEffect, useState } from "react";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import {
  fetchAdminGroomingBookingsFromSupabase,
  GroomingBooking,
  GroomingBookingStatus,
  updateGroomingBookingStatusInSupabase,
} from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

const BOOKING_STATUSES: GroomingBookingStatus[] = ["pending", "confirmed", "completed", "cancelled"];

export function AdminGroomingPage(): JSX.Element {
  const [bookings, setBookings] = useState<GroomingBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setBookings(await fetchAdminGroomingBookingsFromSupabase());
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Unable to load grooming bookings.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleStatusChange = async (
    bookingId: string,
    nextStatus: GroomingBookingStatus,
  ): Promise<void> => {
    setError("");
    setBusyId(bookingId);
    try {
      await updateGroomingBookingStatusInSupabase(bookingId, nextStatus);
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: nextStatus } : b)),
      );
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to update booking status.");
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
              Grooming Studio
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-ink">Grooming Bookings ✂️</h1>
            <p className="mt-1 text-sm text-muted">
              Confirm or update customer grooming bookings. Status updates reflect on customer Grooming &amp; History pages.
            </p>
          </section>

          {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-600">{error}</p> : null}

          {loading ? (
            <Loader label="Loading grooming bookings…" />
          ) : bookings.length ? (
            <div className="space-y-3">
              {bookings.map((booking) => (
                <div
                  key={booking.id}
                  className="card flex flex-wrap items-start justify-between gap-4 p-5"
                >
                  <div className="space-y-1">
                    <p className="text-base font-extrabold text-ink">
                      {booking.serviceName} — {booking.petName} ({booking.petType})
                    </p>
                    <p className="text-xs text-muted">
                      📅 {booking.preferredDate} · 🕒 {booking.preferredSlot} · 💬 WhatsApp:{" "}
                      <span className="font-semibold text-ink">{booking.whatsappNumber}</span>
                    </p>
                    {booking.address ? (
                      <p className="text-xs text-muted">📍 {booking.address}</p>
                    ) : null}
                    {booking.notes ? (
                      <p className="text-xs text-ink/80">📝 {booking.notes}</p>
                    ) : null}
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-muted">
                    Status
                    <select
                      value={booking.status}
                      disabled={busyId === booking.id}
                      onChange={(e) =>
                        void handleStatusChange(booking.id, e.target.value as GroomingBookingStatus)
                      }
                      className="input py-1.5 text-xs font-bold"
                    >
                      {BOOKING_STATUSES.map((s) => (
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
              icon="✂️"
              title="No grooming bookings yet"
              description="Customer bookings from /grooming will appear here."
            />
          )}
        </div>
      </main>
    </PageTransition>
  );
}
