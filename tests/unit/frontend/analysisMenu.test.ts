// The Analysis menu has one item per dashboard tab, in tab order, and each
// item opens its own tab (Alex, 2026-11-22).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DASHBOARD_VIEWS, viewFromSearch } from "~/frontend/analytics/dashboard/views";
import { parseDeltaQuery } from "~/utils/deltaQuery";

const source = readFileSync(join(__dirname, "../../../app/components/RegularMenuBar.tsx"), "utf-8");
const group = source.slice(source.indexOf('id: "analysis"'), source.indexOf('id: "geoportal"'));
const items = [...group.matchAll(/msg: "([^"]+)",?\s*\}?\),?\s*"(\/analytics[^"]*)"/g)].map((m) => ({
	label: m[1],
	href: m[2],
}));

const viewOf = (href: string) => {
	const params = new URLSearchParams(href.split("?")[1] ?? "");
	return viewFromSearch(params, parseDeltaQuery(params).query);
};

describe("Analysis menu", () => {
	it("lists the four dashboard tabs in tab order", () => {
		expect(items.map((i) => i.label)).toEqual([
			"Disaster impacts",
			"Hazardous events",
			"Disaster events",
			"Sectors",
		]);
	});

	it("opens each item on its own tab", () => {
		expect(items.map((i) => viewOf(i.href))).toEqual([...DASHBOARD_VIEWS]);
	});

	it("links to the dashboard itself, not the old redirecting paths", () => {
		for (const i of items) expect(i.href.split("?")[0]).toBe("/analytics");
	});
});
