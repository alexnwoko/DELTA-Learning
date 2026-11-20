import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WCAG 2.4.7 on the data-entry forms (PD-DEC-105 follow-up): every select
// matches :read-only, so a focus rule filtered by :not(:read-only) never
// reached selects; and the focus rule must outweigh the base field rule.
const css = readFileSync(
	join(process.cwd(), "app/styles/ict-forms-bridge.css"),
	"utf8",
);
// Selectors are matched with whitespace removed, so formatting cannot break the test.
const flat = css.replace(/\s+/g, "");
const block = (selectorPart: string) => {
	const i = css.indexOf(selectorPart);
	return i < 0 ? "" : css.slice(i, css.indexOf("}", i));
};

describe("ICT form bridge focus (DESIGN.md Input and field)", () => {
	it("selects get the focus style without a :read-only filter", () => {
		expect(flat).not.toMatch(/select:focus-visible:not\(:read-only\)/);
		expect(flat).toMatch(
			/select:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="file"\]\):focus-visible:not\(:disabled\)/,
		);
	});

	it("text and date inputs repeat the base :not() list so the accent border wins", () => {
		expect(flat).toMatch(
			/input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="file"\]\):focus-visible:not\(:read-only\)/,
		);
	});

	it("the focus rule draws the accent border and the inset ring", () => {
		const rule = block(":focus-visible:not(:disabled) {");
		expect(rule).toContain("border-color: var(--accent);");
		expect(rule).toContain("box-shadow: inset 0 0 0 1px var(--accent);");
	});
});
