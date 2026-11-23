import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Release 19 check: the "Now showing" line (UX-5) took a line above the
// filter bar; hiding it after 10 s moved the bar 44 px under an open hazard
// list, and a mouse click could land on the wrong option. It must float and
// take no room in the page.
describe("What changed (UX-5) takes no room in the page", () => {
	const src = readFileSync("app/frontend/analytics/dashboard/DashboardTools.tsx", "utf8");
	const tag = src.slice(src.indexOf("export function WhatChanged")).match(/<p role="status"[^>]*>/)![0];
	it("is a fixed, floating status line", () => {
		expect(tag).toMatch(/\bfixed\b/);
		expect(tag).toMatch(/\bbottom-4\b/);
		expect(tag).toContain('role="status"');
	});
});
