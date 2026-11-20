import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// PD-DEC-101: the PrimeReact Lara theme redefines --focus-ring as a box-shadow
// and loads last, so DELTA draws its focus ring from --ict-focus-ring.
const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const tokenValue = (css: string, name: string) =>
	css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();

describe("focus ring colour (WCAG 2.4.7, PD-DEC-101)", () => {
	const map = read("app/styles/ict-design-map.css");

	it("--ict-focus-ring is a colour, equal to ICT's --focus-ring", () => {
		const ours = tokenValue(map, "--ict-focus-ring");
		const ict = tokenValue(read("_docs/design/tokens.css"), "--focus-ring");
		expect(ours).toMatch(/^#[0-9a-fA-F]{6}$/);
		expect(ours?.toLowerCase()).toBe(ict?.toLowerCase());
	});

	it("the brand focus ring resolves through --ict-focus-ring", () => {
		expect(tokenValue(map, "--delta-brand-focus-ring")).toBe(
			"var(--ict-focus-ring)",
		);
	});

	it("no DELTA style or component reads Lara's --focus-ring", () => {
		const files = (dir: string): string[] =>
			readdirSync(join(ROOT, dir)).flatMap((name) => {
				const rel = `${dir}/${name}`;
				if (statSync(join(ROOT, rel)).isDirectory()) return files(rel);
				return /\.(css|tsx?)$/.test(name) ? [rel] : [];
			});
		const offenders = files("app").filter((f) =>
			/var\(--focus-ring\)/.test(read(f)),
		);
		expect(offenders).toEqual([]);
	});
});
