import {
	pgTable,
	uuid,
	AnyPgColumn,
	boolean,
	uniqueIndex,
} from "drizzle-orm/pg-core";
import { ourRandomUUID, ourBigint } from "../../utils/drizzleUtil";
import { disasterRecordsTable } from "./disasterRecordsTable";
import { divisionTable } from "./divisionTable";

// Category presence and totals per location (PD-DEC-172, ADR option C).
// divisionId NULL is "Location not specified". The record-level row in
// human_category_presence stays the sum over all locations, so readers that
// join that table on record_id do not change.
export const humanCategoryPresenceDivisionTable = pgTable(
	"human_category_presence_division",
	{
		id: ourRandomUUID(),
		// Deleting a record deletes its location rows, as damages_division
		// does for its parent.
		recordId: uuid("record_id")
			.references((): AnyPgColumn => disasterRecordsTable.id, {
				onDelete: "cascade",
			})
			.notNull(),
		divisionId: uuid("division_id").references(
			(): AnyPgColumn => divisionTable.id,
		),
		deaths: boolean("deaths"),
		injured: boolean("injured"),
		missing: boolean("missing"),
		affectedDirect: boolean("affected_direct"),
		affectedIndirect: boolean("affected_indirect"),
		displaced: boolean("displaced"),

		deathsTotal: ourBigint("deaths_total"),
		injuredTotal: ourBigint("injured_total"),
		missingTotal: ourBigint("missing_total"),
		affectedDirectTotal: ourBigint("affected_direct_total"),
		affectedIndirectTotal: ourBigint("affected_indirect_total"),
		displacedTotal: ourBigint("displaced_total"),
	},
	(t) => [
		// SCHEMA DRIFT, ON PURPOSE: the migration creates this index with
		// NULLS NOT DISTINCT, so the "not specified" row (division_id NULL) is
		// unique too. This drizzle version cannot express that. Do not let a
		// later drizzle-kit generate "fix" the index back to a plain one.
		uniqueIndex("human_category_presence_division_record_division_uq").on(
			t.recordId,
			t.divisionId,
		),
	],
);

export type SelectHumanCategoryPresenceDivision =
	typeof humanCategoryPresenceDivisionTable.$inferSelect;
