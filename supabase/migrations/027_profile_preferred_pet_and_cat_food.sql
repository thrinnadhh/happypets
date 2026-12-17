-- supabase/migrations/027_profile_preferred_pet_and_cat_food.sql
-- Store customer's preferred pet on profiles and seed hero_cat with a transparent Cat Food pack

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_pet TEXT NOT NULL DEFAULT 'dog'
  CHECK (preferred_pet IN ('dog', 'cat', 'bird'));

UPDATE public.homepage_pet_spotlights
SET
  food_image_url = 'https://media.thehappypets.in/mascots/food-cat-pack.webp',
  food_image_key = 'mascots/food-cat-pack.webp',
  product_id = '382b4dff-6d58-4517-963d-1da506abf4e7',
  custom_link_url = '/category/cat',
  badge_label = 'Whiskas Cat Food',
  anchor_x = 76,
  anchor_y = 66,
  food_scale = 1.0,
  food_rotation = 6,
  is_active = true
WHERE slot_key = 'hero_cat';
