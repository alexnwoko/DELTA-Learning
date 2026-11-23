import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { markHydrated } from "~/utils/hydrated";

describe("data-hydrated marker (release 20)", () => {
	it('sets data-hydrated="true" on the root element', () => {
		const doc = { documentElement: { dataset: {} as DOMStringMap } } as unknown as Document;
		markHydrated(doc);
		expect(doc.documentElement.dataset.hydrated).toBe("true");
	});
	it("is set from a root useEffect, so only after hydration", () => {
		const root = readFileSync("app/root.tsx", "utf8");
		expect(root).toMatch(/useEffect\(\(\) => markHydrated\(\), \[\]\)/);
	});
});
