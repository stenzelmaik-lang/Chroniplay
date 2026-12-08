-- Eigene Handelswaren der Spielleitung: Name, Text, Werte und ein Bild.
-- Angebote verweisen über commerce_stock.catalog_item_id auf "custom.<uuid>".
CREATE TABLE IF NOT EXISTS commerce_custom_wares (
 id text PRIMARY KEY NOT NULL CHECK(id LIKE 'custom.%'), campaign_id text NOT NULL, created_by text NOT NULL,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 200), category text NOT NULL, description text NOT NULL DEFAULT '',
 unit_weight_grams integer NOT NULL DEFAULT 0 CHECK(typeof(unit_weight_grams)='integer' AND unit_weight_grams BETWEEN 0 AND 100000000),
 slot_cost integer NOT NULL DEFAULT 1 CHECK(typeof(slot_cost)='integer' AND slot_cost BETWEEN 1 AND 20),
 stack_limit integer NOT NULL DEFAULT 10 CHECK(typeof(stack_limit)='integer' AND stack_limit BETWEEN 1 AND 100000),
 suggested_price_minor integer CHECK(suggested_price_minor IS NULL OR (typeof(suggested_price_minor)='integer' AND suggested_price_minor BETWEEN 1 AND 9000000000000)),
 image_key text, image_mime text CHECK(image_mime IS NULL OR image_mime IN ('image/png','image/jpeg','image/webp')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 version integer NOT NULL DEFAULT 1 CHECK(version>=1), created_at text NOT NULL, updated_at text NOT NULL,
 FOREIGN KEY(campaign_id) REFERENCES campaigns(id), FOREIGN KEY(created_by) REFERENCES members(id)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_commerce_custom_wares_campaign ON commerce_custom_wares(campaign_id,status,name);
