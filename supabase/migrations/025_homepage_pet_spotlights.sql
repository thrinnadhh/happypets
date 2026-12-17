-- supabase/migrations/025_homepage_pet_spotlights.sql
-- Admin-managed, mouth-anchored pet & brand food showcase slots on the homepage

CREATE TABLE IF NOT EXISTS public.homepage_pet_spotlights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_key TEXT NOT NULL UNIQUE,
  pet_name TEXT NOT NULL,
  pet_type TEXT NOT NULL CHECK (pet_type IN ('dog', 'cat', 'bird', 'rabbit', 'hamster')),
  mascot_image_url TEXT NOT NULL,
  food_image_url TEXT,
  food_image_key TEXT,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  custom_link_url TEXT,
  badge_label TEXT,
  anchor_x NUMERIC NOT NULL DEFAULT 50 CHECK (anchor_x >= 0 AND anchor_x <= 100),
  anchor_y NUMERIC NOT NULL DEFAULT 50 CHECK (anchor_y >= 0 AND anchor_y <= 100),
  food_scale NUMERIC NOT NULL DEFAULT 1.0 CHECK (food_scale >= 0.6 AND food_scale <= 1.4),
  food_rotation NUMERIC NOT NULL DEFAULT 0 CHECK (food_rotation >= -35 AND food_rotation <= 35),
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_homepage_pet_spotlights_active
  ON public.homepage_pet_spotlights (is_active, slot_key);

CREATE OR REPLACE FUNCTION public.touch_homepage_pet_spotlights_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_homepage_pet_spotlights_updated_at ON public.homepage_pet_spotlights;
CREATE TRIGGER trg_homepage_pet_spotlights_updated_at
  BEFORE UPDATE ON public.homepage_pet_spotlights
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_homepage_pet_spotlights_updated_at();

ALTER TABLE public.homepage_pet_spotlights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active pet spotlights" ON public.homepage_pet_spotlights;
CREATE POLICY "Public can view active pet spotlights"
  ON public.homepage_pet_spotlights
  FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS "Admins can view all pet spotlights" ON public.homepage_pet_spotlights;
CREATE POLICY "Admins can view all pet spotlights"
  ON public.homepage_pet_spotlights
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
        AND p.approved = true
    )
  );

DROP POLICY IF EXISTS "Admins can insert pet spotlights" ON public.homepage_pet_spotlights;
CREATE POLICY "Admins can insert pet spotlights"
  ON public.homepage_pet_spotlights
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
        AND p.approved = true
    )
  );

DROP POLICY IF EXISTS "Admins can update pet spotlights" ON public.homepage_pet_spotlights;
CREATE POLICY "Admins can update pet spotlights"
  ON public.homepage_pet_spotlights
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
        AND p.approved = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
        AND p.approved = true
    )
  );

DROP POLICY IF EXISTS "Admins can delete pet spotlights" ON public.homepage_pet_spotlights;
CREATE POLICY "Admins can delete pet spotlights"
  ON public.homepage_pet_spotlights
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
        AND p.approved = true
    )
  );

INSERT INTO public.homepage_pet_spotlights (
  slot_key, pet_name, pet_type, mascot_image_url, anchor_x, anchor_y, food_scale, food_rotation, is_active
)
VALUES
  ('hero_dog', 'Golden Retriever', 'dog', 'https://media.thehappypets.in/mascots/dog-golden.webp', 72, 44, 1.0, -8, true),
  ('hero_cat', 'Orange Tabby', 'cat', 'https://media.thehappypets.in/mascots/cat-tabby.webp', 78, 68, 0.95, 6, true),
  ('hero_bird', 'Yellow Parakeet', 'bird', 'https://media.thehappypets.in/mascots/bird-parakeet.webp', 46, 80, 0.95, 4, true),
  ('hero_corgi', 'Happy Corgi', 'dog', 'https://media.thehappypets.in/mascots/dog-corgi.webp', 24, 52, 0.95, -6, true),
  ('section_rabbit', 'Fluffy Bunny', 'rabbit', 'https://media.thehappypets.in/mascots/rabbit-bunny.webp', 50, 66, 0.9, 0, true),
  ('section_hamster', 'Cheeky Hamster', 'hamster', 'https://media.thehappypets.in/mascots/small-hamster.webp', 50, 70, 0.9, 0, true)
ON CONFLICT (slot_key) DO NOTHING;
