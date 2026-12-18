-- supabase/migrations/030_storefront_analytics_events.sql
-- First-party storefront traffic & checkout funnel analytics (visitors -> add_to_cart -> checkout -> completed / dropped off)

CREATE TABLE IF NOT EXISTS public.storefront_analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL CHECK (char_length(session_id) BETWEEN 6 AND 128),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_name TEXT NOT NULL CHECK (
    event_name IN ('page_view', 'add_to_cart', 'checkout_started', 'checkout_completed', 'checkout_abandoned')
  ),
  page_path TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at
  ON public.storefront_analytics_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_events_event_created
  ON public.storefront_analytics_events (event_name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_events_session_event
  ON public.storefront_analytics_events (session_id, event_name);

ALTER TABLE public.storefront_analytics_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can insert storefront analytics events" ON public.storefront_analytics_events;
CREATE POLICY "Anyone can insert storefront analytics events"
  ON public.storefront_analytics_events
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    event_name IN ('page_view', 'add_to_cart', 'checkout_started', 'checkout_completed', 'checkout_abandoned')
    AND char_length(session_id) BETWEEN 6 AND 128
  );

DROP POLICY IF EXISTS "Admins can view storefront analytics events" ON public.storefront_analytics_events;
CREATE POLICY "Admins can view storefront analytics events"
  ON public.storefront_analytics_events
  FOR SELECT
  TO authenticated
  USING (public.is_approved_admin() OR public.is_superadmin());

CREATE OR REPLACE FUNCTION public.get_admin_funnel_analytics(p_days INT DEFAULT 14)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days INT := LEAST(GREATEST(COALESCE(p_days, 14), 1), 90);
  v_since TIMESTAMPTZ := date_trunc('day', now()) - make_interval(days => v_days - 1);
  v_visitors INT := 0;
  v_add_to_cart INT := 0;
  v_checkout_started INT := 0;
  v_checkout_completed INT := 0;
  v_checkout_abandoned INT := 0;
  v_orders_count INT := 0;
  v_drop_off INT := 0;
  v_conversion_pct NUMERIC := 0;
  v_abandon_pct NUMERIC := 0;
  v_daily JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.is_approved_admin() OR public.is_superadmin()) THEN
    RAISE EXCEPTION 'Only approved admins can view funnel analytics.';
  END IF;

  SELECT
    COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'page_view'),
    COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'add_to_cart'),
    COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'checkout_started'),
    COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'checkout_completed'),
    COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'checkout_abandoned')
  INTO
    v_visitors,
    v_add_to_cart,
    v_checkout_started,
    v_checkout_completed,
    v_checkout_abandoned
  FROM public.storefront_analytics_events
  WHERE created_at >= v_since;

  SELECT COUNT(*) INTO v_orders_count
  FROM public.orders
  WHERE created_at >= v_since;

  v_checkout_completed := GREATEST(v_checkout_completed, v_orders_count);
  v_drop_off := GREATEST(
    v_checkout_abandoned,
    GREATEST(v_checkout_started - v_checkout_completed, 0)
  );

  IF v_visitors > 0 THEN
    v_conversion_pct := ROUND((v_checkout_completed::NUMERIC / v_visitors::NUMERIC) * 100, 1);
  END IF;

  IF v_checkout_started > 0 THEN
    v_abandon_pct := ROUND((v_drop_off::NUMERIC / v_checkout_started::NUMERIC) * 100, 1);
  END IF;

  WITH days AS (
    SELECT generate_series(
      date_trunc('day', now()) - make_interval(days => v_days - 1),
      date_trunc('day', now()),
      interval '1 day'
    )::date AS day
  ),
  agg AS (
    SELECT
      date_trunc('day', created_at)::date AS day,
      COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'page_view') AS visitors,
      COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'add_to_cart') AS add_to_cart,
      COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'checkout_started') AS checkout_started,
      COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'checkout_completed') AS checkout_completed,
      COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'checkout_abandoned') AS checkout_abandoned
    FROM public.storefront_analytics_events
    WHERE created_at >= v_since
    GROUP BY 1
  ),
  ord_agg AS (
    SELECT
      date_trunc('day', created_at)::date AS day,
      COUNT(*) AS orders_count
    FROM public.orders
    WHERE created_at >= v_since
    GROUP BY 1
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(d.day, 'YYYY-MM-DD'),
        'label', to_char(d.day, 'DD Mon'),
        'visitors', COALESCE(a.visitors, 0),
        'add_to_cart', COALESCE(a.add_to_cart, 0),
        'checkout_started', COALESCE(a.checkout_started, 0),
        'checkout_completed', GREATEST(COALESCE(a.checkout_completed, 0), COALESCE(o.orders_count, 0)),
        'checkout_abandoned', GREATEST(
          COALESCE(a.checkout_abandoned, 0),
          GREATEST(COALESCE(a.checkout_started, 0) - GREATEST(COALESCE(a.checkout_completed, 0), COALESCE(o.orders_count, 0)), 0)
        )
      )
      ORDER BY d.day ASC
    ),
    '[]'::jsonb
  ) INTO v_daily
  FROM days d
  LEFT JOIN agg a ON a.day = d.day
  LEFT JOIN ord_agg o ON o.day = d.day;

  RETURN jsonb_build_object(
    'days', v_days,
    'summary', jsonb_build_object(
      'visitors', v_visitors,
      'add_to_cart', v_add_to_cart,
      'checkout_started', v_checkout_started,
      'checkout_completed', v_checkout_completed,
      'checkout_abandoned', v_checkout_abandoned,
      'drop_off_count', v_drop_off,
      'orders_count', v_orders_count,
      'conversion_rate_pct', v_conversion_pct,
      'abandonment_rate_pct', v_abandon_pct
    ),
    'daily', v_daily
  );
END;
$$;
