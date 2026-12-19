import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AdminFilterBar } from "@/components/admin/AdminFilterBar";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import {
  fetchAdminGroomingBookingsFromSupabase,
  fetchAdminGroomingServicesFromSupabase,
  GroomingBooking,
  GroomingBookingStatus,
  GroomingService,
  updateGroomingBookingDetailsInSupabase,
  updateGroomingBookingStatusInSupabase,
  updateGroomingServiceInSupabase,
} from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

const BOOKING_STATUSES: GroomingBookingStatus[] = ["pending", "confirmed", "completed", "cancelled"];
const PET_TYPES = ["Dog", "Cat", "Rabbit", "Other"];

export function AdminGroomingPage(): JSX.Element {
  const [searchParams] = useSearchParams();
  const [bookings, setBookings] = useState<GroomingBooking[]>([]);
  const [services, setServices] = useState<GroomingService[]>([]);
  const [serviceDrafts, setServiceDrafts] = useState<
    Record<string, { name: string; priceInr: number; durationMinutes: number; isActive: boolean }>
  >({});
  const [savingServiceId, setSavingServiceId] = useState<string | null>(null);
  const [serviceMessage, setServiceMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [petFilter, setPetFilter] = useState<string>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<string>("date_asc");
  const [editingBooking, setEditingBooking] = useState<GroomingBooking | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [loadedBookings, loadedServices] = await Promise.all([
          fetchAdminGroomingBookingsFromSupabase(),
          fetchAdminGroomingServicesFromSupabase().catch(() => []),
        ]);
        setBookings(loadedBookings);
        setServices(loadedServices);
        const drafts: Record<
          string,
          { name: string; priceInr: number; durationMinutes: number; isActive: boolean }
        > = {};
        loadedServices.forEach((srv) => {
          drafts[srv.id] = {
            name: srv.name,
            priceInr: srv.priceInr,
            durationMinutes: srv.durationMinutes,
            isActive: srv.isActive !== false,
          };
        });
        setServiceDrafts(drafts);
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Unable to load grooming bookings.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSaveService = async (serviceId: string): Promise<void> => {
    const draft = serviceDrafts[serviceId];
    if (!draft) return;
    setSavingServiceId(serviceId);
    setError("");
    setServiceMessage("");
    try {
      await updateGroomingServiceInSupabase(serviceId, draft);
      setServices((prev) =>
        prev.map((srv) => (srv.id === serviceId ? { ...srv, ...draft } : srv)),
      );
      setServiceMessage(`Updated "${draft.name}" (₹${draft.priceInr}).`);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to update grooming service.");
    } finally {
      setSavingServiceId(null);
    }
  };

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayStr = new Date().toISOString().slice(0, 10);
    return bookings
      .filter((b) => {
        if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
        if (petFilter !== "ALL" && b.petType.toLowerCase() !== petFilter.toLowerCase()) return false;
        if (dateFilter === "TODAY" && b.preferredDate !== todayStr) return false;
        if (dateFilter === "UPCOMING" && b.preferredDate < todayStr) return false;
        if (dateFilter === "PAST" && b.preferredDate >= todayStr) return false;
        if (!q) return true;
        return [b.serviceName, b.petName, b.petType, b.preferredDate, b.preferredSlot, b.whatsappNumber, b.status]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "date_desc") return (b.preferredDate || "").localeCompare(a.preferredDate || "");
        if (sortBy === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return (a.preferredDate || "").localeCompare(b.preferredDate || "");
      });
  }, [bookings, dateFilter, petFilter, searchQuery, sortBy, statusFilter]);

  const hasBookingFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== "ALL" ||
    petFilter !== "ALL" ||
    dateFilter !== "ALL" ||
    sortBy !== "date_asc";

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

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!editingBooking) return;
    setError("");
    setBusyId(editingBooking.id);
    try {
      await updateGroomingBookingDetailsInSupabase(editingBooking.id, {
        petName: editingBooking.petName,
        petType: editingBooking.petType,
        preferredDate: editingBooking.preferredDate,
        preferredSlot: editingBooking.preferredSlot,
        whatsappNumber: editingBooking.whatsappNumber,
        address: editingBooking.address,
        notes: editingBooking.notes,
        status: editingBooking.status as GroomingBookingStatus,
      });
      setBookings((prev) => prev.map((b) => (b.id === editingBooking.id ? editingBooking : b)));
      setEditingBooking(null);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to save booking changes.");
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
              Grooming Studio
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-ink">Grooming Bookings ✂️</h1>
            <p className="mt-1 text-sm text-muted">
              Search, edit slot/pet details, and confirm customer grooming bookings.
            </p>
            <div className="mt-4">
              <AdminFilterBar
                searchValue={searchQuery}
                searchPlaceholder="Search by pet name, service, date, or WhatsApp…"
                onSearchChange={setSearchQuery}
                filters={[
                  {
                    id: "status",
                    label: "Status",
                    value: statusFilter,
                    onChange: setStatusFilter,
                    options: [
                      { value: "ALL", label: "All Statuses" },
                      ...BOOKING_STATUSES.map((s) => ({
                        value: s,
                        label: s.charAt(0).toUpperCase() + s.slice(1),
                      })),
                    ],
                  },
                  {
                    id: "pet",
                    label: "Pet Type",
                    value: petFilter,
                    onChange: setPetFilter,
                    options: [
                      { value: "ALL", label: "All Pets" },
                      ...PET_TYPES.map((p) => ({ value: p, label: p })),
                    ],
                  },
                  {
                    id: "date",
                    label: "Appointment",
                    value: dateFilter,
                    onChange: setDateFilter,
                    options: [
                      { value: "ALL", label: "All Dates" },
                      { value: "TODAY", label: "Today" },
                      { value: "UPCOMING", label: "Upcoming" },
                      { value: "PAST", label: "Past" },
                    ],
                  },
                ]}
                sortValue={sortBy}
                onSortChange={setSortBy}
                sortOptions={[
                  { value: "date_asc", label: "Date: Soonest First" },
                  { value: "date_desc", label: "Date: Latest First" },
                  { value: "newest", label: "Booked: Newest First" },
                ]}
                shownCount={filteredBookings.length}
                totalCount={bookings.length}
                hasActiveFilters={hasBookingFilters}
                onClear={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                  setPetFilter("ALL");
                  setDateFilter("ALL");
                  setSortBy("date_asc");
                }}
              />
            </div>
          </section>

          {services.length ? (
            <section className="card p-6 space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-ink">Grooming Services (Inline Edit)</h2>
                <p className="text-xs text-muted">
                  Edit service name, duration, price (₹), or active status inline and save directly to Supabase.
                </p>
              </div>
              {serviceMessage ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">
                  {serviceMessage}
                </div>
              ) : null}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-muted uppercase">
                      <th className="py-2 pr-3">Service Name</th>
                      <th className="py-2 pr-3">Duration (mins)</th>
                      <th className="py-2 pr-3">Price (₹)</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {services.map((srv) => {
                      const draft = serviceDrafts[srv.id] ?? {
                        name: srv.name,
                        priceInr: srv.priceInr,
                        durationMinutes: srv.durationMinutes,
                        isActive: srv.isActive !== false,
                      };
                      const changed =
                        draft.name !== srv.name ||
                        draft.priceInr !== srv.priceInr ||
                        draft.durationMinutes !== srv.durationMinutes ||
                        draft.isActive !== (srv.isActive !== false);
                      return (
                        <tr key={srv.id}>
                          <td className="py-2.5 pr-3">
                            <input
                              type="text"
                              value={draft.name}
                              onChange={(e) =>
                                setServiceDrafts((prev) => ({
                                  ...prev,
                                  [srv.id]: { ...draft, name: e.target.value },
                                }))
                              }
                              className="input w-full min-w-[200px] py-1.5 text-xs font-bold"
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <input
                              type="number"
                              min={10}
                              step={5}
                              value={draft.durationMinutes}
                              onChange={(e) =>
                                setServiceDrafts((prev) => ({
                                  ...prev,
                                  [srv.id]: {
                                    ...draft,
                                    durationMinutes: Number(e.target.value) || 60,
                                  },
                                }))
                              }
                              className="input w-24 py-1.5 text-xs"
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={draft.priceInr}
                              onChange={(e) =>
                                setServiceDrafts((prev) => ({
                                  ...prev,
                                  [srv.id]: { ...draft, priceInr: Number(e.target.value) || 0 },
                                }))
                              }
                              className="input w-28 py-1.5 text-xs font-bold text-brand-700"
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                              <input
                                type="checkbox"
                                checked={draft.isActive}
                                onChange={(e) =>
                                  setServiceDrafts((prev) => ({
                                    ...prev,
                                    [srv.id]: { ...draft, isActive: e.target.checked },
                                  }))
                                }
                                className="h-4 w-4 accent-brand-500"
                              />
                              <span>{draft.isActive ? "Active" : "Hidden"}</span>
                            </label>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              disabled={!changed || savingServiceId === srv.id}
                              onClick={() => void handleSaveService(srv.id)}
                              className="btn-primary px-3 py-1.5 text-xs disabled:opacity-45"
                            >
                              {savingServiceId === srv.id ? "Saving…" : "Save"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-600">{error}</p> : null}

          {loading ? (
            <Loader label="Loading grooming bookings…" />
          ) : filteredBookings.length ? (
            <div className="space-y-3">
              {filteredBookings.map((booking) => (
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

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingBooking(booking)}
                      className="rounded-full bg-brand-100 px-3 py-1.5 text-xs font-semibold text-brand-700"
                    >
                      Edit
                    </button>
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
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="✂️"
              title="No matching grooming bookings"
              description="Customer bookings from /grooming will appear here."
            />
          )}
        </div>
      </main>

      {editingBooking ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveEdit} className="card w-full max-w-lg space-y-4 p-6">
            <h2 className="text-xl font-extrabold text-ink">Edit Grooming Booking</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                <span>Pet Name</span>
                <input
                  value={editingBooking.petName}
                  onChange={(e) => setEditingBooking({ ...editingBooking, petName: e.target.value })}
                  className="input"
                  required
                />
              </label>
              <label className="field">
                <span>Pet Type</span>
                <select
                  value={editingBooking.petType}
                  onChange={(e) => setEditingBooking({ ...editingBooking, petType: e.target.value })}
                  className="input"
                >
                  {PET_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                <span>Preferred Date</span>
                <input
                  type="date"
                  value={editingBooking.preferredDate}
                  onChange={(e) => setEditingBooking({ ...editingBooking, preferredDate: e.target.value })}
                  className="input"
                  required
                />
              </label>
              <label className="field">
                <span>Time Slot</span>
                <input
                  value={editingBooking.preferredSlot}
                  onChange={(e) => setEditingBooking({ ...editingBooking, preferredSlot: e.target.value })}
                  className="input"
                  required
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                <span>WhatsApp Number</span>
                <input
                  value={editingBooking.whatsappNumber}
                  onChange={(e) => setEditingBooking({ ...editingBooking, whatsappNumber: e.target.value })}
                  className="input"
                  required
                />
              </label>
              <label className="field">
                <span>Status</span>
                <select
                  value={editingBooking.status}
                  onChange={(e) =>
                    setEditingBooking({ ...editingBooking, status: e.target.value as GroomingBookingStatus })
                  }
                  className="input"
                >
                  {BOOKING_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span>Address</span>
              <input
                value={editingBooking.address}
                onChange={(e) => setEditingBooking({ ...editingBooking, address: e.target.value })}
                className="input"
              />
            </label>
            <label className="field">
              <span>Notes</span>
              <textarea
                value={editingBooking.notes}
                onChange={(e) => setEditingBooking({ ...editingBooking, notes: e.target.value })}
                className="input min-h-[70px] py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingBooking(null)} className="btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busyId === editingBooking.id} className="btn-primary px-4 py-2 text-xs">
                {busyId === editingBooking.id ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </PageTransition>
  );
}
