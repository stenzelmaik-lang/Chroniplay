CREATE TABLE `admin_elevations` (
	`session_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `auth_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `admin_elevations_user` ON `admin_elevations` (`user_id`);--> statement-breakpoint
CREATE TABLE `gm_access_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`member_id` text NOT NULL,
	`status` text NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`decision_reason` text,
	`decided_by` text,
	`decided_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "gm_access_requests_status_check" CHECK("gm_access_requests"."status" IN ('pending','approved','rejected','withdrawn')),
	CONSTRAINT "gm_access_requests_message_check" CHECK(length("gm_access_requests"."message") <= 1000),
	CONSTRAINT "gm_access_requests_version_check" CHECK("gm_access_requests"."version" >= 1)
);
--> statement-breakpoint
CREATE INDEX `gm_access_requests_status_time` ON `gm_access_requests` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `gm_access_requests_member_time` ON `gm_access_requests` (`member_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `gm_access_requests_one_pending` ON `gm_access_requests` (`member_id`) WHERE status = 'pending';--> statement-breakpoint
CREATE TABLE `platform_entitlements` (
	`member_id` text NOT NULL,
	`entitlement` text NOT NULL,
	`status` text NOT NULL,
	`granted_by` text NOT NULL,
	`request_id` text,
	`reason` text DEFAULT '' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`member_id`, `entitlement`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`request_id`) REFERENCES `gm_access_requests`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "platform_entitlements_entitlement_check" CHECK("platform_entitlements"."entitlement" IN ('campaign_creator')),
	CONSTRAINT "platform_entitlements_status_check" CHECK("platform_entitlements"."status" IN ('active','revoked')),
	CONSTRAINT "platform_entitlements_version_check" CHECK("platform_entitlements"."version" >= 1)
);
--> statement-breakpoint
CREATE INDEX `platform_entitlements_status` ON `platform_entitlements` (`entitlement`,`status`);