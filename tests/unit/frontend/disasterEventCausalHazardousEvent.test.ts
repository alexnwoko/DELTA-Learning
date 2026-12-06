import { describe, expect, it } from "vitest";
import { causalHazardousEventId } from "~/frontend/disaster-event/DisasterEventForm";

describe("disaster event: hazardous event comes from the triggering list", () => {
	it("uses the first triggering (causal) hazardous event", () => {
		expect(
			causalHazardousEventId([{ id: "he-cause-1" }, { id: "he-cause-2" }]),
		).toBe("he-cause-1");
	});

	it("is empty when no triggering hazardous event is linked", () => {
		expect(causalHazardousEventId([])).toBe("");
	});
});
