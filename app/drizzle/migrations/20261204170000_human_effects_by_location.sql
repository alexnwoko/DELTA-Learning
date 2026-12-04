-- Human effects by location (PD-DEC-172, ADR option C).
-- Additive only: existing rows keep division_id NULL, which means
-- "Location not specified", so no data is rewritten.
ALTER TABLE "human_dsg" ADD COLUMN IF NOT EXISTS "division_id" uuid REFERENCES "division"("id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "human_dsg_record_division_idx" ON "human_dsg" ("record_id", "division_id");
--> statement-breakpoint
-- Presence and totals per location. The record-level row in
-- human_category_presence stays the sum of all locations, so readers that
-- join it on record_id are unchanged.
CREATE TABLE IF NOT EXISTS "human_category_presence_division" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"record_id" uuid NOT NULL REFERENCES "disaster_records"("id") ON DELETE CASCADE,
	"division_id" uuid REFERENCES "division"("id"),
	"deaths" boolean,
	"injured" boolean,
	"missing" boolean,
	"affected_direct" boolean,
	"affected_indirect" boolean,
	"displaced" boolean,
	"deaths_total" bigint,
	"injured_total" bigint,
	"missing_total" bigint,
	"affected_direct_total" bigint,
	"affected_indirect_total" bigint,
	"displaced_total" bigint
);
--> statement-breakpoint
-- One row per record and location; NULLS NOT DISTINCT makes the
-- "Location not specified" row unique too (PostgreSQL 15+).
CREATE UNIQUE INDEX IF NOT EXISTS "human_category_presence_division_record_division_uq"
	ON "human_category_presence_division" ("record_id", "division_id") NULLS NOT DISTINCT;
