import { describe, expect, it } from "vitest";
import { withoutGapCodes } from "~/frontend/analytics/dashboard/plainWords";

describe("internal gap codes off the screen (change request tracker DI-02, SEC-04)", () => {
	it("drops the code and keeps the sentence", () => {
		expect(withoutGapCodes("Not shown: monetary convention pending (G-06).")).toBe("Not shown: monetary convention pending.");
		expect(withoutGapCodes("Value state per sector; money is not shown (G-06); losses and damages are never merged")).toBe(
			"Value state per sector; money is not shown; losses and damages are never merged",
		);
		expect(withoutGapCodes("No code here.")).toBe("No code here.");
	});
});
