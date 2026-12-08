-- Additive only. No legacy inventory or balances are rewritten or inferred.
CREATE TABLE IF NOT EXISTS commerce_accounts (
 id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, character_id text NOT NULL, owner_id text NOT NULL,
 currency text NOT NULL DEFAULT 'EUR' CHECK(currency='EUR'),
 balance_minor integer NOT NULL DEFAULT 0 CHECK(typeof(balance_minor)='integer' AND balance_minor BETWEEN 0 AND 9000000000000),
 version integer NOT NULL DEFAULT 1 CHECK(version>=1), created_at text NOT NULL, updated_at text NOT NULL,
 UNIQUE(campaign_id,character_id), FOREIGN KEY(campaign_id,character_id) REFERENCES entities(campaign_id,id), FOREIGN KEY(owner_id) REFERENCES members(id)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS commerce_merchants (
 id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, owner_id text NOT NULL,
 name text NOT NULL, role text NOT NULL, description text NOT NULL, gm_notes text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')),
 buyback_basis_points integer NOT NULL DEFAULT 0 CHECK(buyback_basis_points BETWEEN 0 AND 10000),
 version integer NOT NULL DEFAULT 1 CHECK(version>=1), created_at text NOT NULL, updated_at text NOT NULL,
 UNIQUE(campaign_id,id), FOREIGN KEY(campaign_id) REFERENCES campaigns(id), FOREIGN KEY(owner_id) REFERENCES members(id)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS commerce_stock (
 id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, merchant_id text NOT NULL, catalog_item_id text NOT NULL,
 unit_price_minor integer CHECK(unit_price_minor IS NULL OR (typeof(unit_price_minor)='integer' AND unit_price_minor BETWEEN 1 AND 9000000000000)),
 quantity integer NOT NULL DEFAULT 0 CHECK(typeof(quantity)='integer' AND quantity BETWEEN 0 AND 1000000),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')),
 version integer NOT NULL DEFAULT 1 CHECK(version>=1), created_at text NOT NULL, updated_at text NOT NULL,
 UNIQUE(campaign_id,merchant_id,catalog_item_id), FOREIGN KEY(campaign_id,merchant_id) REFERENCES commerce_merchants(campaign_id,id)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS commerce_receipts (
 id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, actor_id text NOT NULL, client_request_id text NOT NULL,
 request_hash text NOT NULL, operation_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('purchase','sale','adjustment','trade','merchant','stock')),
 body text NOT NULL CHECK(json_valid(body)), integrity integer NOT NULL DEFAULT 1 CHECK(integrity=1), created_at text NOT NULL,
 UNIQUE(campaign_id,actor_id,client_request_id), FOREIGN KEY(campaign_id) REFERENCES campaigns(id), FOREIGN KEY(actor_id) REFERENCES members(id)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_commerce_stock_merchant ON commerce_stock(campaign_id,merchant_id,status);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_commerce_receipts_actor ON commerce_receipts(campaign_id,actor_id,created_at);
