import { FormEvent, useEffect, useState } from "react";
import { PageTransition } from "@/components/common/PageTransition";
import { Loader } from "@/components/common/Loader";
import { Navbar } from "@/components/layout/Navbar";
import { useAuth } from "@/contexts/AuthContext";
import { formatInr } from "@/lib/commerce";
import {
  createGroomingBookingInSupabase,
  fetchGroomingBookingsFromSupabase,
  fetchGroomingServicesFromSupabase,
  GroomingBooking,
  GroomingService,
} from "@/lib/supabase";

const TIME_SLOTS = [
  "10:00 AM – 11:30 AM",
  "12:00 PM – 01:30 PM",
  "02:30 PM – 04:00 PM",
  "04:30 PM – 06:00 PM",
];

const PET_TYPES = ["Dog", "Cat", "Rabbit", "Other"] as const;

export function AppointmentsPage(): JSX.Element {
  const { user } = useAuth();
  const [services, setServices] = useState<GroomingService[]>([]);
  const [bookings, setBookings] = useState<GroomingBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [petName, setPetName] = useState("");
  const [petType, setPetType] = useState<(typeof PET_TYPES)[number]>("Dog");
  const [preferredDate, setPreferredDate] = useState("");
  const [preferredSlot, setPreferredSlot] = useState(TIME_SLOTS[0]);
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const list = await fetchGroomingServicesFromSupabase();
        setServices(list);
        if (list[0]) setSelectedServiceId(list[0].id);
      } catch {
        setServices([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!user) {
      setBookings([]);
      return;
    }
    void fetchGroomingBookingsFromSupabase().then(setBookings).catch(() => setBookings([]));
  }, [user?.id]);

  const handleBookGrooming = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedServiceId) {
      setError("Please choose a grooming service.");
      return;
    }

    setSubmitting(true);
    try {
      await createGroomingBookingInSupabase({
        serviceId: selectedServiceId,
        petName,
        petType,
        preferredDate,
        preferredSlot,
        whatsappNumber,
        address,
        notes,
      });
      setSuccess("Grooming session requested! We'll confirm your slot on WhatsApp.");
      setPetName("");
      setNotes("");
      if (user) {
        setBookings(await fetchGroomingBookingsFromSupabase());
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to book grooming session.");
    } finally {
      setSubmitting(false);
    }
  };

  const minDate = new Date().toISOString().split("T")[0];

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-5 px-3 pt-4 pb-24 md:space-y-6 md:px-6 md:py-8 md:pb-8">
        {/* Vet Appointments: Coming in Future */}
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
                Vet &amp; Clinic Appointments
              </p>
              <h2 className="mt-1 text-lg font-extrabold text-ink">
                Appointments — Coming in the Future 📅
              </h2>
              <p className="mt-1 text-sm text-muted">
                Online vet &amp; clinic appointments are not active yet and will be available in a future update.
              </p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              Coming Soon
            </span>
          </div>
        </section>

        {/* Active Grooming Section */}
        <section className="card p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
            Pet Grooming Studio
          </p>
          <h1 className="mt-2 text-2xl font-extrabold text-ink md:text-3xl">
            Book Pet Grooming ✂️🐾
          </h1>
          <p className="mt-2 text-sm text-muted">
            Select a grooming package for your pet and share your WhatsApp number for slot confirmation.
          </p>

          {loading ? (
            <div className="mt-6">
              <Loader label="Loading grooming packages…" />
            </div>
          ) : (
            <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  1. Choose Grooming Package
                </p>
                <div className="grid gap-3">
                  {services.map((service) => {
                    const selected = selectedServiceId === service.id;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => setSelectedServiceId(service.id)}
                        className={`rounded-2xl border p-4 text-left transition ${
                          selected
                            ? "border-brand-400 bg-brand-50/70 shadow-glow-sm"
                            : "border-gray-200 bg-white hover:border-brand-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-base font-extrabold text-ink">{service.name}</p>
                            <p className="mt-1 text-xs text-muted">{service.description}</p>
                            <p className="mt-2 text-[11px] font-semibold text-brand-700">
                              {service.durationMinutes} mins · For {service.petTypes.join(", ")}
                            </p>
                          </div>
                          <span className="shrink-0 text-base font-extrabold text-ink">
                            {formatInr(service.priceInr)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleBookGrooming} className="space-y-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  2. Pet &amp; Slot Details
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field">
                    <span>Pet Name *</span>
                    <input
                      value={petName}
                      onChange={(e) => setPetName(e.target.value)}
                      className="input bg-white"
                      placeholder="e.g., Bruno"
                      required
                    />
                  </label>

                  <label className="field">
                    <span>Pet Type</span>
                    <select
                      value={petType}
                      onChange={(e) => setPetType(e.target.value as (typeof PET_TYPES)[number])}
                      className="input bg-white"
                    >
                      {PET_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field">
                    <span>Preferred Date *</span>
                    <input
                      type="date"
                      min={minDate}
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="input bg-white"
                      required
                    />
                  </label>

                  <label className="field">
                    <span>Time Slot</span>
                    <select
                      value={preferredSlot}
                      onChange={(e) => setPreferredSlot(e.target.value)}
                      className="input bg-white"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="field">
                  <span>WhatsApp Number *</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="input bg-white"
                    placeholder="10-digit WhatsApp number"
                    required
                  />
                </label>

                <label className="field">
                  <span>Pickup / Home Address (optional)</span>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="input bg-white"
                    placeholder="Area, street, landmark"
                  />
                </label>

                <label className="field">
                  <span>Special Notes (optional)</span>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="input min-h-[80px] bg-white py-2"
                    placeholder="Breed, coat condition, sensitivities..."
                  />
                </label>

                {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p> : null}
                {success ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{success}</p> : null}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full justify-center py-3 text-sm disabled:opacity-60"
                >
                  {submitting ? "Booking Grooming…" : "✂️ Book Grooming Session"}
                </button>
              </form>
            </div>
          )}
        </section>

        {bookings.length ? (
          <section className="card p-6">
            <h2 className="text-lg font-extrabold text-ink">Your Grooming Bookings</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {bookings.map((booking) => (
                <div key={booking.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-soft">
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
          </section>
        ) : null}
      </main>
    </PageTransition>
  );
}
