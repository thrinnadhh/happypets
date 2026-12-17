-- supabase/migrations/026_seed_default_pet_foods.sql
-- Seed compact R2 brand food packs for the active hero pets and hide unfinished slots

UPDATE public.homepage_pet_spotlights
SET
  food_image_url = 'https://media.thehappypets.in/mascots/food-dog-pack.webp',
  food_image_key = 'mascots/food-dog-pack.webp',
  product_id = '7c69fe3f-b064-4e3d-97db-65ead2d67779',
  custom_link_url = '/category/dog',
  badge_label = 'Royal Canin Puppy',
  anchor_x = 76,
  anchor_y = 48,
  food_scale = 1.0,
  food_rotation = -8,
  is_active = true
WHERE slot_key = 'hero_dog';

UPDATE public.homepage_pet_spotlights
SET
  food_image_url = 'https://media.thehappypets.in/mascots/food-dog-treats.webp',
  food_image_key = 'mascots/food-dog-treats.webp',
  product_id = '2883825b-139b-4304-9b36-745f7e027037',
  custom_link_url = '/category/treats',
  badge_label = 'Crunchy Dog Treats',
  anchor_x = 20,
  anchor_y = 54,
  food_scale = 0.95,
  food_rotation = -6,
  is_active = true
WHERE slot_key = 'hero_corgi';

UPDATE public.homepage_pet_spotlights
SET
  food_image_url = 'https://media.thehappypets.in/mascots/food-bird-seed.webp',
  food_image_key = 'mascots/food-bird-seed.webp',
  product_id = 'd9e490c6-6ef2-4bd9-8a85-572b4ab6bb75',
  custom_link_url = '/category/birds',
  badge_label = 'Budgie Seed Mix',
  anchor_x = 46,
  anchor_y = 82,
  food_scale = 0.95,
  food_rotation = 4,
  is_active = true
WHERE slot_key = 'hero_bird';

UPDATE public.homepage_pet_spotlights
SET is_active = false
WHERE slot_key IN ('hero_cat', 'section_rabbit', 'section_hamster');
