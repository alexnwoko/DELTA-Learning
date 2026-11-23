import { describe, expect, it, afterEach } from "vitest";
import {
	startDashboardWarmUp,
	stopDashboardWarmUp,
	warmMinRecords,
	WARM_AUDIENCES,
} from "~/backend.server/models/analytics/dashboard/dashboardWarm.server";

describe("dashboard warm-up switch (PD-DEC-153)", () => {
	afterEach(() => stopDashboardWarmUp());

	it("stays off in tests and local runs unless asked", () => {
		expect(startDashboardWarmUp({ NODE_ENV: "test" })).toBe(false);
		expect(startDashboardWarmUp({ NODE_ENV: "development" })).toBe(false);
	});
	it("is on in production unless DASHBOARD_WARM=off", () => {
		expect(startDashboardWarmUp({ NODE_ENV: "production", DASHBOARD_WARM: "off" })).toBe(false);
		expect(startDashboardWarmUp({ NODE_ENV: "production" })).toBe(true);
	});
	it("starts once", () => {
		expect(startDashboardWarmUp({ DASHBOARD_WARM: "on" })).toBe(true);
		expect(startDashboardWarmUp({ DASHBOARD_WARM: "on" })).toBe(false);
	});
	it("warms countries of 20,000 records or more by default", () => {
		expect(warmMinRecords(undefined)).toBe(20000);
		expect(warmMinRecords("5000")).toBe(5000);
		expect(warmMinRecords("x")).toBe(20000);
	});
	it("warms the default view for public, signed-in and reviewers", () => {
		expect(WARM_AUDIENCES.map((a) => [a.audience, a.search])).toEqual([
			["public", ""],
			["signed-in", ""],
			["reviewer-provisional", "basis=provisional"],
		]);
	});
});
