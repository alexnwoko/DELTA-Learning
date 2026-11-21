import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoticeBanner } from "~/frontend/components/NoticeBanner";

// G8 (PD-DEC-129): ICT guardrails left on the Geoportal and Analysis screens.
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("NoticeBanner (DESIGN.md Message banner, GR-093)", () => {
	it("has a status fill and border, radius-lg, 12px 16px padding and a 16px icon", () => {
		const html = renderToString(
			<NoticeBanner tone="warning" role="note">
				Provisional
			</NoticeBanner>,
		);
		expect(html).toContain("bg-warn-bg");
		expect(html).toContain("border-warn-border");
		expect(html).toContain("rounded-lg");
		expect(html).toContain("px-4 py-3");
		expect(html).toContain('width="16"');
		expect(html).toContain('role="note"');
	});
	it("the error tone is an alert", () => {
		expect(
			renderToString(<NoticeBanner tone="error">Not saved</NoticeBanner>),
		).toContain('role="alert"');
	});
});

describe("no left-border notice strips remain on Analysis and Geoportal", () => {
	for (const file of [
		"app/routes/$lang+/geoportal+/_index.tsx",
		"app/frontend/analytics/dashboard/DashboardShell.tsx",
		"app/frontend/analytics/dashboard/AboutTheData.tsx",
	]) {
		it(file, () => {
			expect(read(file)).not.toMatch(/border-(l|s)-4/);
		});
	}
});

describe("Geoportal tabs and segmented buttons (GR-078, GR-103)", () => {
	const geo = read("app/routes/$lang+/geoportal+/_index.tsx");
	const bar = read("app/frontend/geoportal/GeoFilterBar.tsx");
	it("tabs are pills with an inset selected state, no underline or ink fill", () => {
		expect(geo).not.toContain("data-[selected]:border-b-2");
		expect(bar).not.toContain("data-[selected]:bg-data-dashboard-ink");
		expect(bar).toMatch(
			/const DIMENSION_BUTTON =\n\t"[^"]*data-\[selected\]:bg-inset/,
		);
	});
	it("view toggles select with inset, not the accent fill", () => {
		expect(geo).not.toContain("data-[selected]:bg-brand-interactive");
	});
});
