CREATE TABLE IF NOT EXISTS quest_runs (
 id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, character_id text NOT NULL, owner_id text NOT NULL,
 week text NOT NULL CHECK(week GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]'), quest_id text NOT NULL CHECK(quest_id LIKE 'q-%'),
 state text NOT NULL CHECK(json_valid(state)),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','won','partial','failed','fled','knocked_out')),
 step_id text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version>=1),
 created_at text NOT NULL, updated_at text NOT NULL,
 FOREIGN KEY(campaign_id,character_id) REFERENCES entities(campaign_id,id), FOREIGN KEY(owner_id) REFERENCES members(id)
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS idx_quest_runs_once ON quest_runs(campaign_id,character_id,week,quest_id);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_quest_runs_owner ON quest_runs(campaign_id,owner_id,week);
