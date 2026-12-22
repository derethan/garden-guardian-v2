ALTER TABLE `cultivars` ADD `genetic_profile` json;--> statement-breakpoint
ALTER TABLE `phenotypes` ADD `genetic_profile` json;--> statement-breakpoint
ALTER TABLE `plant_instances` ADD `genetic_profile` json;