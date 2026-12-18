-- LOCAL DEVELOPMENT SEED DATA ONLY.
-- NEVER execute this file against production D1 databases.
-- Deterministic fixtures aligned with Document 07 §2 (guest, 2 members, 1 suspended member, 1 admin).

PRAGMA foreign_keys = ON;

-- Better Auth users (synthetic local identities)
INSERT OR IGNORE INTO `user` (`id`, `name`, `email`, `email_verified`, `image`) VALUES
  ('user-admin-1', 'OpenRecipe Admin', 'admin@example.local', 1, NULL),
  ('user-member-1', 'Sarah Lim', 'sarah@example.local', 1, NULL),
  ('user-member-2', 'Daniel Tan', 'daniel@example.local', 1, NULL),
  ('user-suspended-1', 'Suspended Tester', 'suspended@example.local', 1, NULL);

-- Application profiles
INSERT OR IGNORE INTO `profiles` (`user_id`, `username`, `display_name`, `bio`, `role`, `status`) VALUES
  ('user-admin-1', 'openrecipe_admin', 'OpenRecipe Admin', 'Community moderator.', 'admin', 'active'),
  ('user-member-1', 'sarahskitchen', 'Sarah''s Kitchen', 'Home cook preserving Malaysian and Sabah family dishes.', 'member', 'active'),
  ('user-member-2', 'danielcooks', 'Daniel Cooks', 'Quick weeknight meals for students and busy cooks.', 'member', 'active'),
  ('user-suspended-1', 'suspended_user', 'Suspended Account', NULL, 'member', 'suspended');

-- Categories
INSERT OR IGNORE INTO `categories` (`id`, `name`, `slug`, `type`, `description`, `is_active`) VALUES
  ('cat-meal-breakfast', 'Breakfast', 'breakfast', 'meal', 'Morning dishes and light starts.', 1),
  ('cat-meal-everyday', 'Everyday Meals', 'everyday-meals', 'meal', 'Practical home cooking for any day of the week.', 1),
  ('cat-meal-desserts', 'Desserts', 'desserts', 'meal', 'Sweet treats and traditional kuih.', 1),
  ('cat-cuisine-malaysian', 'Malaysian', 'malaysian', 'cuisine', 'Classic dishes from across Malaysia.', 1),
  ('cat-cuisine-sabah', 'Sabah Traditional', 'sabah-traditional', 'cuisine', 'Heritage recipes from Sabah and Borneo.', 1),
  ('cat-diet-vegetarian', 'Vegetarian', 'vegetarian', 'diet', 'Meat-free recipes.', 1),
  ('cat-tag-quick', 'Quick Meals', 'quick-meals', 'tag', 'Ready in 30 minutes or less.', 1);

-- Canonical ingredients
INSERT OR IGNORE INTO `ingredients` (`id`, `name`, `normalized_name`) VALUES
  ('ing-chicken', 'Chicken', 'chicken'),
  ('ing-sweet-soy', 'Sweet Soy Sauce', 'sweet soy sauce'),
  ('ing-garlic', 'Garlic', 'garlic'),
  ('ing-onion', 'Onion', 'onion'),
  ('ing-mackerel', 'Fresh Mackerel', 'fresh mackerel'),
  ('ing-lime-juice', 'Lime Juice', 'lime juice'),
  ('ing-ginger', 'Ginger', 'ginger'),
  ('ing-shallot', 'Shallot', 'shallot'),
  ('ing-bird-eye-chili', 'Bird''s Eye Chili', 'birds eye chili');

-- Recipes (2 published, 1 draft, 1 hidden)
INSERT OR IGNORE INTO `recipes` (
  `id`, `author_id`, `title`, `slug`, `description`,
  `prep_time`, `cook_time`, `servings`, `difficulty`, `language`, `origin`,
  `status`, `published_at`, `version`
) VALUES
  (
    'rec-ayam-masak-kicap', 'user-member-1', 'Ayam Masak Kicap', 'ayam-masak-kicap',
    'Comforting Malaysian sweet soy braised chicken with aromatic garlic and onion.',
    10, 20, 2, 'easy', 'en', 'Malaysia',
    'published', 1765324800, 1
  ),
  (
    'rec-traditional-hinava', 'user-member-1', 'Traditional Hinava', 'traditional-hinava',
    'Kadazan-Dusun cured fish salad with lime juice, ginger, shallots, and chili.',
    20, 0, 4, 'medium', 'en', 'Sabah, Malaysia',
    'published', 1765328400, 1
  ),
  (
    'rec-draft-sambal', 'user-member-1', 'Grandma''s Sambal (Draft)', 'grandmas-sambal-draft',
    'Work in progress family sambal recipe.',
    15, 25, 4, 'medium', 'en', 'Malaysia',
    'draft', NULL, 1
  ),
  (
    'rec-hidden-sample', 'user-member-2', 'Hidden Moderation Sample', 'hidden-moderation-sample',
    'Sample recipe hidden by a moderator for visibility testing.',
    5, 10, 2, 'easy', 'en', NULL,
    'hidden', 1765320000, 1
  );

-- Recipe ingredients
INSERT OR IGNORE INTO `recipe_ingredients` (`id`, `recipe_id`, `ingredient_id`, `quantity`, `unit`, `quantity_text`, `notes`, `is_optional`, `sort_order`) VALUES
  ('ri-1', 'rec-ayam-masak-kicap', 'ing-chicken', 300, 'g', NULL, 'cut into bite-sized pieces', 0, 0),
  ('ri-2', 'rec-ayam-masak-kicap', 'ing-sweet-soy', 3, 'tbsp', NULL, NULL, 0, 1),
  ('ri-3', 'rec-ayam-masak-kicap', 'ing-garlic', 2, 'cloves', NULL, 'minced', 0, 2),
  ('ri-4', 'rec-ayam-masak-kicap', 'ing-onion', 1, 'whole', NULL, 'sliced', 0, 3),
  ('ri-5', 'rec-traditional-hinava', 'ing-mackerel', 400, 'g', NULL, 'filleted and finely diced', 0, 0),
  ('ri-6', 'rec-traditional-hinava', 'ing-lime-juice', 60, 'ml', NULL, 'freshly squeezed', 0, 1),
  ('ri-7', 'rec-traditional-hinava', 'ing-ginger', 2, 'tbsp', NULL, 'finely julienned', 0, 2),
  ('ri-8', 'rec-traditional-hinava', 'ing-shallot', 4, 'whole', NULL, 'thinly sliced', 0, 3),
  ('ri-9', 'rec-traditional-hinava', 'ing-bird-eye-chili', 2, 'whole', NULL, 'sliced', 1, 4);

-- Recipe steps
INSERT OR IGNORE INTO `recipe_steps` (`id`, `recipe_id`, `step_number`, `instruction`, `duration_seconds`) VALUES
  ('rs-1', 'rec-ayam-masak-kicap', 1, 'Clean and pat dry the chicken pieces, then slice the onion and mince the garlic.', 300),
  ('rs-2', 'rec-ayam-masak-kicap', 2, 'Saute the garlic and onion over medium heat until fragrant and softened.', 240),
  ('rs-3', 'rec-ayam-masak-kicap', 3, 'Add chicken and sweet soy sauce, simmer gently until cooked through and glossy.', 900),
  ('rs-4', 'rec-traditional-hinava', 1, 'Combine diced fresh mackerel with freshly squeezed lime juice until the fish turns opaque.', 600),
  ('rs-5', 'rec-traditional-hinava', 2, 'Fold in ginger, shallots, and optional chili; chill briefly before serving.', 300);

-- Recipe categories
INSERT OR IGNORE INTO `recipe_categories` (`recipe_id`, `category_id`) VALUES
  ('rec-ayam-masak-kicap', 'cat-meal-everyday'),
  ('rec-ayam-masak-kicap', 'cat-cuisine-malaysian'),
  ('rec-ayam-masak-kicap', 'cat-tag-quick'),
  ('rec-traditional-hinava', 'cat-cuisine-sabah'),
  ('rec-traditional-hinava', 'cat-cuisine-malaysian');

-- Recipe cover images (metadata only; local seed keys)
INSERT OR IGNORE INTO `recipe_images` (`id`, `recipe_id`, `step_id`, `object_key`, `image_type`, `alt_text`, `mime_type`, `size_bytes`, `width`, `height`, `sort_order`) VALUES
  ('img-1', 'rec-ayam-masak-kicap', NULL, 'seed/rec-ayam-masak-kicap/cover.webp', 'cover', 'Ayam Masak Kicap served in a ceramic bowl', 'image/webp', 180000, 1200, 900, 0),
  ('img-2', 'rec-traditional-hinava', NULL, 'seed/rec-traditional-hinava/cover.webp', 'cover', 'Traditional Sabah Hinava garnished with lime and chili', 'image/webp', 195000, 1200, 900, 0);

-- Synchronize FTS5 for published recipes only
DELETE FROM `recipes_fts` WHERE `recipe_id` IN ('rec-ayam-masak-kicap', 'rec-traditional-hinava', 'rec-draft-sambal', 'rec-hidden-sample');
INSERT INTO `recipes_fts` (`recipe_id`, `title`, `description`, `ingredient_names`) VALUES
  ('rec-ayam-masak-kicap', 'Ayam Masak Kicap', 'Comforting Malaysian sweet soy braised chicken with aromatic garlic and onion.', 'Chicken Sweet Soy Sauce Garlic Onion'),
  ('rec-traditional-hinava', 'Traditional Hinava', 'Kadazan-Dusun cured fish salad with lime juice, ginger, shallots, and chili.', 'Fresh Mackerel Lime Juice Ginger Shallot Bird''s Eye Chili');
