-- A cancellation and a purchase compete in the same serialized database.
-- An uncertain browser response can therefore be closed without a later debit.
CREATE TABLE IF NOT EXISTS commerce_purchase_cancellations (
 campaign_id text NOT NULL, actor_id text NOT NULL, client_request_id text NOT NULL,
 request_hash text NOT NULL, created_at text NOT NULL,
 PRIMARY KEY(campaign_id,actor_id,client_request_id),
 FOREIGN KEY(campaign_id) REFERENCES campaigns(id), FOREIGN KEY(actor_id) REFERENCES members(id)
);
