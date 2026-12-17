-- Add 'Treats' category and allow 'Treats' in products.display_section

INSERT INTO public.categories (name, slug, pet_type, sort_order)
VALUES ('Treats', 'treats', 'all', 7)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    pet_type = EXCLUDED.pet_type,
    sort_order = EXCLUDED.sort_order;

DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  SELECT con.conname
  INTO v_constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'products'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%display_section%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.products DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.products
  ADD CONSTRAINT products_display_section_check
  CHECK (display_section IN ('Home', 'Dog', 'Cat', 'Fish', 'Hamster', 'Rabbit', 'Birds', 'Treats'));
