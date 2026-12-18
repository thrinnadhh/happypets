const FUNNEL_EVENTS = new Set([
  "page_view",
  "add_to_cart",
  "checkout_started",
  "checkout_completed",
  "checkout_abandoned",
]);

const SESSION_KEY = "thp_visitor_session_id";

function getVisitorSessionId() {
  if (typeof window === "undefined") return "";
  try {
    let id = window.localStorage.getItem(SESSION_KEY);
    if (!id || id.length < 6) {
      id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return `s_${Date.now()}`;
  }
}

export const trackEvent = (eventName, params = {}) => {
  if (typeof window === "undefined") return;

  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, params);
  }

  if (!FUNNEL_EVENTS.has(eventName)) return;

  const pagePath =
    typeof params?.page_path === "string"
      ? params.page_path
      : `${window.location.pathname}${window.location.search}`;

  if (pagePath.startsWith("/admin") || pagePath.startsWith("/superadmin")) {
    return;
  }

  const sessionId = getVisitorSessionId();
  if (!sessionId) return;

  const body = JSON.stringify({
    event_name: eventName,
    session_id: sessionId,
    page_path: pagePath,
    metadata: params,
  });

  try {
    fetch("/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Never interrupt storefront interactions on analytics errors
  }
};
