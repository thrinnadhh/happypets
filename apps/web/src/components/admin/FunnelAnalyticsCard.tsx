import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

interface FunnelDay {
  date: string;
  label: string;
  visitors: number;
  add_to_cart: number;
  checkout_started: number;
  checkout_completed: number;
  checkout_abandoned: number;
}

interface FunnelPayload {
  days: number;
  summary: {
    visitors: number;
    add_to_cart: number;
    checkout_started: number;
    checkout_completed: number;
    checkout_abandoned: number;
    drop_off_count: number;
    orders_count: number;
    conversion_rate_pct: number;
    abandonment_rate_pct: number;
  };
  daily: FunnelDay[];
}

export function FunnelAnalyticsCard(): JSX.Element {
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [data, setData] = useState<FunnelPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const { data: res, error: rpcErr } = await supabase.rpc("get_admin_funnel_analytics", {
          p_days: days,
        });
        if (rpcErr) throw new Error(rpcErr.message);
        if (active) setData(res as FunnelPayload);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load funnel analytics.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [days]);

  const summary = data?.summary;
  const daily = data?.daily ?? [];
  const maxStage = Math.max(summary?.visitors ?? 0, summary?.checkout_started ?? 0, summary?.checkout_completed ?? 0, 1);

  const funnelStages = [
    { label: "Website Visitors", value: summary?.visitors ?? 0, color: "bg-sky-500" },
    { label: "Added to Cart", value: summary?.add_to_cart ?? 0, color: "bg-brand-500" },
    { label: "Started Checkout", value: summary?.checkout_started ?? 0, color: "bg-amber-500" },
    { label: "Completed Transaction", value: summary?.checkout_completed ?? 0, color: "bg-emerald-500" },
    { label: "Dropped Out in Middle", value: summary?.drop_off_count ?? 0, color: "bg-rose-500" },
  ];

  // SVG daily chart metrics
  const chartW = 720;
  const chartH = 220;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const maxDaily = Math.max(
    1,
    ...daily.map((d) =>
      Math.max(d.visitors, d.add_to_cart, d.checkout_started, d.checkout_completed, d.checkout_abandoned),
    ),
  );

  const buildPolyline = (getter: (d: FunnelDay) => number): string => {
    if (!daily.length) return "";
    return daily
      .map((d, i) => {
        const x = padL + (daily.length === 1 ? innerW / 2 : (i / (daily.length - 1)) * innerW);
        const y = padT + innerH - (getter(d) / maxDaily) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  return (
    <section className="card space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
            Visitor &amp; Checkout Funnel
          </p>
          <h2 className="mt-1 text-xl font-extrabold text-ink">
            Traffic, Checkouts &amp; Drop-Offs 📊
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Tracks unique browser sessions from first visit through cart, checkout start, completion, and mid-checkout drop-off.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1">
          {([7, 14, 30] as const).map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setDays(range)}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                days === range
                  ? "bg-brand-gradient text-ink shadow-glow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              {range}D
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-sky-700">Visitors</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">{summary ? summary.visitors : "—"}</p>
        </div>
        <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-brand-700">Added to Cart</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">{summary ? summary.add_to_cart : "—"}</p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-amber-800">Started Checkout</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">{summary ? summary.checkout_started : "—"}</p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">Completed</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">
            {summary ? summary.checkout_completed : "—"}
          </p>
          {summary ? (
            <p className="text-[11px] font-semibold text-emerald-700">
              {summary.conversion_rate_pct}% conversion
            </p>
          ) : null}
        </div>
        <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-rose-700">Dropped Out</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">{summary ? summary.drop_off_count : "—"}</p>
          {summary ? (
            <p className="text-[11px] font-semibold text-rose-700">
              {summary.abandonment_rate_pct}% drop-off
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.4fr]">
        {/* Funnel horizontal bar breakdown */}
        <div className="space-y-3 rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-ink">Funnel Breakdown</p>
          {funnelStages.map((stage) => {
            const pct = Math.round((stage.value / maxStage) * 100);
            return (
              <div key={stage.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-ink">
                  <span>{stage.label}</span>
                  <span>{stage.value}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-200">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${stage.color}`}
                    style={{ width: `${stage.value > 0 ? Math.max(pct, 3) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Multi-line SVG Daily Trend Chart */}
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-ink">
              Daily Trend (Last {days} Days)
            </p>
            <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-muted">
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sky-500 inline-block" /> Visitors</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-500 inline-block" /> Checkout</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-500 inline-block" /> Completed</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-rose-500 inline-block" /> Dropped</span>
            </div>
          </div>

          {loading ? (
            <div className="flex h-[220px] items-center justify-center text-xs text-muted">
              Loading trend chart…
            </div>
          ) : (
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-auto w-full" role="img" aria-label="Daily website visitors and checkout funnel chart">
              {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                const y = padT + innerH - step * innerH;
                return (
                  <g key={step}>
                    <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#e5e7eb" strokeDasharray="3 3" />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#6b7280">
                      {Math.round(step * maxDaily)}
                    </text>
                  </g>
                );
              })}

              <polyline fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinejoin="round" points={buildPolyline((d) => d.visitors)} />
              <polyline fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinejoin="round" points={buildPolyline((d) => d.checkout_started)} />
              <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinejoin="round" points={buildPolyline((d) => d.checkout_completed)} />
              <polyline fill="none" stroke="#f43f5e" strokeWidth="2.5" strokeDasharray="5 3" strokeLinejoin="round" points={buildPolyline((d) => d.checkout_abandoned)} />

              {daily.map((d, i) => {
                const stride = daily.length > 14 ? 4 : daily.length > 7 ? 2 : 1;
                if (i % stride !== 0 && i !== daily.length - 1) return null;
                const x = padL + (daily.length === 1 ? innerW / 2 : (i / (daily.length - 1)) * innerW);
                return (
                  <text key={d.date} x={x} y={chartH - 10} textAnchor="middle" fontSize="10" fill="#6b7280">
                    {d.label}
                  </text>
                );
              })}
            </svg>
          )}
        </div>
      </div>
    </section>
  );
}
