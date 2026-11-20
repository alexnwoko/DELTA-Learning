import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PairedColumns } from "~/frontend/analytics/dashboard/panels/sendai/sendaiSection";
import type { ViewContext } from "~/frontend/context";
import { createMockTranslator } from "~/utils/translator";

const ctx = {
	t: createMockTranslator(),
	lang: "en",
	url: (p: string) => `/en/${p}`,
} as unknown as ViewContext;
const base = {
	recordsReported: 0,
	recordsZeroConfirmed: 0,
	recordsNotReported: 1,
	recordsTotal: 1,
	recordsFlagged: 0,
};
const notReported = {
	...base,
	value: null,
	valueState: "not_reported" as const,
};
const zero = {
	...base,
	value: 0,
	valueState: "zero_confirmed" as const,
	recordsZeroConfirmed: 1,
	recordsNotReported: 0,
};
const series: [{ name: string; fill: string }, { name: string; fill: string }] =
	[
		{ name: "Destroyed", fill: "#000" },
		{ name: "Damaged", fill: "#111" },
	];
const empty = "No damaged or destroyed dwellings reported by year.";

// PD-DEC-88 and ICT's empty-state rule: no yearly value is no data, not zero,
// so the chart says so in one line instead of drawing a bare axis.
describe("Sendai per-year columns with no data", () => {
	it("show one line and no chart when there are no years", () => {
		const html = renderToString(
			<PairedColumns
				ctx={ctx}
				label="B-2"
				emptyText={empty}
				rows={[]}
				series={series}
			/>,
		);
		expect(html).toContain(empty);
		expect(html).not.toContain("<svg");
	});

	it("show the line when every year is not reported", () => {
		const html = renderToString(
			<PairedColumns
				ctx={ctx}
				label="B-2"
				emptyText={empty}
				rows={[{ year: 2020, cells: [notReported, notReported] }]}
				series={series}
			/>,
		);
		expect(html).toContain(empty);
		expect(html).not.toContain("<svg");
	});

	it("still draw the chart when a year reports a confirmed zero", () => {
		const html = renderToString(
			<PairedColumns
				ctx={ctx}
				label="B-2"
				emptyText={empty}
				rows={[{ year: 2020, cells: [zero, notReported] }]}
				series={series}
			/>,
		);
		expect(html).not.toContain(empty);
		expect(html).toContain('role="img"');
		expect(html).toContain("2020");
	});
});
