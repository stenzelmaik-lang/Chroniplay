-- Additive only. No existing table, row, trigger or index is altered or rewritten.
-- Private per-actor operation receipts for inventory actions without money,
-- stock or ownership changes. First and only kind: explicit consumption.
CREATE TABLE IF NOT EXISTS inventory_operations (
 id text PRIMARY KEY NOT NULL,
 campaign_id text NOT NULL,
 actor_id text NOT NULL,
 client_request_id text NOT NULL,
 request_hash text NOT NULL,
 operation_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('consumption')),
 character_id text NOT NULL,
 item_id text NOT NULL,
 body text NOT NULL CHECK(json_valid(body)),
 integrity integer NOT NULL DEFAULT 1 CHECK(integrity=1),
 created_at text NOT NULL,
 UNIQUE(campaign_id,actor_id,client_request_id),
 FOREIGN KEY(campaign_id) REFERENCES campaigns(id),
 FOREIGN KEY(actor_id) REFERENCES members(id),
 FOREIGN KEY(campaign_id,character_id) REFERENCES entities(campaign_id,id),
 FOREIGN KEY(campaign_id,item_id) REFERENCES entities(campaign_id,id)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_inventory_operations_item ON inventory_operations(campaign_id,item_id,created_at);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_inventory_operations_actor ON inventory_operations(campaign_id,actor_id,created_at);--> statement-breakpoint
-- Receipts are append-only. Only the in-batch integrity latch may be written;
-- CHECK(integrity=1) then rejects a failed latch and rolls the batch back.
CREATE TRIGGER IF NOT EXISTS inventory_operations_immutable BEFORE UPDATE ON inventory_operations
 WHEN NEW.id IS NOT OLD.id OR NEW.campaign_id IS NOT OLD.campaign_id OR NEW.actor_id IS NOT OLD.actor_id
  OR NEW.client_request_id IS NOT OLD.client_request_id OR NEW.request_hash IS NOT OLD.request_hash
  OR NEW.operation_id IS NOT OLD.operation_id OR NEW.kind IS NOT OLD.kind OR NEW.character_id IS NOT OLD.character_id
  OR NEW.item_id IS NOT OLD.item_id OR NEW.body IS NOT OLD.body OR NEW.created_at IS NOT OLD.created_at
 BEGIN SELECT RAISE(ABORT,'inventory operation receipts are immutable'); END;--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS inventory_operations_no_delete BEFORE DELETE ON inventory_operations
 BEGIN SELECT RAISE(ABORT,'inventory operation receipts are immutable'); END;
