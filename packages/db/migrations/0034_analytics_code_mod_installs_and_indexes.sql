CREATE TABLE `code_mod_installs` (
	`id` text PRIMARY KEY NOT NULL,
	`code_mod_id` text NOT NULL,
	`release_id` text NOT NULL,
	`layout_id` text,
	`installed_at` integer NOT NULL,
	FOREIGN KEY (`code_mod_id`) REFERENCES `code_mods`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`release_id`) REFERENCES `code_mod_releases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`layout_id`) REFERENCES `code_mod_layouts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `code_mod_install_mod_idx` ON `code_mod_installs` (`code_mod_id`);--> statement-breakpoint
CREATE INDEX `code_mod_install_installed_at_idx` ON `code_mod_installs` (`installed_at`,`code_mod_id`);--> statement-breakpoint
CREATE INDEX `code_mod_build_created_at_idx` ON `code_mod_builds` (`created_at`);--> statement-breakpoint
CREATE INDEX `code_mod_release_created_at_idx` ON `code_mod_releases` (`created_at`);--> statement-breakpoint
CREATE INDEX `comments_created_at_idx` ON `comments` (`created_at`);--> statement-breakpoint
CREATE INDEX `download_at_pack_idx` ON `downloads` (`downloaded_at`,`pack_id`);--> statement-breakpoint
CREATE INDEX `pack_created_at_idx` ON `packs` (`created_at`);--> statement-breakpoint
CREATE INDEX `user_created_at_idx` ON `users` (`created_at`);--> statement-breakpoint
CREATE INDEX `vote_created_at_idx` ON `votes` (`created_at`);