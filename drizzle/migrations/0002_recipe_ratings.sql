CREATE TABLE `recipe_ratings` (
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`score` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`user_id`, `recipe_id`),
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`user_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "recipe_ratings_score_check" CHECK(typeof("recipe_ratings"."score") = 'integer' AND "recipe_ratings"."score" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE INDEX `recipe_ratings_recipe_idx` ON `recipe_ratings` (`recipe_id`);