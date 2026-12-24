ALTER TABLE storefront_settings ADD COLUMN hero_product_ids varchar(1000) NOT NULL DEFAULT '' AFTER featured_hero_image_url;
