-- supabase/migrations/028_pos_billing_counter.sql
-- Internal Shop POS / Billing Counter with atomic online-offline stock synchronization

CREATE TABLE IF NOT EXISTS public.pos_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_number TEXT NOT NULL UNIQUE,
  shop_id UUID REFERENCES public.shops(id) ON DELETE SET NULL,
  cashier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  customer_phone TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card')),
  subtotal_inr NUMERIC(10,2) NOT NULL CHECK (subtotal_inr >= 0),
  discount_inr NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (discount_inr >= 0),
  total_inr NUMERIC(10,2) NOT NULL CHECK (total_inr >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pos_bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.pos_bills(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price_inr NUMERIC(10,2) NOT NULL CHECK (unit_price_inr >= 0),
  total_inr NUMERIC(10,2) NOT NULL CHECK (total_inr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_bills_created_at ON public.pos_bills (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_bill_items_bill_id ON public.pos_bill_items (bill_id);

ALTER TABLE public.pos_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_bill_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view pos bills" ON public.pos_bills;
CREATE POLICY "Admins can view pos bills"
  ON public.pos_bills FOR SELECT TO authenticated
  USING (public.is_approved_admin() OR public.is_superadmin());

DROP POLICY IF EXISTS "Admins can insert pos bills" ON public.pos_bills;
CREATE POLICY "Admins can insert pos bills"
  ON public.pos_bills FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_admin() OR public.is_superadmin());

DROP POLICY IF EXISTS "Admins can view pos bill items" ON public.pos_bill_items;
CREATE POLICY "Admins can view pos bill items"
  ON public.pos_bill_items FOR SELECT TO authenticated
  USING (public.is_approved_admin() OR public.is_superadmin());

DROP POLICY IF EXISTS "Admins can insert pos bill items" ON public.pos_bill_items;
CREATE POLICY "Admins can insert pos bill items"
  ON public.pos_bill_items FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_admin() OR public.is_superadmin());

-- Atomic POS checkout: creates bill, records items, deducts online/shop stock, updates sold_count/revenue
CREATE OR REPLACE FUNCTION public.create_pos_bill(
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_payment_method TEXT,
  p_discount_inr NUMERIC,
  p_notes TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_shop_id UUID;
  v_bill_id UUID := gen_random_uuid();
  v_bill_number TEXT;
  v_subtotal NUMERIC(10,2) := 0;
  v_discount NUMERIC(10,2) := GREATEST(COALESCE(p_discount_inr, 0), 0);
  v_total NUMERIC(10,2) := 0;
  v_item JSONB;
  v_product_id UUID;
  v_qty INT;
  v_prod RECORD;
  v_unit_price NUMERIC(10,2);
  v_line_total NUMERIC(10,2);
  v_has_shop_inv BOOLEAN;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_approved_admin() OR public.is_superadmin()) THEN
    RAISE EXCEPTION 'Only approved admins can create counter bills.';
  END IF;

  IF p_payment_method NOT IN ('cash', 'upi', 'card') THEN
    RAISE EXCEPTION 'Invalid POS payment method: %', p_payment_method;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one item is required to generate a bill.';
  END IF;

  SELECT id INTO v_shop_id
  FROM public.shops
  WHERE admin_id = v_uid
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_shop_id IS NULL THEN
    SELECT id INTO v_shop_id
    FROM public.shops
    WHERE status = 'active'
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  v_bill_number := 'POS-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(v_bill_id::text, '-', ''), 1, 5));

  -- Pre-calculate subtotal and validate items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (v_item->>'product_id')::UUID;
    v_qty := GREATEST((v_item->>'quantity')::INT, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be positive.';
    END IF;

    SELECT id, name, price_inr, COALESCE(discount, 0) AS discount, shop_id, stock_quantity
    INTO v_prod
    FROM public.products
    WHERE id = v_product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found.', v_product_id;
    END IF;

    v_unit_price := ROUND(v_prod.price_inr * (1 - LEAST(GREATEST(v_prod.discount, 0), 95) / 100.0), 2);
    v_line_total := ROUND(v_unit_price * v_qty, 2);
    v_subtotal := v_subtotal + v_line_total;
  END LOOP;

  v_discount := LEAST(v_discount, v_subtotal);
  v_total := GREATEST(v_subtotal - v_discount, 0);

  INSERT INTO public.pos_bills (
    id, bill_number, shop_id, cashier_id, customer_name, customer_phone,
    payment_method, subtotal_inr, discount_inr, total_inr, notes
  )
  VALUES (
    v_bill_id,
    v_bill_number,
    v_shop_id,
    v_uid,
    COALESCE(NULLIF(trim(p_customer_name), ''), 'Walk-in Customer'),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    p_payment_method,
    v_subtotal,
    v_discount,
    v_total,
    NULLIF(trim(COALESCE(p_notes, '')), '')
  );

  -- Deduct stock & insert line items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (v_item->>'product_id')::UUID;
    v_qty := (v_item->>'quantity')::INT;

    SELECT id, name, price_inr, COALESCE(discount, 0) AS discount, shop_id
    INTO v_prod
    FROM public.products
    WHERE id = v_product_id;

    v_unit_price := ROUND(v_prod.price_inr * (1 - LEAST(GREATEST(v_prod.discount, 0), 95) / 100.0), 2);
    v_line_total := ROUND(v_unit_price * v_qty, 2);

    SELECT EXISTS (
      SELECT 1 FROM public.product_shop_inventory
      WHERE product_id = v_product_id
        AND shop_id = COALESCE(v_shop_id, v_prod.shop_id)
        AND is_active = true
    ) INTO v_has_shop_inv;

    IF v_has_shop_inv THEN
      PERFORM public.decrement_product_shop_stock(v_product_id, COALESCE(v_shop_id, v_prod.shop_id), v_qty);
    ELSE
      PERFORM public.decrement_product_stock(v_product_id, v_qty);
    END IF;

    UPDATE public.products
    SET sold_count = COALESCE(sold_count, 0) + v_qty,
        revenue = COALESCE(revenue, 0) + v_line_total,
        updated_at = now()
    WHERE id = v_product_id;

    INSERT INTO public.pos_bill_items (
      bill_id, product_id, product_name, quantity, unit_price_inr, total_inr
    )
    VALUES (
      v_bill_id, v_product_id, v_prod.name, v_qty, v_unit_price, v_line_total
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_bill_id,
    'bill_number', v_bill_number,
    'subtotal_inr', v_subtotal,
    'discount_inr', v_discount,
    'total_inr', v_total,
    'created_at', now()
  );
END;
$$;

-- Direct online/offline stock sync helper for the billing counter
CREATE OR REPLACE FUNCTION public.set_product_online_stock(
  p_product_id UUID,
  p_new_quantity INT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_qty INT := GREATEST(COALESCE(p_new_quantity, 0), 0);
  v_shop_id UUID;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_approved_admin() OR public.is_superadmin()) THEN
    RAISE EXCEPTION 'Only approved admins can update product stock.';
  END IF;

  SELECT shop_id INTO v_shop_id
  FROM public.product_shop_inventory
  WHERE product_id = p_product_id AND is_active = true
  ORDER BY updated_at DESC
  LIMIT 1;

  IF v_shop_id IS NOT NULL THEN
    UPDATE public.product_shop_inventory
    SET stock_quantity = v_qty,
        updated_at = now()
    WHERE product_id = p_product_id AND shop_id = v_shop_id;
  END IF;

  UPDATE public.products
  SET stock_quantity = v_qty,
      updated_at = now()
  WHERE id = p_product_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product % not found.', p_product_id;
  END IF;

  RETURN v_qty;
END;
$$;
