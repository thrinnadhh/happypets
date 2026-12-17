-- Product requests submitted by customers when a searched product is not in the catalog
CREATE TABLE IF NOT EXISTS public.product_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL CHECK (char_length(trim(product_name)) >= 2),
  pet_category TEXT,
  brand TEXT,
  weight_or_size TEXT,
  needed_frequency TEXT NOT NULL DEFAULT 'monthly' CHECK (needed_frequency IN ('weekly', 'monthly', 'occasionally', 'one_time')),
  details TEXT NOT NULL CHECK (char_length(trim(details)) >= 5),
  image_url TEXT,
  whatsapp_number TEXT,
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count >= 1),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'stocked', 'declined')),
  deletion_reason TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.product_requests ENABLE ROW LEVEL SECURITY;

-- Anyone (including guests) can submit a product request
DROP POLICY IF EXISTS "Anyone can submit product requests" ON public.product_requests;
CREATE POLICY "Anyone can submit product requests"
  ON public.product_requests
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    user_id IS NULL OR user_id = auth.uid()
  );

-- Authenticated users can view their own requests; admins/superadmins can view all
DROP POLICY IF EXISTS "Users and admins can view product requests" ON public.product_requests;
CREATE POLICY "Users and admins can view product requests"
  ON public.product_requests
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
    )
  );

-- Public-safe view for the Home & Requested Products pages (never exposes whatsapp_number or user_id)
CREATE OR REPLACE VIEW public.public_product_requests AS
SELECT
  id,
  product_name,
  pet_category,
  brand,
  weight_or_size,
  needed_frequency,
  details,
  image_url,
  request_count,
  status,
  (user_id IS NOT NULL AND user_id = auth.uid()) AS is_mine,
  created_at
FROM public.product_requests
WHERE deleted_at IS NULL
  AND status IN ('pending', 'reviewed', 'stocked');

GRANT SELECT ON public.public_product_requests TO anon, authenticated;

-- Authenticated-only RPC to increment/decrement requested quantity
CREATE OR REPLACE FUNCTION public.update_product_request_quantity(
  p_request_id UUID,
  p_delta INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to update requested quantity';
  END IF;

  IF p_delta NOT IN (-1, 1) THEN
    RAISE EXCEPTION 'Delta must be -1 or 1';
  END IF;

  UPDATE public.product_requests
  SET request_count = GREATEST(1, request_count + p_delta)
  WHERE id = p_request_id
    AND deleted_at IS NULL
  RETURNING request_count INTO v_next_count;

  IF v_next_count IS NULL THEN
    RAISE EXCEPTION 'Product request not found';
  END IF;

  RETURN v_next_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_product_request_quantity(UUID, INTEGER) TO authenticated;

-- Authenticated-only RPC for a customer to delete their own request with a reason
CREATE OR REPLACE FUNCTION public.delete_product_request(
  p_request_id UUID,
  p_reason TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete a product request';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 2 THEN
    RAISE EXCEPTION 'Please provide a reason for deleting this request';
  END IF;

  UPDATE public.product_requests
  SET deletion_reason = trim(p_reason),
      deleted_at = now()
  WHERE id = p_request_id
    AND user_id = auth.uid()
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product request not found or you do not have permission to delete it';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_product_request(UUID, TEXT) TO authenticated;
