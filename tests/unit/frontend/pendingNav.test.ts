import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rebaseOnPending, stateFromSearch } from "~/frontend/analytics/dashboard/pendingNav";
import { searchFor } from "~/frontend/analytics/dashboard/views";

// Release 20 (PMO): the menu sent the reader to Disaster events; while its
// loader ran, the old Disaster impacts page was on screen, and a move built
// from it could undo the menu's choice.
describe("go() reads from the pending location", () => {
	const shown = stateFromSearch("");
	const pending = stateFromSearch("?dim=disaster_event");

	it("reads the pending view and query from the URL as the loader does", () => {
		expect(shown.view).toBe("disaster_impact");
		expect(pending.view).toBe("disaster_event");
		expect(stateFromSearch("?view=sectors").view).toBe("sectors");
	});

	it("keeps the menu's view when a field commits a filter meanwhile", () => {
		const changed = { ...shown, query: { ...shown.query, where: { ...shown.query.where, time: { from: "2015" } } } };
		const r = rebaseOnPending(changed, shown, pending);
		expect(r.view).toBe("disaster_event");
		expect(r.query.where.time?.from).toBe("2015");
		expect(searchFor(r.query, r.view, r.sfm).get("dim")).toBe("disaster_event");
	});

	it("applies an explicit view change on top of the pending filters", () => {
		const loading = stateFromSearch("?dim=disaster_event&hipType=1037");
		const r = rebaseOnPending({ ...shown, view: "sectors" }, shown, loading);
		expect(r.view).toBe("sectors");
		expect(r.query.where.hazard?.typeId).toBe("1037");
	});

	it("lets an explicit choice win even when it equals the page on screen", () => {
		// Disaster events is loading; the reader clicks the shown Disaster impacts tab to go back.
		expect(rebaseOnPending(shown, shown, pending, { view: true }).view).toBe("disaster_impact");
		// The Sendai toggle set back to what is shown, while a view with it on loads.
		const sfmOn = stateFromSearch("?dim=disaster_event&sfm=1");
		expect(rebaseOnPending(shown, shown, sfmOn, { sfm: true }).sfm).toBe(false);
	});

	it("applies a hazard choice made while another hazard loads (the later choice wins)", () => {
		const loading = stateFromSearch("?hipType=1042");
		const chosen = { ...shown, query: { ...shown.query, where: { ...shown.query.where, hazard: { typeId: "1037" } } } };
		const r = rebaseOnPending(chosen, shown, loading);
		expect(r.query.where.hazard?.typeId).toBe("1037");
		// Choosing "All hazards" while a hazard loads is a choice too.
		const cleared = { ...shown, query: { ...shown.query, where: { ...shown.query.where, hazard: undefined } } };
		expect(rebaseOnPending(cleared, shown, loading).query.where.hazard).toBeUndefined();
	});

	it("changes nothing when no navigation is loading", () => {
		const next = { ...shown, view: "hazardous_event" as const };
		expect(rebaseOnPending(next, shown, null)).toBe(next);
	});
});

describe("the loading line takes no room in the page", () => {
	const src = readFileSync("app/routes/$lang+/analytics+/_index.tsx", "utf8");
	const tag = src.match(/<div[^>]*data-loading-line[^>]*\/>/)![0];
	it("is a fixed, hidden-from-readers line with a status for screen readers", () => {
		expect(tag).toMatch(/\bfixed\b/);
		expect(tag).toMatch(/\bh-\[3px\]/);
		expect(tag).toContain('aria-hidden="true"');
		expect(src).toContain('aria-busy={pending ? true : undefined}');
	});
});
