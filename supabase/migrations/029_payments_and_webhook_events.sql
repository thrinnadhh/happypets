-- supabase/migrations/029_payments_and_webhook_events.sql
-- Durable Cashfree webhook idempotency, gateway order tracking, and HMAC WhatsApp OTP challenges

CREATE TABLE IF NOT EXISTS public.webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'cashfree',
  event_type TEXT NOT NULL,
  order_id TEXT,
  payload JSONB,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view webhook events" ON public.webhook_events;
CREATE POLICY "Admins can view webhook events"
  ON public.webhook_events FOR SELECT TO authenticated
  USING (public.is_approved_admin() OR public.is_superadmin());

CREATE TABLE IF NOT EXISTS public.whatsapp_otp_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_digits TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  consumed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_otp_phone_created
  ON public.whatsapp_otp_challenges (phone_digits, created_at DESC);

ALTER TABLE public.whatsapp_otp_challenges ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS gateway_order_id TEXT,
  ADD COLUMN IF NOT EXISTS gateway_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS gateway_provider TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_gateway_order_id
  ON public.orders (gateway_order_id)
  WHERE gateway_order_id IS NOT NULL;
