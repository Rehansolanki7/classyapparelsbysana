ALTER TABLE instagram_imports ADD COLUMN image_keys varchar(1000) NOT NULL DEFAULT '' AFTER image_key;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS instagram_connection (id int NOT NULL PRIMARY KEY, access_token varchar(600) NOT NULL, seed_hash varchar(64) NOT NULL, expires_at datetime NOT NULL, updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP);
