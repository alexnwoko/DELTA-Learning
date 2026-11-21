import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// G7: the ICT design guardrails on the existing data-entry forms, which stay
// for BETA while the new steppers are left out (PD-DEC-116).
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("every data-entry route has a page title (WCAG 2.4.2)", () => {
	const routes = [
		"app/routes/$lang+/hazardous-event+/$id.tsx",
		"app/routes/$lang+/hazardous-event+/edit.$id.tsx",
		"app/routes/$lang+/hazardous-event+/csv-import.tsx",
		"app/routes/$lang+/disaster-event+/$id.tsx",
		"app/routes/$lang+/disaster-event+/edit.$id.tsx",
		"app/routes/$lang+/disaster-event+/csv-import.tsx",
		"app/routes/$lang+/disaster-record+/$id.tsx",
		"app/routes/$lang+/disaster-record+/csv-import.tsx",
		"app/routes/$lang+/disaster-record+/edit-sub.$disRecId+/human-effects+/_index.tsx",
		"app/routes/$lang+/disaster-record+/edit-sub.$disRecId+/damages+/_index.tsx",
		"app/routes/$lang+/disaster-record+/edit-sub.$disRecId+/losses+/_index.tsx",
		"app/routes/$lang+/disaster-record+/edit-sub.$disRecId+/disruptions+/_index.tsx",
	];
	for (const file of routes) {
		it(file, () => {
			const src = read(file);
			expect(src).toMatch(/export const meta: MetaFunction/);
			expect(src).toMatch(/title: htmlTitle\(/);
		});
	}
});

describe("controls have names and no nested interactive elements", () => {
	it("table actions are single links styled as icon buttons", () => {
		const src = read("app/frontend/form/action_links.tsx");
		expect(src).not.toMatch(/<LangLink[^>]*>\s*<button/);
		expect(src.match(/className="mg-button mg-button-table"/g)).toHaveLength(2);
	});

	it("disaster event dropdown labels point at the focus input", () => {
		const src = read("app/frontend/disaster-event/DisasterEventForm.tsx");
		for (const id of [
			"hazardTypeObserved",
			"hazardClusterObserved",
			"specificHazardObserved",
		]) {
			expect(src).toContain(`htmlFor="${id}Input"`);
			expect(src).toContain(`inputId="${id}Input"`);
		}
		expect(src).toContain("htmlFor={`${prefix}FormatInput`}");
		expect(src).toContain('htmlFor="disasterEventId"');
		expect(src).toContain('id="disasterEventId"');
	});

	it("the disaster event step bar drops the invalid tab roles", () => {
		const src = read("app/frontend/disaster-event/DisasterEventForm.tsx");
		expect(src).toContain('nav: { role: "none" }');
		expect(src).toContain('"aria-controls": undefined');
	});

	it("the human effects table select has a name and no hex colour", () => {
		const src = read(
			"app/routes/$lang+/disaster-record+/edit-sub.$disRecId+/human-effects+/_index.tsx",
		);
		expect(src).toMatch(/name="tbl"\s+aria-label=/);
		expect(src).not.toContain("#00afae");
	});
});

describe("the form bridge covers the rest of the legacy screens", () => {
	const css = read("app/styles/ict-forms-bridge.css");
	it("drops the tinted page band and uses the page-title role (GR-050)", () => {
		expect(css).toMatch(
			/\[data-ict-forms\] \.dts-page-title \{\s*background-color: transparent;/,
		);
		expect(css).toMatch(/\.dts-heading-1 \{\s*font-size: 20px;/);
	});
	it("gives legacy tables 40px rows and horizontal dividers (GR-074)", () => {
		expect(css).toMatch(
			/\.dts-table td \{\s*height: 40px;\s*padding: 0 16px;\s*border: 0;\s*border-bottom: 1px solid var\(--border-subtle\);/,
		);
	});
	it("makes table action buttons 32px (GR-032)", () => {
		expect(css).toMatch(/min-width: 32px;\s*min-height: 32px;/);
	});
	it("uses tokens only, no hex colours (GR-018)", () => {
		const g7 = css.slice(css.indexOf("G7:"));
		expect(g7).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
	});
});
