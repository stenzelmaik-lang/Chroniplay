CREATE TABLE IF NOT EXISTS estate_offers (
 campaign_id text NOT NULL, property_id text NOT NULL CHECK(property_id LIKE 'estate.%'),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')),
 rent_minor integer CHECK(rent_minor IS NULL OR (typeof(rent_minor)='integer' AND rent_minor>0)),
 price_minor integer CHECK(price_minor IS NULL OR (typeof(price_minor)='integer' AND price_minor>0)),
 version integer NOT NULL DEFAULT 1 CHECK(version>=1), updated_at text NOT NULL,
 PRIMARY KEY(campaign_id,property_id), FOREIGN KEY(campaign_id) REFERENCES campaigns(id)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS estate_holdings (
 id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, property_id text NOT NULL, character_id text NOT NULL, owner_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('rent','own')), monthly_minor integer NOT NULL DEFAULT 0 CHECK(monthly_minor>=0), price_minor integer NOT NULL DEFAULT 0 CHECK(price_minor>=0),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','ended')), overdue integer NOT NULL DEFAULT 0 CHECK(overdue IN (0,1)),
 started_at text NOT NULL, ended_at text, version integer NOT NULL DEFAULT 1 CHECK(version>=1),
 FOREIGN KEY(campaign_id,character_id) REFERENCES entities(campaign_id,id), FOREIGN KEY(owner_id) REFERENCES members(id)
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS idx_estate_holdings_active_property ON estate_holdings(campaign_id,property_id) WHERE status='active';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_estate_holdings_character ON estate_holdings(campaign_id,character_id,status);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS estate_rent_log (
 campaign_id text NOT NULL, holding_id text NOT NULL, period text NOT NULL CHECK(period GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
 outcome text NOT NULL CHECK(outcome IN ('paid','overdue')), amount_minor integer NOT NULL DEFAULT 0, run_id text NOT NULL, created_at text NOT NULL,
 PRIMARY KEY(campaign_id,holding_id,period)
);
