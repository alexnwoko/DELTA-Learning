import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import { refreshGeoReadModel } from "~/backend.server/models/geo/refresh";
import {
	getChoropleth,
	getCountryDossier,
	type GeoCell,
	type GeoRequest,
} from "~/backend.server/models/geo/queries";
import { parseDeltaQuery } from "~/utils/deltaQuery";

// Human effects by location (PD-DEC-172). Fixture:
//   R1 (level 1) > D1, D2 (level 2).
//   L: footprint D1 and D2; deaths 10 entered as D1 6, D2 3, not specified 1;
//      injured 4 at record level only; missing 2 entered only under
//      not specified (no place has a missing figure).
//   G: legacy record on D1, deaths 5, no figures by location.

const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-geolocated@");
const div = { r1: randomUUID(), d1: randomUUID(), d2: randomUUID() };
const rec = { l: randomUUID(), g: randomUUID() };

type Atom = {
	disaster_record_id: string;
	division_id: string | null;
	measure: string;
	value: string;
	value_state: string;
	derivation: string;
	unattributed_reason: string | null;
};

async function atoms(recordId: string, measure: string): Promise<Atom[]> {
	const res = await dr.execute(sql`
		SELECT disaster_record_id, division_id, measure, value::text, value_state,
			derivation, unattributed_reason
		FROM geo.impact_atom
		WHERE country_accounts_id = ${ids.countryAccountId}
			AND disaster_record_id = ${recordId} AND measure = ${measure}
		ORDER BY division_id NULLS LAST
	`);
	return res.rows as Atom[];
}

function req(params: Record<string, string>): GeoRequest {
	const sp = new URLSearchParams(params);
	const { query, issues } = parseDeltaQuery(sp);
	expect(issues).toEqual([]);
	const level = sp.get("level");
	return {
		query,
		level: level === null ? undefined : Number(level),
		audience: "signed-in",
		notApplied: [],
	};
}

function cellOf(cells: GeoCell[], id: string): GeoCell {
	const c = cells.find((x) => x.division_id === id);
	if (!c) throw new Error(`no cell for ${id}`);
	return c;
}

async function cleanup() {
	const t = ids.countryAccountId;
	if (!t) return;
	await dr.execute(sql`DELETE FROM geo.impact_atom WHERE country_accounts_id = ${t}`);
	await dr.execute(sql`DELETE FROM geo.event_atom WHERE country_accounts_id = ${t}`);
	await dr.execute(sql`DELETE FROM geo.division_ancestor WHERE country_accounts_id = ${t}`);
	await dr.execute(sql`DELETE FROM geo.division_geom_cache WHERE country_accounts_id = ${t}`);
	await dr.execute(sql`DELETE FROM geo.refresh_log WHERE country_accounts_id = ${t}`);
	await dr.execute(sql`
		DELETE FROM human_category_presence WHERE record_id IN (
			SELECT id FROM disaster_records WHERE country_accounts_id = ${t})
	`);
	await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${t}`);
	await dr.execute(sql`DELETE FROM division WHERE country_accounts_id = ${t} AND level = 2`);
	await dr.execute(sql`DELETE FROM division WHERE country_accounts_id = ${t}`);
}

describe("human effects by location on the map (PD-DEC-172)", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		await cleanup();
		const t = ids.countryAccountId;
		for (const [id, parent, level, env, nat] of [
			[div.r1, null, 1, "0, 0, 10, 10", "R1"],
			[div.d1, div.r1, 2, "0, 0, 5, 5", "D1"],
			[div.d2, div.r1, 2, "5, 0, 10, 5", "D2"],
		] as const) {
			await dr.execute(sql`
				INSERT INTO division (id, parent_id, country_accounts_id, name, level, national_id, import_id, geom, bbox)
				VALUES (${id}, ${parent}, ${t}, ${JSON.stringify({ en: nat })}::jsonb, ${level}, ${nat}, ${nat.toLowerCase()},
					${sql.raw(`ST_MakeEnvelope(${env}, 4326)`)}, ${sql.raw(`ST_MakeEnvelope(${env}, 4326)`)})
			`);
		}
		for (const r of [rec.l, rec.g]) {
			await dr.execute(sql`
				INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date, end_date)
				VALUES (${r}, ${t}, 'published', '2020', '')
			`);
		}
		await dr.execute(sql`
			INSERT INTO human_category_presence (record_id, deaths, deaths_total, injured, injured_total, missing, missing_total)
			VALUES (${rec.l}, true, 10, true, 4, true, 2), (${rec.g}, true, 5, null, null, null, null)
		`);
		for (const [r, d] of [
			[rec.l, div.d1],
			[rec.l, div.d2],
			[rec.g, div.d1],
		]) {
			await dr.execute(sql`
				INSERT INTO disaster_records_division (disaster_record_id, division_id)
				VALUES (${r}, ${d})
			`);
		}
		await dr.execute(sql`
			INSERT INTO human_category_presence_division (record_id, division_id, deaths, deaths_total, missing, missing_total)
			VALUES (${rec.l}, ${div.d1}, true, 6, null, null), (${rec.l}, ${div.d2}, true, 3, null, null),
				(${rec.l}, null, true, 1, true, 2)
		`);
		await refreshGeoReadModel(t);
	});

	afterAll(async () => {
		await cleanup();
		await cleanupTestUser(ids);
	});

	it("gives each located division its own figure and keeps the remainder unplaced", async () => {
		const a = await atoms(rec.l, "deaths");
		const byDiv = Object.fromEntries(a.map((x) => [x.division_id ?? "none", x]));
		expect(a).toHaveLength(3);
		expect(Number(byDiv[div.d1].value)).toBe(6);
		expect(byDiv[div.d1].derivation).toBe("as_located");
		expect(Number(byDiv[div.d2].value)).toBe(3);
		expect(byDiv[div.d2].derivation).toBe("as_located");
		expect(Number(byDiv.none.value)).toBe(1);
		expect(byDiv.none.unattributed_reason).toBe("location_not_specified");
		// The atoms of the measure add up to the record total.
		expect(a.reduce((s, x) => s + Number(x.value), 0)).toBe(10);
	});

	it("keeps record attribution for a measure with no figures by location", async () => {
		const a = await atoms(rec.l, "injured");
		expect(a.map((x) => [x.division_id, Number(x.value), x.derivation])).toEqual(
			[
				[div.d1, 4, "as_recorded"],
				[div.d2, 4, "as_recorded"],
			].sort((x, y) => String(x[0]).localeCompare(String(y[0]))),
		);
	});

	it("keeps a figure entered only under not specified off every place", async () => {
		const a = await atoms(rec.l, "missing");
		expect(a).toHaveLength(1);
		expect(a[0].division_id).toBeNull();
		expect(Number(a[0].value)).toBe(2);
		expect(a[0].unattributed_reason).toBe("location_not_specified");

		const l2 = await getChoropleth(ids.countryAccountId, req({ measure: "missing", level: "2" }));
		for (const d of [div.d1, div.d2]) {
			expect(l2.cells.find((x) => x.division_id === d)?.value ?? 0).toBe(0);
		}
		// One record has an unplaced figure (the count is of records).
		expect(l2.unattributed.reasons.location_not_specified).toBe(1);
		const l1 = await getChoropleth(ids.countryAccountId, req({ measure: "missing", level: "1" }));
		expect(l1.cells.find((x) => x.division_id === div.r1)?.value ?? 0).toBe(0);

		const dossier = await getCountryDossier(ids.countryAccountId, req({}), "en");
		expect(dossier.cumulative.missing.value).toBe(2);
	});

	it("leaves a legacy record without locations unchanged", async () => {
		const a = await atoms(rec.g, "deaths");
		expect(a).toHaveLength(1);
		expect(a[0].division_id).toBe(div.d1);
		expect(Number(a[0].value)).toBe(5);
		expect(a[0].derivation).toBe("as_recorded");
		expect(a[0].unattributed_reason).toBeNull();
	});

	it("places located figures per division and adds them up at the parent", async () => {
		const l2 = await getChoropleth(ids.countryAccountId, req({ measure: "deaths", level: "2" }));
		expect(cellOf(l2.cells, div.d1).value).toBe(11); // L 6 + G 5
		expect(cellOf(l2.cells, div.d2).value).toBe(3);
		// L's remainder is reported unplaced, with its reason.
		expect(l2.unattributed.reasons.location_not_specified).toBe(1);
		// Located shares add up, so they do not raise the multi-area caption.
		expect(l2.caption).not.toMatch(/more than one area/);

		const l1 = await getChoropleth(ids.countryAccountId, req({ measure: "deaths", level: "1" }));
		const r1 = cellOf(l1.cells, div.r1);
		expect(r1.value).toBe(14); // L 6 + 3 (summed, not one share), G 5
		expect(r1.records_total).toBe(2);

		const inj = await getChoropleth(ids.countryAccountId, req({ measure: "injured", level: "1" }));
		expect(cellOf(inj.cells, div.r1).value).toBe(4); // whole-record value once
	});

	it("counts the whole record, remainder included, in the country total", async () => {
		const d = await getCountryDossier(ids.countryAccountId, req({}), "en");
		expect(d.cumulative.deaths.value).toBe(15); // L 10 + G 5
		expect(d.cumulative.injured.value).toBe(4);
	});
});
