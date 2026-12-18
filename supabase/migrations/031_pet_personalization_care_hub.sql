-- supabase/migrations/031_pet_personalization_care_hub.sql
-- Companies (brands), product priority rankings & personalization fields,
-- customer pet profiles, feeding guidelines, and pet health checker guides.

-- 1. Companies (Brands)
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  logo_key TEXT,
  description TEXT,
  supported_pet_types TEXT[] NOT NULL DEFAULT ARRAY['dog', 'cat']::TEXT[],
  priority_rank INTEGER NOT NULL DEFAULT 100,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_companies_active_priority
  ON public.companies (is_active, priority_rank, name);

-- 2. Extend products with company link, priority rank, and personalization metadata
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS priority_rank INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS target_pet_types TEXT[] NOT NULL DEFAULT ARRAY['dog']::TEXT[],
  ADD COLUMN IF NOT EXISTS target_life_stages TEXT[] NOT NULL DEFAULT ARRAY['all']::TEXT[],
  ADD COLUMN IF NOT EXISTS health_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS feeding_kcal_per_100g NUMERIC,
  ADD COLUMN IF NOT EXISTS feeding_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_products_company_priority_active
  ON public.products (company_id, priority_rank, is_active);

CREATE INDEX IF NOT EXISTS idx_products_target_pet_types_gin
  ON public.products USING GIN (target_pet_types);

CREATE INDEX IF NOT EXISTS idx_products_health_tags_gin
  ON public.products USING GIN (health_tags);

-- 3. Customer Pet Profiles
CREATE TABLE IF NOT EXISTS public.pet_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pet_name TEXT NOT NULL,
  pet_type TEXT NOT NULL CHECK (pet_type IN ('dog', 'cat', 'bird', 'rabbit', 'hamster')),
  breed TEXT,
  age_months INTEGER CHECK (age_months IS NULL OR age_months >= 0),
  life_stage TEXT NOT NULL DEFAULT 'adult' CHECK (life_stage IN ('puppy_kitten', 'adult', 'senior')),
  weight_kg NUMERIC CHECK (weight_kg IS NULL OR weight_kg > 0),
  activity_level TEXT NOT NULL DEFAULT 'moderate' CHECK (activity_level IN ('low', 'moderate', 'high')),
  health_concerns TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  avatar_url TEXT,
  is_active_profile BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pet_profiles_user_active
  ON public.pet_profiles (user_id, is_active_profile, updated_at DESC);

-- 4. Feeding Guidelines
CREATE TABLE IF NOT EXISTS public.feeding_guidelines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_type TEXT NOT NULL CHECK (pet_type IN ('dog', 'cat', 'bird', 'rabbit', 'hamster')),
  life_stage TEXT NOT NULL CHECK (life_stage IN ('puppy_kitten', 'adult', 'senior', 'all')),
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  min_weight_kg NUMERIC NOT NULL CHECK (min_weight_kg >= 0),
  max_weight_kg NUMERIC NOT NULL CHECK (max_weight_kg > min_weight_kg),
  daily_grams_min INTEGER NOT NULL CHECK (daily_grams_min >= 0),
  daily_grams_max INTEGER NOT NULL CHECK (daily_grams_max >= daily_grams_min),
  meals_per_day INTEGER NOT NULL CHECK (meals_per_day >= 1),
  hydration_ml_hint TEXT,
  notes TEXT,
  priority_rank INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feeding_guidelines_lookup
  ON public.feeding_guidelines (is_active, pet_type, life_stage, priority_rank);

-- 5. Pet Health Checker Guides
CREATE TABLE IF NOT EXISTS public.pet_health_guides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('fever', 'ticks_fleas', 'digestive', 'skin_coat', 'ears_eyes', 'dehydration', 'dental', 'other')),
  pet_types TEXT[] NOT NULL DEFAULT ARRAY['dog', 'cat']::TEXT[],
  severity_default TEXT NOT NULL DEFAULT 'monitor' CHECK (severity_default IN ('monitor', 'vet_soon', 'urgent_vet')),
  normal_baseline TEXT,
  how_to_check_steps JSONB NOT NULL DEFAULT '[]'::JSONB,
  symptom_checklist JSONB NOT NULL DEFAULT '[]'::JSONB,
  home_care_tips JSONB NOT NULL DEFAULT '[]'::JSONB,
  when_to_visit_vet JSONB NOT NULL DEFAULT '[]'::JSONB,
  recommended_health_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  priority_rank INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pet_health_guides_active_priority
  ON public.pet_health_guides (is_active, priority_rank, category);

-- updated_at trigger helper
CREATE OR REPLACE FUNCTION public.touch_care_hub_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_companies_updated_at ON public.companies;
CREATE TRIGGER trg_companies_updated_at
  BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.touch_care_hub_updated_at();

DROP TRIGGER IF EXISTS trg_pet_profiles_updated_at ON public.pet_profiles;
CREATE TRIGGER trg_pet_profiles_updated_at
  BEFORE UPDATE ON public.pet_profiles FOR EACH ROW EXECUTE FUNCTION public.touch_care_hub_updated_at();

DROP TRIGGER IF EXISTS trg_feeding_guidelines_updated_at ON public.feeding_guidelines;
CREATE TRIGGER trg_feeding_guidelines_updated_at
  BEFORE UPDATE ON public.feeding_guidelines FOR EACH ROW EXECUTE FUNCTION public.touch_care_hub_updated_at();

DROP TRIGGER IF EXISTS trg_pet_health_guides_updated_at ON public.pet_health_guides;
CREATE TRIGGER trg_pet_health_guides_updated_at
  BEFORE UPDATE ON public.pet_health_guides FOR EACH ROW EXECUTE FUNCTION public.touch_care_hub_updated_at();

-- Helper function for approved admin check
CREATE OR REPLACE FUNCTION public.is_approved_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('admin', 'superadmin')
      AND p.approved = true
  );
$$;

-- RLS Policies
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feeding_guidelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_health_guides ENABLE ROW LEVEL SECURITY;

-- companies RLS
DROP POLICY IF EXISTS "Public can view active companies" ON public.companies;
CREATE POLICY "Public can view active companies" ON public.companies FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS "Admins can view all companies" ON public.companies;
CREATE POLICY "Admins can view all companies" ON public.companies FOR SELECT TO authenticated USING (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can insert companies" ON public.companies;
CREATE POLICY "Admins can insert companies" ON public.companies FOR INSERT TO authenticated WITH CHECK (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can update companies" ON public.companies;
CREATE POLICY "Admins can update companies" ON public.companies FOR UPDATE TO authenticated USING (public.is_approved_admin()) WITH CHECK (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can delete companies" ON public.companies;
CREATE POLICY "Admins can delete companies" ON public.companies FOR DELETE TO authenticated USING (public.is_approved_admin());

-- pet_profiles RLS
DROP POLICY IF EXISTS "Users can view own pet profiles" ON public.pet_profiles;
CREATE POLICY "Users can view own pet profiles" ON public.pet_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can view all pet profiles" ON public.pet_profiles;
CREATE POLICY "Admins can view all pet profiles" ON public.pet_profiles FOR SELECT TO authenticated USING (public.is_approved_admin());
DROP POLICY IF EXISTS "Users can insert own pet profiles" ON public.pet_profiles;
CREATE POLICY "Users can insert own pet profiles" ON public.pet_profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own pet profiles" ON public.pet_profiles;
CREATE POLICY "Users can update own pet profiles" ON public.pet_profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own pet profiles" ON public.pet_profiles;
CREATE POLICY "Users can delete own pet profiles" ON public.pet_profiles FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- feeding_guidelines RLS
DROP POLICY IF EXISTS "Public can view active feeding guidelines" ON public.feeding_guidelines;
CREATE POLICY "Public can view active feeding guidelines" ON public.feeding_guidelines FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS "Admins can view all feeding guidelines" ON public.feeding_guidelines;
CREATE POLICY "Admins can view all feeding guidelines" ON public.feeding_guidelines FOR SELECT TO authenticated USING (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can insert feeding guidelines" ON public.feeding_guidelines;
CREATE POLICY "Admins can insert feeding guidelines" ON public.feeding_guidelines FOR INSERT TO authenticated WITH CHECK (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can update feeding guidelines" ON public.feeding_guidelines;
CREATE POLICY "Admins can update feeding guidelines" ON public.feeding_guidelines FOR UPDATE TO authenticated USING (public.is_approved_admin()) WITH CHECK (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can delete feeding guidelines" ON public.feeding_guidelines;
CREATE POLICY "Admins can delete feeding guidelines" ON public.feeding_guidelines FOR DELETE TO authenticated USING (public.is_approved_admin());

-- pet_health_guides RLS
DROP POLICY IF EXISTS "Public can view active pet health guides" ON public.pet_health_guides;
CREATE POLICY "Public can view active pet health guides" ON public.pet_health_guides FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS "Admins can view all pet health guides" ON public.pet_health_guides;
CREATE POLICY "Admins can view all pet health guides" ON public.pet_health_guides FOR SELECT TO authenticated USING (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can insert pet health guides" ON public.pet_health_guides;
CREATE POLICY "Admins can insert pet health guides" ON public.pet_health_guides FOR INSERT TO authenticated WITH CHECK (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can update pet health guides" ON public.pet_health_guides;
CREATE POLICY "Admins can update pet health guides" ON public.pet_health_guides FOR UPDATE TO authenticated USING (public.is_approved_admin()) WITH CHECK (public.is_approved_admin());
DROP POLICY IF EXISTS "Admins can delete pet health guides" ON public.pet_health_guides;
CREATE POLICY "Admins can delete pet health guides" ON public.pet_health_guides FOR DELETE TO authenticated USING (public.is_approved_admin());

-- 6. Backfill companies from existing real product brands
WITH brand_pets AS (
  SELECT
    TRIM(p.brand) AS brand_name,
    ARRAY_AGG(DISTINCT
      CASE LOWER(COALESCE(c.slug, c.name, 'dog'))
        WHEN 'dog' THEN 'dog'
        WHEN 'cat' THEN 'cat'
        WHEN 'birds' THEN 'bird'
        WHEN 'bird' THEN 'bird'
        WHEN 'rabbit' THEN 'rabbit'
        WHEN 'hamster' THEN 'hamster'
        ELSE 'dog'
      END
    ) AS pet_types
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id
  WHERE p.brand IS NOT NULL AND TRIM(p.brand) <> ''
  GROUP BY TRIM(p.brand)
)
INSERT INTO public.companies (name, slug, supported_pet_types, priority_rank, is_featured, is_active)
SELECT
  bp.brand_name,
  TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(bp.brand_name), '[^a-z0-9]+', '-', 'g')),
  bp.pet_types,
  CASE bp.brand_name
    WHEN 'Royal Canin' THEN 10
    WHEN 'Farmina' THEN 20
    WHEN 'Acana' THEN 25
    WHEN 'Drools' THEN 30
    WHEN 'Pedigree' THEN 40
    WHEN 'Whiskas' THEN 45
    WHEN 'Sheba' THEN 50
    WHEN 'Trixie' THEN 55
    WHEN 'Oxbow' THEN 60
    WHEN 'Versele-Laga' THEN 65
    WHEN 'Kaytee' THEN 70
    WHEN 'Vitapol' THEN 75
    WHEN 'Zupreem' THEN 80
    WHEN 'Himalaya' THEN 85
    ELSE 100
  END,
  bp.brand_name IN ('Royal Canin', 'Farmina', 'Acana', 'Drools', 'Pedigree', 'Whiskas', 'Trixie', 'Oxbow'),
  true
FROM brand_pets bp
ON CONFLICT (name) DO UPDATE SET
  supported_pet_types = EXCLUDED.supported_pet_types;

-- Link products.company_id and infer target_pet_types / target_life_stages / health_tags
UPDATE public.products p
SET
  company_id = co.id,
  target_pet_types = CASE LOWER(COALESCE((SELECT COALESCE(c.slug, c.name) FROM public.categories c WHERE c.id = p.category_id), 'dog'))
    WHEN 'dog' THEN ARRAY['dog']::TEXT[]
    WHEN 'cat' THEN ARRAY['cat']::TEXT[]
    WHEN 'birds' THEN ARRAY['bird']::TEXT[]
    WHEN 'bird' THEN ARRAY['bird']::TEXT[]
    WHEN 'rabbit' THEN ARRAY['rabbit']::TEXT[]
    WHEN 'hamster' THEN ARRAY['hamster']::TEXT[]
    WHEN 'treats' THEN ARRAY['dog', 'cat']::TEXT[]
    ELSE ARRAY['dog']::TEXT[]
  END,
  target_life_stages = CASE LOWER(COALESCE(p.life_stage, 'all'))
    WHEN 'puppy' THEN ARRAY['puppy_kitten']::TEXT[]
    WHEN 'kitten' THEN ARRAY['puppy_kitten']::TEXT[]
    WHEN 'young' THEN ARRAY['puppy_kitten']::TEXT[]
    WHEN 'adult' THEN ARRAY['adult']::TEXT[]
    WHEN 'senior' THEN ARRAY['senior']::TEXT[]
    ELSE ARRAY['all']::TEXT[]
  END,
  priority_rank = COALESCE(NULLIF(p.position, 0), 100),
  health_tags = ARRAY_REMOVE(ARRAY[
    CASE WHEN LOWER(p.name || ' ' || COALESCE(p.description, '')) ~ '(tick|flea|collar|spray|neem)' THEN 'tick_flea' END,
    CASE WHEN LOWER(p.name || ' ' || COALESCE(p.description, '')) ~ '(digest|stomach|gut|probiotic|fiber|hay|sensitive)' THEN 'sensitive_stomach' END,
    CASE WHEN LOWER(p.name || ' ' || COALESCE(p.description, '')) ~ '(skin|coat|omega|salmon|shampoo|groom)' THEN 'skin_coat' END,
    CASE WHEN LOWER(p.name || ' ' || COALESCE(p.description, '')) ~ '(immun|vitamin|mineral|calcium|health|care)' THEN 'immunity' END,
    CASE WHEN LOWER(p.name || ' ' || COALESCE(p.description, '')) ~ '(wet|gravy|broth|hydrat|water)' THEN 'hydration' END,
    CASE WHEN LOWER(p.name || ' ' || COALESCE(p.description, '')) ~ '(dental|chew|bone|teeth|plaque)' THEN 'dental' END,
    CASE WHEN LOWER(p.name || ' ' || COALESCE(p.description, '')) ~ '(weight|light|lean|diet)' THEN 'weight_care' END
  ], NULL)
FROM public.companies co
WHERE TRIM(p.brand) = co.name;

-- 7. Seed default feeding guidelines (idempotent via DELETE + INSERT for seed rows with NULL company/product only if empty)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.feeding_guidelines) THEN
    INSERT INTO public.feeding_guidelines
      (pet_type, life_stage, min_weight_kg, max_weight_kg, daily_grams_min, daily_grams_max, meals_per_day, hydration_ml_hint, notes, priority_rank)
    VALUES
      -- Dogs (Puppy)
      ('dog', 'puppy_kitten', 0, 5, 65, 115, 4, '300–450 ml/day fresh water', 'Split into 4 small warm-soaked meals for easy digestion.', 10),
      ('dog', 'puppy_kitten', 5, 12, 115, 220, 3, '500–850 ml/day fresh water', 'Monitor steady weekly growth; avoid overfeeding.', 20),
      ('dog', 'puppy_kitten', 12, 25, 220, 380, 3, '850–1500 ml/day fresh water', 'Support joint development with balanced calcium/phosphorus.', 30),
      ('dog', 'puppy_kitten', 25, 60, 380, 620, 3, '1500–2800 ml/day fresh water', 'Use large-breed puppy formula to pace bone growth.', 40),
      -- Dogs (Adult)
      ('dog', 'adult', 0, 5, 45, 95, 2, '250–400 ml/day fresh water', 'Toy/small breeds need calorie-dense kibble.', 10),
      ('dog', 'adult', 5, 12, 95, 185, 2, '450–750 ml/day fresh water', 'Adjust ±10% based on daily walk duration.', 20),
      ('dog', 'adult', 12, 25, 185, 320, 2, '800–1400 ml/day fresh water', 'Measure portions rather than free-feeding.', 30),
      ('dog', 'adult', 25, 40, 320, 480, 2, '1400–2200 ml/day fresh water', 'Consider elevated bowls for deep-chested breeds.', 40),
      ('dog', 'adult', 40, 80, 480, 720, 2, '2200–3500 ml/day fresh water', 'Rest 45 mins after meals to reduce bloat risk.', 50),
      -- Dogs (Senior)
      ('dog', 'senior', 0, 12, 40, 155, 2, '350–700 ml/day fresh water', 'Choose lower-calorie, joint-support formulas.', 10),
      ('dog', 'senior', 12, 30, 155, 310, 2, '750–1600 ml/day fresh water', 'Soak kibble slightly if teeth are sensitive.', 20),
      ('dog', 'senior', 30, 80, 310, 560, 2, '1600–3000 ml/day fresh water', 'Regular vet weight checks every 6 months.', 30),
      -- Cats (Kitten)
      ('cat', 'puppy_kitten', 0, 2, 25, 50, 4, '100–150 ml/day (more with dry food)', 'Kittens need frequent energy-rich meals.', 10),
      ('cat', 'puppy_kitten', 2, 5, 50, 80, 3, '150–250 ml/day', 'Mix wet gravy daily for urinary hydration.', 20),
      -- Cats (Adult)
      ('cat', 'adult', 0, 3.5, 35, 50, 2, '160–210 ml/day (incl. wet food)', 'Ideal for smaller indoor cats.', 10),
      ('cat', 'adult', 3.5, 5.5, 50, 70, 2, '210–280 ml/day (incl. wet food)', 'Keep water fountain away from litter box.', 20),
      ('cat', 'adult', 5.5, 10, 70, 95, 2, '280–400 ml/day', 'Monitor neutered cats for indoor weight gain.', 30),
      -- Cats (Senior)
      ('cat', 'senior', 0, 4.5, 35, 55, 3, '200–300 ml/day', 'Prioritize wet/gravy food to support kidney health.', 10),
      ('cat', 'senior', 4.5, 10, 55, 80, 3, '280–400 ml/day', 'Smaller frequent meals aid digestion.', 20),
      -- Rabbits
      ('rabbit', 'puppy_kitten', 0, 1.5, 25, 50, 2, '100–200 ml/day bowl or bottle', 'Plus unlimited alfalfa/timothy hay & leafy greens.', 10),
      ('rabbit', 'adult', 0, 2, 25, 40, 2, '120–250 ml/day fresh water', '80% of diet should be fresh timothy hay; pellets are a measured supplement.', 10),
      ('rabbit', 'adult', 2, 5, 40, 75, 2, '250–450 ml/day fresh water', 'Offer 1–2 cups of fresh leafy veggies daily alongside unlimited hay.', 20),
      ('rabbit', 'senior', 0, 5, 25, 60, 2, '200–400 ml/day fresh water', 'Limit high-calcium treats; maintain continuous hay access.', 10),
      -- Birds
      ('bird', 'all', 0, 0.1, 5, 12, 2, '20–40 ml/day changed daily', 'Small parakeets/budgies/finches: pair pellets with fresh greens.', 10),
      ('bird', 'all', 0.1, 0.4, 15, 35, 2, '40–90 ml/day changed daily', 'Cockatiels/conures/lovebirds: remove uneaten wet fruit after 4 hrs.', 20),
      ('bird', 'all', 0.4, 2.0, 35, 80, 2, '90–200 ml/day changed daily', 'Large parrots/macaws: balanced formulated pellets + nuts as treats.', 30),
      -- Hamsters
      ('hamster', 'all', 0, 0.08, 6, 10, 1, '10–20 ml/day fresh bottle water', 'Dwarf hamsters: scatter-feed dry mix in the evening.', 10),
      ('hamster', 'all', 0.08, 0.3, 10, 15, 1, '15–30 ml/day fresh bottle water', 'Syrian hamsters: avoid sugary treats and refresh fresh veg bites.', 20);
  END IF;
END $$;

-- 8. Seed thorough baseline Pet Health Checker Guides
INSERT INTO public.pet_health_guides
  (slug, title, category, pet_types, severity_default, normal_baseline, how_to_check_steps, symptom_checklist, home_care_tips, when_to_visit_vet, recommended_health_tags, priority_rank)
VALUES
  (
    'fever-check',
    'Fever Check & Temperature Findings',
    'fever',
    ARRAY['dog', 'cat', 'rabbit', 'hamster', 'bird']::TEXT[],
    'monitor',
    'Dog & Cat normal: 101.0°F–102.5°F (38.3°C–39.2°C) · Rabbit: 101.3°F–104.0°F (38.5°C–40.0°C) · Caution: ≥103.0°F · Urgent Vet: ≥103.5°F (39.7°C) or <99.0°F (37.2°C)',
    '["Do NOT rely on a warm/dry nose or warm ears alone — these fluctuate naturally with sleep and weather.","Use a clean digital rectal thermometer lubricated with petroleum jelly (never use glass/mercury thermometers).","Keep your pet calm, have a second person gently hold them, and read temperature once the beep sounds.","Check gums (should be moist pink, not pale/white/yellow) and hydration by gently lifting skin between the shoulder blades."]'::JSONB,
    '[
      {"id":"warm_ears","label":"Warm ears, paws, or nose","weight":1,"is_red_flag":false},
      {"id":"mild_lethargy","label":"Quieter or sleepier than usual","weight":2,"is_red_flag":false},
      {"id":"reduced_appetite","label":"Skipping a meal or eating less","weight":2,"is_red_flag":false},
      {"id":"shivering","label":"Shivering, trembling, or panting at rest","weight":3,"is_red_flag":true},
      {"id":"refusing_water","label":"Refusing water for 8+ hours","weight":4,"is_red_flag":true},
      {"id":"pale_gums","label":"Pale, white, blue, or yellow gums","weight":5,"is_red_flag":true},
      {"id":"temp_high","label":"Digital reading ≥ 103.5°F (39.7°C) or < 99°F","weight":5,"is_red_flag":true}
    ]'::JSONB,
    '["Move your pet to a cool, quiet, shaded room with good airflow.","Offer small sips of fresh room-temperature water regularly (never force water into the mouth).","Apply a cool (not ice-cold) damp towel briefly to paws and belly if overheating.","NEVER give human fever medicines like paracetamol, ibuprofen, or aspirin — they can be fatal to pets."]'::JSONB,
    '["Temperature ≥ 103.5°F (39.7°C) or below 99.0°F (37.2°C).","Fever persists longer than 24 hours even if mild.","Pale gums, collapse, seizures, repeated vomiting, or refusal to drink.","Puppies, kittens, senior pets, or pets with recent tick bites."]'::JSONB,
    ARRAY['hydration', 'immunity']::TEXT[],
    10
  ),
  (
    'ticks-and-fleas',
    'Ticks & Fleas Inspection',
    'ticks_fleas',
    ARRAY['dog', 'cat', 'rabbit']::TEXT[],
    'monitor',
    'Skin should be clean, smooth, and free of black pepper-like flea dirt or attached brown/grey bumps.',
    '["Part fur down to the skin inside and behind BOTH ears — ticks hide in warm ear flaps.","Check carefully between toes, around paw pads, and under the nails.","Slide fingers firmly beneath the collar and along the neck, jaw, and chin.","Inspect armpits, groin, belly folds, and right at the base of the tail.","Brush fur over a damp white tissue — black specks that turn reddish-brown indicate flea dirt."]'::JSONB,
    '[
      {"id":"scratching_biting","label":"Frequent scratching or nibbling at fur","weight":1,"is_red_flag":false},
      {"id":"flea_dirt","label":"Black pepper-like specks (flea dirt) on skin/bedding","weight":2,"is_red_flag":false},
      {"id":"tick_found","label":"Visible tick attached to skin","weight":2,"is_red_flag":false},
      {"id":"multiple_ticks","label":"Multiple ticks or heavy infestation","weight":3,"is_red_flag":true},
      {"id":"pale_gums_tick","label":"Pale gums, sudden weakness, or dark/reddish urine","weight":5,"is_red_flag":true},
      {"id":"fever_after_tick","label":"Fever, shivering, or loss of appetite after tick bite","weight":5,"is_red_flag":true}
    ]'::JSONB,
    '["Use fine-tipped tweezers or a tick hook: grasp close to the skin and pull straight upward with steady pressure — do NOT twist or squeeze the tick body.","Clean the bite area with pet-safe antiseptic and wash your hands thoroughly.","Wash bedding, blankets, and sofa throws in hot water and vacuum floor edges.","Use species-appropriate vet-approved tick/flea preventatives (NEVER apply dog permethrin products to cats)."]'::JSONB,
    '["Pale gums, extreme lethargy, or loss of appetite within 2–3 weeks of a tick bite (possible tick fever).","Dark brown/red urine, nosebleeds, or sudden bruising.","Tick mouthparts break deeply into skin with swelling/pus.","Severe allergic reaction, hives, or breathing difficulty."]'::JSONB,
    ARRAY['tick_flea', 'skin_coat']::TEXT[],
    20
  ),
  (
    'digestive-upset',
    'Vomiting & Loose Stools / Digestive Upset',
    'digestive',
    ARRAY['dog', 'cat', 'rabbit', 'hamster']::TEXT[],
    'monitor',
    'Normal stools are firm, formed, and easy to pick up; normal appetite returns within 12 hours.',
    '["Note how many times vomiting or loose stool happened in the last 24 hours.","Check stool/vomit color for blood (bright red or black/tarry), foam, or swallowed foreign objects.","Check hydration: gums should feel slick/wet, not tacky or dry.","Review any sudden diet change, table scraps, spoiled food, or chewed toys in the last 48 hours."]'::JSONB,
    '[
      {"id":"single_vomit","label":"Single episode of vomiting, still bright & alert","weight":1,"is_red_flag":false},
      {"id":"soft_stool","label":"Mildly soft stool after a food change","weight":1,"is_red_flag":false},
      {"id":"repeated_vomit","label":"Repeated vomiting (3+ times in 12 hrs)","weight":4,"is_red_flag":true},
      {"id":"blood_in_stool","label":"Blood in stool or black tarry stool","weight":5,"is_red_flag":true},
      {"id":"bloated_belly","label":"Swollen, hard, painful belly or dry heaving","weight":5,"is_red_flag":true},
      {"id":"rabbit_no_poop","label":"Rabbit/guinea pig stopped eating or pooping for 8+ hrs","weight":5,"is_red_flag":true}
    ]'::JSONB,
    '["Offer small, frequent sips of fresh water or vet-recommended oral electrolytes.","For healthy adult dogs, a short bland meal (plain boiled chicken & rice, no oil/spices) may soothe mild upset.","Transition back to regular food gradually over 5–7 days.","Keep litter box/yard clean and wash bowls thoroughly."]'::JSONB,
    '["Any blood in vomit/stool, black tarry stools, or non-stop retching.","Repeated vomiting or diarrhea lasting more than 24 hours.","Puppies, kittens, or small pets (rabbits/hamsters stop eating = GI stasis emergency).","Suspected toxin, human medicine, chocolate, grapes, or foreign object ingestion."]'::JSONB,
    ARRAY['sensitive_stomach', 'hydration']::TEXT[],
    30
  ),
  (
    'skin-coat-itching',
    'Skin Itching, Hair Loss & Hot Spots',
    'skin_coat',
    ARRAY['dog', 'cat', 'rabbit', 'hamster']::TEXT[],
    'monitor',
    'Healthy skin is pale pink/pigmented without redness, flakes, oozing scabs, or strong odor.',
    '["Check belly, inner thighs, base of tail, paws, and neck folds in bright light.","Look for circular red scaly patches, moist raw hot spots, or greasy flakes.","Check for fleas/ticks or recent shampoo, detergent, or pollen exposure."]'::JSONB,
    '[
      {"id":"occasional_itch","label":"Mild scratching or dry dandruff flakes","weight":1,"is_red_flag":false},
      {"id":"red_patches","label":"Red patches, mild rash, or localized hair thinning","weight":2,"is_red_flag":false},
      {"id":"oozing_hotspot","label":"Moist, oozing, painful hot spot or foul odor","weight":4,"is_red_flag":true},
      {"id":"facial_swelling","label":"Sudden facial swelling, hives, or lip swelling","weight":5,"is_red_flag":true},
      {"id":"spreading_sores","label":"Rapidly spreading scabs or open bleeding sores","weight":4,"is_red_flag":true}
    ]'::JSONB,
    '["Keep the area dry and prevent constant licking with a soft recovery cone if needed.","Brush coat gently to remove dead hair and trapped moisture.","Use mild, pet-specific oatmeal or soothing shampoos (never human shampoos).","Support the skin barrier with balanced omega-3/6 nutrition."]'::JSONB,
    '["Sudden hives, puffy face/eyes, or breathing trouble (acute allergy emergency).","Oozing, warm, foul-smelling sores or bleeding patches.","Severe itching keeping your pet awake or causing rapid hair loss."]'::JSONB,
    ARRAY['skin_coat', 'tick_flea']::TEXT[],
    40
  ),
  (
    'ears-eyes-care',
    'Ear Scratching, Odor & Eye Discharge',
    'ears_eyes',
    ARRAY['dog', 'cat', 'rabbit']::TEXT[],
    'vet_soon',
    'Ears should be light pink, dry, and odor-free. Eyes should be clear, bright, and evenly open.',
    '["Smell the ear opening gently — sweet/musty/foul odor often signals yeast or bacterial infection.","Look inside for dark waxy buildup, redness, or swelling (never push cotton buds deep).","Inspect both eyes for squinting, cloudiness, redness, or thick yellow/green discharge."]'::JSONB,
    '[
      {"id":"head_shaking","label":"Shaking head or pawing at one ear","weight":2,"is_red_flag":false},
      {"id":"ear_odor","label":"Strong odor or dark wax inside ear","weight":3,"is_red_flag":false},
      {"id":"clear_tearing","label":"Mild clear watery tearing","weight":1,"is_red_flag":false},
      {"id":"thick_eye_discharge","label":"Thick yellow/green discharge or squinting eye","weight":4,"is_red_flag":true},
      {"id":"head_tilt_balance","label":"Head tilt, circling, or loss of balance","weight":5,"is_red_flag":true}
    ]'::JSONB,
    '["Wipe only the outer visible ear flap with a clean, soft cloth dampened with vet-approved ear cleanser.","Gently clear dried tear crusts around eyes using a sterile saline-soaked cotton pad (one pad per eye).","Dry ears thoroughly after baths or rainy walks."]'::JSONB,
    '["Squinting, pawing at an eye, bluish cloudiness, or sudden redness.","Head tilt, spinning, or trouble walking straight.","Swollen balloon-like ear flap (aural hematoma).","Thick yellow/green discharge from eyes or ears."]'::JSONB,
    ARRAY['immunity', 'skin_coat']::TEXT[],
    50
  ),
  (
    'dehydration-lethargy',
    'Dehydration, Heat Stress & Low Energy',
    'dehydration',
    ARRAY['dog', 'cat', 'rabbit', 'bird', 'hamster']::TEXT[],
    'monitor',
    'Well-hydrated pets have moist slick gums and skin between the shoulders snaps back within 1 second.',
    '["Gently pinch a small tent of skin between the shoulder blades and release — slow return (>2 sec) suggests dehydration.","Touch gums lightly: healthy gums feel slick and wet, not sticky or dry.","Count resting breathing rate while calm (Dog: ~15–30 breaths/min; Cat: ~20–30 breaths/min)."]'::JSONB,
    '[
      {"id":"sticky_gums","label":"Slightly dry or sticky gums","weight":2,"is_red_flag":false},
      {"id":"low_energy","label":"Noticeably low energy after heat/play","weight":2,"is_red_flag":false},
      {"id":"slow_skin_tent","label":"Skin tent returns slowly (>2 seconds)","weight":4,"is_red_flag":true},
      {"id":"heavy_panting","label":"Frantic heavy panting, drooling, or dark red gums","weight":5,"is_red_flag":true},
      {"id":"collapse_wobble","label":"Wobbly walking, confusion, or collapse","weight":5,"is_red_flag":true}
    ]'::JSONB,
    '["Offer fresh cool water in a shallow bowl or add water/broth to wet food.","Keep your pet in a cool, ventilated space away from midday heat.","Use wet/gravy meals regularly for cats and senior pets who drink less."]'::JSONB,
    '["Slow skin tent (>2s) combined with refusal to drink.","Heavy continuous panting, brick-red gums, or collapse (heatstroke emergency).","Sunken eyes or extreme weakness in any age or species."]'::JSONB,
    ARRAY['hydration', 'immunity']::TEXT[],
    60
  )
ON CONFLICT (slug) DO NOTHING;
