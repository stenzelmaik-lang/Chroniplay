CREATE TABLE `contributor_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`contribution` text NOT NULL,
	`motivation` text NOT NULL,
	`discord_name` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`decided_by` text,
	`decided_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `auth_users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "contributor_profiles_contribution_check" CHECK(length(trim("contributor_profiles"."contribution")) BETWEEN 20 AND 1000),
	CONSTRAINT "contributor_profiles_motivation_check" CHECK(length(trim("contributor_profiles"."motivation")) BETWEEN 20 AND 1000),
	CONSTRAINT "contributor_profiles_discord_check" CHECK(length("contributor_profiles"."discord_name") BETWEEN 2 AND 40),
	CONSTRAINT "contributor_profiles_status_check" CHECK("contributor_profiles"."status" IN ('new', 'invited', 'declined')),
	CONSTRAINT "contributor_profiles_version_check" CHECK("contributor_profiles"."version" >= 1)
);
--> statement-breakpoint
CREATE INDEX `contributor_profiles_status` ON `contributor_profiles` (`status`,`created_at`);--> statement-breakpoint
ALTER TABLE `auth_email_tokens` ADD `contribution` text;--> statement-breakpoint
ALTER TABLE `auth_email_tokens` ADD `motivation` text;--> statement-breakpoint
ALTER TABLE `auth_email_tokens` ADD `discord_name` text;