CREATE TABLE `auth_email_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`purpose` text NOT NULL,
	`environment` text NOT NULL,
	`email_normalized` text NOT NULL,
	`display_name` text,
	`password_hash` text,
	`target_user_id` text,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`consumed_at` text,
	`consumed_by` text,
	`revoked_at` text,
	FOREIGN KEY (`target_user_id`) REFERENCES `auth_users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "auth_email_tokens_purpose_check" CHECK("auth_email_tokens"."purpose" IN ('register', 'reset')),
	CONSTRAINT "auth_email_tokens_shape_check" CHECK(("auth_email_tokens"."purpose" = 'register' AND "auth_email_tokens"."display_name" IS NOT NULL AND "auth_email_tokens"."password_hash" IS NOT NULL AND "auth_email_tokens"."target_user_id" IS NULL) OR ("auth_email_tokens"."purpose" = 'reset' AND "auth_email_tokens"."target_user_id" IS NOT NULL AND "auth_email_tokens"."password_hash" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_email_tokens_hash_unique` ON `auth_email_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `auth_email_tokens_email` ON `auth_email_tokens` (`email_normalized`,`purpose`);--> statement-breakpoint
CREATE INDEX `auth_email_tokens_expiry` ON `auth_email_tokens` (`expires_at`);