import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { GeoFilterBar } from "~/frontend/geoportal/GeoFilterBar";
import { selectedHazardName } from "~/frontend/geoportal/filterBarState";
import { DEFAULT_QUERY } from "~/utils/deltaQuery";
import { scopeLabel } from "~/utils/mapState";
import en from "../../../locales/app/en.json";

// PD-DEC-159 smoke check (release 19): en.json overrode the renamed msg
// defaults, so the screen still said "HIPs type". Render with the English
// catalogue, as the app does, so a translation can never undo a rename.
const catalogue = new Map((en as { id: string; translation: string }[]).map((e) => [e.id, e.translation]));
const t = ({ code, msg }: { code: string; msg: string }, r?: Record<string, unknown>) =>
	(catalogue.get(code) ?? msg).replace(/\{(\w+)\}/g, (_, k) => String(r?.[k] ?? `{${k}}`));

const tree = {
	types: [{ id: "1037", name: "Biological", recordCount: 4, recordCountSubtree: 4 }],
	clusters: [{ id: "c1", typeId: "1037", name: "Infectious", recordCount: 4, recordCountSubtree: 4 }],
	hazards: [],
};

describe("filter bar labels through the English catalogue", () => {
	const html = renderToString(
		<GeoFilterBar
			layout="row"
			query={{ ...DEFAULT_QUERY, where: { ...DEFAULT_QUERY.where, hazard: { typeId: "1037" } } }}
			level={1}
			levels={[1]}
			canReview={false}
			onChange={() => {}}
			dimensionControl="none"
			measures={null}
			levelControl={false}
			years={{ min: 2000, max: 2024 }}
			hazardTree={tree as never}
			t={t as never}
		/>,
	);
	it('reads "Hazard type" and "Hazard cluster", never "HIPs"', () => {
		expect(html).toContain(">Hazard type<");
		expect(html).toContain(">Hazard cluster<");
		expect(html).not.toContain("HIPs type");
		expect(html).not.toContain("HIPs cluster");
	});
});

describe("map caption names the hazard filter", () => {
	it("takes the most specific hazard name", () => {
		const q = { ...DEFAULT_QUERY, where: { ...DEFAULT_QUERY.where, hazard: { typeId: "1037", clusterId: "c1" } } };
		expect(selectedHazardName(q, tree)).toBe("Infectious");
		expect(selectedHazardName(DEFAULT_QUERY, tree)).toBeNull();
	});
	it('says "Hazard: Biological", not "all hazards", when filtered', () => {
		const label = scopeLabel({ tenant: "Ecuador", fromDate: null, toDate: null, hazard: "Biological", audience: "public" });
		expect(label.text).toContain("Hazard: Biological");
		expect(label.text).not.toContain("all hazards");
	});
});
