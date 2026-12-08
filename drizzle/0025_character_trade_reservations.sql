-- Additive: existing inventory, files and accounts are not rewritten.
CREATE TABLE IF NOT EXISTS commerce_trades (
 id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, seller_id text NOT NULL, recipient_id text NOT NULL,
 seller_character_id text NOT NULL, root_item_id text NOT NULL, client_request_id text NOT NULL, request_hash text NOT NULL,
 price_minor integer NOT NULL CHECK(typeof(price_minor)='integer' AND price_minor BETWEEN 0 AND 9000000000000),
 status text NOT NULL DEFAULT 'offered' CHECK(status IN ('offered','accepted','rejected','cancelled')),
 version integer NOT NULL DEFAULT 1 CHECK(version>=1),
 expires_at text NOT NULL, created_at text NOT NULL, updated_at text NOT NULL,
 accepted_character_id text, operation_id text NOT NULL, integrity integer NOT NULL DEFAULT 1 CHECK(integrity=1),
 UNIQUE(campaign_id,id), UNIQUE(campaign_id,seller_id,client_request_id), CHECK(seller_id<>recipient_id),
 FOREIGN KEY(campaign_id,seller_character_id) REFERENCES entities(campaign_id,id),
 FOREIGN KEY(campaign_id,root_item_id) REFERENCES entities(campaign_id,id),
 FOREIGN KEY(campaign_id,accepted_character_id) REFERENCES entities(campaign_id,id),
 FOREIGN KEY(seller_id) REFERENCES members(id), FOREIGN KEY(recipient_id) REFERENCES members(id)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS commerce_trade_items (
 campaign_id text NOT NULL, trade_id text NOT NULL, item_id text NOT NULL,
 expected_revision integer NOT NULL CHECK(expected_revision>=1),
 quantity integer NOT NULL CHECK(typeof(quantity)='integer' AND quantity BETWEEN 1 AND 100000),
 source_quantity integer NOT NULL CHECK(typeof(source_quantity)='integer' AND source_quantity BETWEEN quantity AND 100000),
 source_body text NOT NULL CHECK(json_valid(source_body)),
 preview text NOT NULL CHECK(json_valid(preview)),
 PRIMARY KEY(trade_id,item_id),
 FOREIGN KEY(campaign_id,trade_id) REFERENCES commerce_trades(campaign_id,id),
 FOREIGN KEY(campaign_id,item_id) REFERENCES entities(campaign_id,id)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_trade_participants ON commerce_trades(campaign_id,recipient_id,seller_id,status,expires_at);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_trade_reserved_items ON commerce_trade_items(campaign_id,item_id,trade_id);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS inventory_media_grants (
 campaign_id text NOT NULL, item_id text NOT NULL, file_id text NOT NULL, owner_id text NOT NULL, trade_id text NOT NULL, created_at text NOT NULL,
 PRIMARY KEY(campaign_id,item_id,file_id,owner_id),
 FOREIGN KEY(campaign_id,item_id) REFERENCES entities(campaign_id,id),
 FOREIGN KEY(campaign_id,file_id) REFERENCES files(campaign_id,id),
 FOREIGN KEY(campaign_id,trade_id) REFERENCES commerce_trades(campaign_id,id), FOREIGN KEY(owner_id) REFERENCES members(id)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_commerce_receipts_character ON commerce_receipts(campaign_id,json_extract(body,'$.characterId'),created_at);--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS commerce_stock_active_price_insert BEFORE INSERT ON commerce_stock
 WHEN NEW.status='active' AND NEW.unit_price_minor IS NULL BEGIN SELECT RAISE(ABORT,'Active stock requires an explicit price'); END;--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS commerce_stock_active_price_update BEFORE UPDATE ON commerce_stock
 WHEN NEW.status='active' AND NEW.unit_price_minor IS NULL BEGIN SELECT RAISE(ABORT,'Active stock requires an explicit price'); END;
