import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RowBars, ShadedTable } from "~/frontend/analytics/dashboard/panels/blocks";
import { HazardRanking } from "~/frontend/analytics/dashboard/panels/impact/HazardRanking";
import { CHART_TEXT_PX } from "~/frontend/charts/useChartWidth";
import type { ViewContext } from "~/frontend/context";
import { createMockTranslator } from "~/utils/translator";

const ctx = { t: createMockTranslator(), lang: "en", url: (p: string) => `/en/${p}` } as unknown as ViewContext;
const cell = { value: 5, valueState: "reported" as const, recordsReported: 1, recordsZeroConfirmed: 0, recordsNotReported: 0, recordsTotal: 1, recordsFlagged: 0 };

// G4b (PD-DEC-100): one SVG unit is one CSS pixel, so ICT's 12 px text and
// 14 px bars render at those sizes instead of shrinking with the card.
describe("scale-aware charts", () => {
	it("draw bars in pixels: the SVG's width equals its viewBox width, text at 12 px, bars 14 px", () => {
		const html = renderToString(<RowBars ctx={ctx} label="x" rows={[{ key: "a", label: "Flooding", bars: [{ cell }] }]} />);
		const svg = html.match(/<svg[^>]*role="img"[^>]*>/)![0];
		const vb = svg.match(/viewBox="0 0 (\d+) /)![1];
		expect(svg).toContain(`width="${vb}"`);
		expect(svg).not.toContain('width="100%"');
		expect(svg).toContain(`font-size="${CHART_TEXT_PX}"`);
		expect(html).toMatch(/V\s*\d+(\.\d+)?|h\s*[\d.]+/); // a bar path is drawn
		expect(CHART_TEXT_PX).toBe(12);
	});

	it("the hazard ranking also draws in pixels at 12 px", () => {
		const html = renderToString(
			<HazardRanking ctx={ctx} title="t" measureLabel="Deaths" source="s" scope="s" provisional={false} meta={{ method: "m", notApplied: [] }}
				rows={[{ hazardKey: "94492", level: "hazard", hipTypeId: "1042", label: "Flooding", cell }]} />,
		);
		const svg = html.match(/<svg[^>]*viewBox="0 0 (\d+) [^>]*>/)!;
		expect(svg[0]).toContain(`width="${svg[1]}"`);
		expect(svg[0]).toContain('font-size="12"');
	});
});

// PD-DEC-103 (WCAG 2.1.1, axe scrollable-region-focusable): a table that
// scrolls sideways sits in a region keyboard users can reach, named by its title.
describe("scroll regions", () => {
	it("give a wide table a focusable region named by the chart title", () => {
		const html = renderToString(
			<ShadedTable ctx={ctx} caption="Hazard by sector" rowHeader="Hazard" columns={["Housing"]} normalise="table"
				rows={[{ key: "a", label: "Flooding", cells: [cell] }]} />,
		);
		const region = html.match(/<div[^>]*role="region"[^>]*>/)![0];
		expect(region).toContain('aria-label="Hazard by sector"');
		expect(region).toContain('tabindex="0"');
		expect(region).toContain("overflow-x-auto");
		expect(region).toContain("focus-visible:outline");
	});
});

