import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { RowBars, ShadedTable, SHADE_STEPS } from "~/frontend/analytics/dashboard/panels/blocks";
import type { ViewContext } from "~/frontend/context";
import { createMockTranslator } from "~/utils/translator";

// PD-DEC-157 and 158 (Alex, 2026-11-23): charts draw no zero or no-data item.
const ctx = { t: createMockTranslator(), lang: "en", url: (p: string) => `/en/${p}` } as unknown as ViewContext;
const rep = (v: number) => ({ value: v, valueState: "reported" as const, recordsReported: 1, recordsZeroConfirmed: 0, recordsNotReported: 0, recordsTotal: 1, recordsFlagged: 0 });
const zero = { value: 0, valueState: "zero_confirmed" as const, recordsReported: 0, recordsZeroConfirmed: 1, recordsNotReported: 0, recordsTotal: 1, recordsFlagged: 0 };
const none = { value: null, valueState: "not_reported" as const, recordsReported: 0, recordsZeroConfirmed: 0, recordsNotReported: 1, recordsTotal: 1, recordsFlagged: 0 };
const svgOf = (h: string) => h.match(/<svg[\s\S]*?<\/svg>/)![0];

describe("RowBars draws no zero or no-data item", () => {
	it("leaves out rows with no figure above zero and says so", () => {
		const h = renderToString(
			<RowBars ctx={ctx} label="x" rows={[
				{ key: "a", label: "Alpha", bars: [{ cell: rep(5) }] },
				{ key: "b", label: "Beta", bars: [{ cell: zero }] },
				{ key: "c", label: "Gamma", bars: [{ cell: none }] },
			]} />,
		).replace(/<!-- -->/g, "");
		const svg = svgOf(h);
		expect(svg).toContain("Alpha");
		expect(svg).not.toContain("Beta");
		expect(svg).not.toContain("Gamma");
		expect(svg).not.toContain("No data");
		expect(h).toContain("2 items with no reported figure not shown (3 in all).");
	});

	it("says only that nothing has a figure when every row is left out", () => {
		const h = renderToString(
			<RowBars ctx={ctx} label="x" rows={[{ key: "b", label: "Beta", bars: [{ cell: zero }] }]} />,
		).replace(/<!-- -->/g, "");
		expect(h).toContain("No item in scope has a reported figure.");
		expect(h).not.toContain("not shown");
	});

	it("drops a multi-series row only when every slot is empty; an empty slot draws nothing", () => {
		const s = [{ name: "Destroyed", fill: "#111" }, { name: "Damaged", fill: "#222" }];
		const h = renderToString(
			<RowBars ctx={ctx} label="x" series={s} rows={[
				{ key: "a", label: "Flood", bars: [{ series: s[0], cell: rep(4) }, { series: s[1], cell: none }] },
				{ key: "b", label: "Storm", bars: [{ series: s[0], cell: zero }, { series: s[1], cell: none }] },
			]} />,
		);
		const svg = svgOf(h.replace(/<ul[\s\S]*?<\/ul>/, ""));
		expect(svg).toContain("Flood");
		expect(svg).not.toContain("Storm");
		expect(svg).not.toContain("Damaged:");
		expect(svg.match(/<path/g)?.length).toBe(1);
	});

	it("keeps ordered categories in their order", () => {
		const h = svgOf(renderToString(
			<RowBars ctx={ctx} label="x" order="given" rows={[
				{ key: "0", label: "0-4", bars: [{ cell: rep(1) }] },
				{ key: "1", label: "5-17", bars: [{ cell: zero }] },
				{ key: "2", label: "18-64", bars: [{ cell: rep(9) }] },
				{ key: "3", label: "65+", bars: [{ cell: rep(3) }] },
			]} />,
		));
		const at = (l: string) => h.indexOf(`>${l}<`);
		expect(at("5-17")).toBe(-1);
		expect(at("0-4")).toBeLessThan(at("18-64"));
		expect(at("18-64")).toBeLessThan(at("65+"));
	});
});

describe("ShadedTable shows no zero or no-data item", () => {
	const h = renderToString(
		<ShadedTable ctx={ctx} caption="c" rowHeader="Hazard" normalise="table"
			columns={["Housing", "Health", "Energy"]}
			rows={[
				{ key: "a", label: "Flood", cells: [rep(10), none, none] },
				{ key: "b", label: "Storm", cells: [rep(1), rep(2), zero] },
				{ key: "c", label: "Drought", cells: [zero, none, none] },
			]} />,
	).replace(/<!-- -->/g, "");
	const table = h.match(/<table[\s\S]*?<\/table>/)![0];

	it("drops rows and columns with no figure above zero", () => {
		expect(table).not.toContain("Drought");
		expect(table).not.toContain("Energy");
		expect(table).toContain("Flood");
		expect(table).toContain("Health");
	});

	it("leaves an empty cell blank with no tint, never the lightest shade", () => {
		const flood = table.match(/<tr>(?:(?!<\/tr>)[\s\S])*Flood[\s\S]*?<\/tr>/)![0];
		const cells = flood.match(/<td[^>]*>[^<]*<\/td>/g)!;
		const blank = cells[1];
		expect(blank).toMatch(/<td[^>]*><\/td>/);
		expect(blank).not.toContain("background");
		expect(blank).not.toContain(SHADE_STEPS[0]);
		expect(table).not.toContain("No data");
		expect(table).not.toContain("Zero, confirmed");
	});
});

describe("ShadedTable with nothing to show", () => {
	it("says so in one line, with no empty table", () => {
		const h = renderToString(
			<ShadedTable ctx={ctx} caption="c" rowHeader="Hazard" normalise="table" columns={["Housing"]}
				rows={[{ key: "a", label: "Flood", cells: [zero] }]} />,
		);
		expect(h).toContain("No item in scope has a reported figure.");
		expect(h).not.toContain("<table");
		expect(h).not.toContain("left blank or not shown");
	});
});
