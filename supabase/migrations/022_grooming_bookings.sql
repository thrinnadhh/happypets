-- Pet Grooming services & customer bookings (Appointments remain a future feature)
CREATE TABLE IF NOT EXISTS public.grooming_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  pet_types TEXT[] NOT NULL DEFAULT '{Dog,Cat}',
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  price_inr NUMERIC(10,2) NOT NULL CHECK (price_inr >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.grooming_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  service_id UUID NOT NULL REFERENCES public.grooming_services(id) ON DELETE RESTRICT,
  pet_name TEXT NOT NULL CHECK (char_length(trim(pet_name)) >= 1),
  pet_type TEXT NOT NULL CHECK (pet_type IN ('Dog', 'Cat', 'Rabbit', 'Other')),
  preferred_date DATE NOT NULL,
  preferred_slot TEXT NOT NULL,
  whatsapp_number TEXT NOT NULL CHECK (char_length(trim(whatsapp_number)) >= 10),
  address TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.grooming_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grooming_bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active grooming services" ON public.grooming_services;
CREATE POLICY "Public can view active grooming services"
  ON public.grooming_services
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Admins can manage grooming services" ON public.grooming_services;
CREATE POLICY "Admins can manage grooming services"
  ON public.grooming_services
  FOR ALL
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

DROP POLICY IF EXISTS "Anyone can create grooming bookings" ON public.grooming_bookings;
CREATE POLICY "Anyone can create grooming bookings"
  ON public.grooming_bookings
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "Users and admins can view grooming bookings" ON public.grooming_bookings;
CREATE POLICY "Users and admins can view grooming bookings"
  ON public.grooming_bookings
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
        AND p.approved = true
    )
  );

INSERT INTO public.grooming_services (name, slug, description, pet_types, duration_minutes, price_inr, sort_order)
VALUES
  (
    'Full Bath & Brush',
    'full-bath-brush',
    'Warm herbal shampoo wash, blow-dry, gentle brushing, and coat conditioning.',
    ARRAY['Dog', 'Cat', 'Rabbit'],
    45,
    699,
    1
  ),
  (
    'Full Grooming & Styling',
    'full-grooming-styling',
    'Bath, breed-appropriate haircut, sanitary trim, nail clip, and ear cleaning.',
    ARRAY['Dog', 'Cat'],
    90,
    1299,
    2
  ),
  (
    'Nail Trim & Ear Cleaning',
    'nail-trim-ear-cleaning',
    'Quick stress-free paw pad trim, nail clipping, and gentle ear hygiene care.',
    ARRAY['Dog', 'Cat', 'Rabbit'],
    25,
    349,
    3
  ),
  (
    'De-Shedding & Tick Spa',
    'deshedding-tick-spa',
    'Deep undercoat deshedding treatment with soothing anti-tick herbal rinse.',
    ARRAY['Dog', 'Cat'],
    75,
    999,
    4
  )
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    pet_types = EXCLUDED.pet_types,
    duration_minutes = EXCLUDED.duration_minutes,
    price_inr = EXCLUDED.price_inr,
    sort_order = EXCLUDED.sort_order;
