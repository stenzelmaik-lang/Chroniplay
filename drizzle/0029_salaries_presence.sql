-- Anwesenheit pro Tag (nur Datum, keine Uhrzeit, keine Seiten) für das Gehalt.
CREATE TABLE IF NOT EXISTS member_presence (
 campaign_id text NOT NULL, member_id text NOT NULL, day text NOT NULL CHECK(length(day)=10),
 PRIMARY KEY(campaign_id,member_id,day),
 FOREIGN KEY(campaign_id) REFERENCES campaigns(id), FOREIGN KEY(member_id) REFERENCES members(id)
);--> statement-breakpoint
-- Ein Eintrag je Figur und Zeitraum: "start" für das Startkapital, sonst "YYYY-MM" für das Monatsgehalt.
CREATE TABLE IF NOT EXISTS commerce_salary_log (
 campaign_id text NOT NULL, character_id text NOT NULL, period text NOT NULL CHECK(period='start' OR length(period)=7),
 outcome text NOT NULL CHECK(outcome IN ('paid','absent','none')), resources integer NOT NULL CHECK(resources BETWEEN 0 AND 5),
 amount_minor integer NOT NULL DEFAULT 0 CHECK(typeof(amount_minor)='integer' AND amount_minor>=0), owner_id text NOT NULL, run_id text NOT NULL, created_at text NOT NULL,
 PRIMARY KEY(campaign_id,character_id,period),
 FOREIGN KEY(campaign_id) REFERENCES campaigns(id)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_commerce_salary_log_period ON commerce_salary_log(campaign_id,period);
