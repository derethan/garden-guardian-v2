CREATE TABLE `cultivars` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`breeder` varchar(120),
	`lineage_notes` text,
	`notes` text,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `cultivars_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `feed_presets` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`target_ph` decimal(4,2),
	`target_ec` decimal(5,2),
	`target_ppm` int,
	`is_archived` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `feed_presets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `grow_runs` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`started_at` datetime(3) NOT NULL,
	`ended_at` datetime(3),
	`notes` text,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `grow_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pheno_evaluations` (
	`id` varchar(36) NOT NULL,
	`plant_instance_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`rooting_speed` tinyint,
	`vigor` tinyint,
	`structure_stretch` tinyint,
	`pest_mold_resistance` tinyint,
	`dry_yield_grams` decimal(8,2),
	`trichomes_bag_appeal` tinyint,
	`aroma_score` tinyint,
	`aroma_tags` json NOT NULL,
	`smoke_effect` tinyint,
	`notes` text,
	`evaluated_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `pheno_evaluations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_pheno_eval_plant` UNIQUE(`plant_instance_id`)
);
--> statement-breakpoint
CREATE TABLE `phenotypes` (
	`id` varchar(36) NOT NULL,
	`cultivar_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`code` varchar(40) NOT NULL,
	`verdict` varchar(20) NOT NULL DEFAULT 'evaluating',
	`notes` text,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `phenotypes_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_phenotypes_cultivar_code` UNIQUE(`cultivar_id`,`code`)
);
--> statement-breakpoint
CREATE TABLE `plant_events` (
	`id` varchar(36) NOT NULL,
	`plant_instance_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`event_type` varchar(32) NOT NULL,
	`occurred_at` datetime(3) NOT NULL,
	`feed_preset_id` varchar(36),
	`feed_preset_snapshot` json,
	`from_zone_id` varchar(36),
	`to_zone_id` varchar(36),
	`from_stage` varchar(20),
	`to_stage` varchar(20),
	`notes` text,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `plant_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plant_instances` (
	`id` varchar(36) NOT NULL,
	`phenotype_id` varchar(36) NOT NULL,
	`zone_id` varchar(36) NOT NULL,
	`run_id` varchar(36),
	`parent_instance_id` varchar(36),
	`user_id` varchar(36) NOT NULL,
	`display_name` varchar(140) NOT NULL,
	`origin_type` varchar(16) NOT NULL DEFAULT 'seed',
	`generation` int NOT NULL DEFAULT 0,
	`sex` varchar(16) NOT NULL DEFAULT 'unknown',
	`role` varchar(20) NOT NULL DEFAULT 'hunt',
	`stage` varchar(20) NOT NULL DEFAULT 'germination',
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`notes` text,
	`started_at` datetime(3) NOT NULL,
	`rooted_at` datetime(3),
	`flipped_at` datetime(3),
	`harvested_at` datetime(3),
	`ended_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `plant_instances_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plant_photos` (
	`id` varchar(36) NOT NULL,
	`plant_instance_id` varchar(36) NOT NULL,
	`plant_event_id` varchar(36),
	`user_id` varchar(36) NOT NULL,
	`storage_key` varchar(255) NOT NULL,
	`mime_type` varchar(32) NOT NULL,
	`width` int,
	`height` int,
	`size_bytes` int NOT NULL,
	`caption` varchar(300),
	`captured_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `plant_photos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `qr_tags` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`tag_code` varchar(32) NOT NULL,
	`label` varchar(120),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `qr_tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_qr_tags_user_code` UNIQUE(`user_id`,`tag_code`)
);
--> statement-breakpoint
CREATE TABLE `refresh_tokens` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`user_agent` varchar(255),
	`expires_at` datetime(3) NOT NULL,
	`revoked_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `refresh_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_refresh_tokens_hash` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `spaces` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`is_archived` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `spaces_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tag_assignments` (
	`id` varchar(36) NOT NULL,
	`tag_id` varchar(36) NOT NULL,
	`plant_instance_id` varchar(36) NOT NULL,
	`assigned_at` datetime(3) NOT NULL,
	`unassigned_at` datetime(3),
	`active_flag` tinyint GENERATED ALWAYS AS (IF(`unassigned_at` IS NULL, 1, NULL)) STORED,
	CONSTRAINT `tag_assignments_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_tag_single_active` UNIQUE(`tag_id`,`active_flag`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`display_name` varchar(120) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_users_email` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `zones` (
	`id` varchar(36) NOT NULL,
	`space_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`is_archived` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `zones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `cultivars` ADD CONSTRAINT `cultivars_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feed_presets` ADD CONSTRAINT `feed_presets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `grow_runs` ADD CONSTRAINT `grow_runs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pheno_evaluations` ADD CONSTRAINT `pheno_evaluations_plant_instance_id_plant_instances_id_fk` FOREIGN KEY (`plant_instance_id`) REFERENCES `plant_instances`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pheno_evaluations` ADD CONSTRAINT `pheno_evaluations_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `phenotypes` ADD CONSTRAINT `phenotypes_cultivar_id_cultivars_id_fk` FOREIGN KEY (`cultivar_id`) REFERENCES `cultivars`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `phenotypes` ADD CONSTRAINT `phenotypes_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_events` ADD CONSTRAINT `plant_events_plant_instance_id_plant_instances_id_fk` FOREIGN KEY (`plant_instance_id`) REFERENCES `plant_instances`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_events` ADD CONSTRAINT `plant_events_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_events` ADD CONSTRAINT `plant_events_feed_preset_id_feed_presets_id_fk` FOREIGN KEY (`feed_preset_id`) REFERENCES `feed_presets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_events` ADD CONSTRAINT `plant_events_from_zone_id_zones_id_fk` FOREIGN KEY (`from_zone_id`) REFERENCES `zones`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_events` ADD CONSTRAINT `plant_events_to_zone_id_zones_id_fk` FOREIGN KEY (`to_zone_id`) REFERENCES `zones`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_instances` ADD CONSTRAINT `plant_instances_phenotype_id_phenotypes_id_fk` FOREIGN KEY (`phenotype_id`) REFERENCES `phenotypes`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_instances` ADD CONSTRAINT `plant_instances_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_instances` ADD CONSTRAINT `plant_instances_run_id_grow_runs_id_fk` FOREIGN KEY (`run_id`) REFERENCES `grow_runs`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_instances` ADD CONSTRAINT `plant_instances_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_instances` ADD CONSTRAINT `fk_plant_instances_parent` FOREIGN KEY (`parent_instance_id`) REFERENCES `plant_instances`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_photos` ADD CONSTRAINT `plant_photos_plant_instance_id_plant_instances_id_fk` FOREIGN KEY (`plant_instance_id`) REFERENCES `plant_instances`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_photos` ADD CONSTRAINT `plant_photos_plant_event_id_plant_events_id_fk` FOREIGN KEY (`plant_event_id`) REFERENCES `plant_events`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plant_photos` ADD CONSTRAINT `plant_photos_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `qr_tags` ADD CONSTRAINT `qr_tags_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `spaces` ADD CONSTRAINT `spaces_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tag_assignments` ADD CONSTRAINT `tag_assignments_tag_id_qr_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `qr_tags`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tag_assignments` ADD CONSTRAINT `tag_assignments_plant_instance_id_plant_instances_id_fk` FOREIGN KEY (`plant_instance_id`) REFERENCES `plant_instances`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `zones` ADD CONSTRAINT `zones_space_id_spaces_id_fk` FOREIGN KEY (`space_id`) REFERENCES `spaces`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `zones` ADD CONSTRAINT `zones_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_cultivars_user` ON `cultivars` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_feed_presets_user` ON `feed_presets` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_grow_runs_user` ON `grow_runs` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_pheno_eval_user` ON `pheno_evaluations` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_phenotypes_user` ON `phenotypes` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_events_plant_occurred` ON `plant_events` (`plant_instance_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `idx_events_user_occurred` ON `plant_events` (`user_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `idx_plants_user` ON `plant_instances` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_plants_zone` ON `plant_instances` (`zone_id`);--> statement-breakpoint
CREATE INDEX `idx_plants_phenotype` ON `plant_instances` (`phenotype_id`);--> statement-breakpoint
CREATE INDEX `idx_plants_parent` ON `plant_instances` (`parent_instance_id`);--> statement-breakpoint
CREATE INDEX `idx_plants_run` ON `plant_instances` (`run_id`);--> statement-breakpoint
CREATE INDEX `idx_photos_plant` ON `plant_photos` (`plant_instance_id`);--> statement-breakpoint
CREATE INDEX `idx_photos_user` ON `plant_photos` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_refresh_tokens_user` ON `refresh_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_spaces_user` ON `spaces` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_tag_assignments_plant` ON `tag_assignments` (`plant_instance_id`);--> statement-breakpoint
CREATE INDEX `idx_tag_assignments_tag` ON `tag_assignments` (`tag_id`);--> statement-breakpoint
CREATE INDEX `idx_zones_user` ON `zones` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_zones_space` ON `zones` (`space_id`);