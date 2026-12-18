CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`display_name` text NOT NULL,
	`bio` text,
	`avatar_key` text,
	`role` text DEFAULT 'member' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "profiles_role_check" CHECK("profiles"."role" IN ('member', 'admin')),
	CONSTRAINT "profiles_status_check" CHECK("profiles"."status" IN ('active', 'suspended', 'deleted'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_username_unique` ON `profiles` (`username`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`type` text NOT NULL,
	`description` text,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "categories_type_check" CHECK("categories"."type" IN ('meal', 'cuisine', 'diet', 'occasion', 'tag')),
	CONSTRAINT "categories_is_active_check" CHECK("categories"."is_active" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE TABLE `ingredients` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ingredients_normalized_name_unique` ON `ingredients` (`normalized_name`);--> statement-breakpoint
CREATE TABLE `recipe_categories` (
	`recipe_id` text NOT NULL,
	`category_id` text NOT NULL,
	PRIMARY KEY(`recipe_id`, `category_id`),
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `recipe_categories_category_recipe_idx` ON `recipe_categories` (`category_id`,`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipe_images` (
	`id` text PRIMARY KEY NOT NULL,
	`recipe_id` text NOT NULL,
	`step_id` text,
	`object_key` text NOT NULL,
	`image_type` text NOT NULL,
	`alt_text` text DEFAULT '' NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`step_id`,`recipe_id`) REFERENCES `recipe_steps`(`id`,`recipe_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "recipe_images_type_check" CHECK("recipe_images"."image_type" IN ('cover', 'gallery', 'step')),
	CONSTRAINT "recipe_images_size_check" CHECK("recipe_images"."size_bytes" > 0),
	CONSTRAINT "recipe_images_width_check" CHECK("recipe_images"."width" > 0),
	CONSTRAINT "recipe_images_height_check" CHECK("recipe_images"."height" > 0),
	CONSTRAINT "recipe_images_sort_order_check" CHECK("recipe_images"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_images_object_key_unique` ON `recipe_images` (`object_key`);--> statement-breakpoint
CREATE INDEX `recipe_images_recipe_sort_idx` ON `recipe_images` (`recipe_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_images_single_cover_idx` ON `recipe_images` (`recipe_id`) WHERE "recipe_images"."image_type" = 'cover';--> statement-breakpoint
CREATE TABLE `recipe_ingredients` (
	`id` text PRIMARY KEY NOT NULL,
	`recipe_id` text NOT NULL,
	`ingredient_id` text NOT NULL,
	`quantity` real,
	`unit` text,
	`quantity_text` text,
	`notes` text,
	`is_optional` integer DEFAULT 0 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "recipe_ingredients_quantity_check" CHECK("recipe_ingredients"."quantity" IS NULL OR "recipe_ingredients"."quantity" > 0),
	CONSTRAINT "recipe_ingredients_is_optional_check" CHECK("recipe_ingredients"."is_optional" IN (0, 1)),
	CONSTRAINT "recipe_ingredients_sort_order_check" CHECK("recipe_ingredients"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE INDEX `recipe_ingredients_recipe_sort_idx` ON `recipe_ingredients` (`recipe_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `recipe_ingredients_ingredient_recipe_idx` ON `recipe_ingredients` (`ingredient_id`,`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipe_steps` (
	`id` text PRIMARY KEY NOT NULL,
	`recipe_id` text NOT NULL,
	`step_number` integer NOT NULL,
	`instruction` text NOT NULL,
	`duration_seconds` integer,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "recipe_steps_step_number_check" CHECK("recipe_steps"."step_number" >= 1),
	CONSTRAINT "recipe_steps_duration_check" CHECK("recipe_steps"."duration_seconds" IS NULL OR "recipe_steps"."duration_seconds" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_steps_recipe_step_unique` ON `recipe_steps` (`recipe_id`,`step_number`);--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_steps_id_recipe_unique` ON `recipe_steps` (`id`,`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`author_id` text NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`description` text,
	`prep_time` integer,
	`cook_time` integer,
	`servings` integer,
	`difficulty` text,
	`language` text DEFAULT 'en' NOT NULL,
	`origin` text,
	`estimated_cost_minor` integer,
	`currency` text,
	`tips` text,
	`allergen_notes` text,
	`source_credit` text,
	`source_url` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` integer,
	`deleted_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `profiles`(`user_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "recipes_prep_time_check" CHECK("recipes"."prep_time" IS NULL OR "recipes"."prep_time" >= 0),
	CONSTRAINT "recipes_cook_time_check" CHECK("recipes"."cook_time" IS NULL OR "recipes"."cook_time" >= 0),
	CONSTRAINT "recipes_servings_check" CHECK("recipes"."servings" IS NULL OR "recipes"."servings" > 0),
	CONSTRAINT "recipes_difficulty_check" CHECK("recipes"."difficulty" IS NULL OR "recipes"."difficulty" IN ('easy', 'medium', 'hard')),
	CONSTRAINT "recipes_estimated_cost_check" CHECK("recipes"."estimated_cost_minor" IS NULL OR "recipes"."estimated_cost_minor" >= 0),
	CONSTRAINT "recipes_status_check" CHECK("recipes"."status" IN ('draft', 'published', 'hidden', 'deleted')),
	CONSTRAINT "recipes_version_check" CHECK("recipes"."version" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipes_slug_unique` ON `recipes` (`slug`);--> statement-breakpoint
CREATE INDEX `recipes_status_published_id_idx` ON `recipes` (`status`,`published_at`,`id`);--> statement-breakpoint
CREATE INDEX `recipes_author_status_updated_idx` ON `recipes` (`author_id`,`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `recipes_status_difficulty_idx` ON `recipes` (`status`,`difficulty`);--> statement-breakpoint
CREATE TABLE `saved_recipes` (
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`user_id`, `recipe_id`),
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`user_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `saved_recipes_user_created_idx` ON `saved_recipes` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `saved_recipes_recipe_idx` ON `saved_recipes` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `moderation_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`admin_id` text NOT NULL,
	`recipe_id` text,
	`target_user_id` text,
	`report_id` text,
	`action` text NOT NULL,
	`reason` text NOT NULL,
	`previous_status` text,
	`new_status` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `profiles`(`user_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`target_user_id`) REFERENCES `profiles`(`user_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`report_id`) REFERENCES `reports`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "moderation_logs_single_target_check" CHECK(("moderation_logs"."recipe_id" IS NOT NULL AND "moderation_logs"."target_user_id" IS NULL) OR ("moderation_logs"."recipe_id" IS NULL AND "moderation_logs"."target_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `moderation_logs_admin_created_idx` ON `moderation_logs` (`admin_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `moderation_logs_recipe_idx` ON `moderation_logs` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `moderation_logs_target_user_idx` ON `moderation_logs` (`target_user_id`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`reporter_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`reason` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`reviewed_by` text,
	`resolution` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`reviewed_at` integer,
	FOREIGN KEY (`reporter_id`) REFERENCES `profiles`(`user_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reviewed_by`) REFERENCES `profiles`(`user_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "reports_status_check" CHECK("reports"."status" IN ('pending', 'reviewing', 'resolved', 'dismissed'))
);
--> statement-breakpoint
CREATE INDEX `reports_status_created_idx` ON `reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `reports_recipe_idx` ON `reports` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `storage_cleanup_queue` (
	`id` text PRIMARY KEY NOT NULL,
	`bucket` text NOT NULL,
	`object_key` text NOT NULL,
	`reason` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`next_retry_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "storage_cleanup_bucket_check" CHECK("storage_cleanup_queue"."bucket" IN ('recipe_images', 'avatars')),
	CONSTRAINT "storage_cleanup_attempts_check" CHECK("storage_cleanup_queue"."attempts" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `storage_cleanup_queue_object_key_unique` ON `storage_cleanup_queue` (`object_key`);--> statement-breakpoint
CREATE INDEX `storage_cleanup_next_retry_idx` ON `storage_cleanup_queue` (`next_retry_at`);