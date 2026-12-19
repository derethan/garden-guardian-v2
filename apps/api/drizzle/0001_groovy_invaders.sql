CREATE TABLE `household_members` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`member_role` varchar(20) NOT NULL DEFAULT 'member',
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `household_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_household_members_user` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `households` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`owner_user_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `households_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_households_owner` UNIQUE(`owner_user_id`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `role` varchar(20) DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `is_active` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `last_login_at` datetime(3);--> statement-breakpoint
ALTER TABLE `household_members` ADD CONSTRAINT `household_members_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `household_members` ADD CONSTRAINT `household_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `households` ADD CONSTRAINT `households_owner_user_id_users_id_fk` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_household_members_household` ON `household_members` (`household_id`);