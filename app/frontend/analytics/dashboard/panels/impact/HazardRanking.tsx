// Disaster impact panel 4: hazard ranking (layout P5), a sorted lollipop
// per HIPs type. The chart draws only hazards with a reported figure above
// zero, the 10 largest (Alex, 2026-11-22 and 23: no zero or no-data rows in
// charts); the data table and the download keep every hazard with its state. Each hazard carries its name and
// its identity colour on the dot; the stems share one neutral ink (NFR-094).
import { CHART_TEXT_PX, useChartWidth } from "~/frontend/charts/useChartWidth";
import { ChartFrame } from "~/frontend/charts/ChartFrame";
import type { ViewContext } from "~/frontend/context";
import type { HazardRankingRow, PanelMeta } from "~/utils/dashboard/impactPanels";
import { hazardColour } from "~/utils/hazardIdentity";
import { cellRow, cellText, panelNotes, type PanelExport } from "../../panelCell";
import { DASHBOARD_RAMP } from "~/frontend/charts/sectionPalette";
import { UX } from "~/frontend/uxFeatures";
import { rowFilter } from "../blocks";

/** Splits a hazard name over at most two lines of about `max` characters. */
export function wrapLabel(label: string, max = 22): [string, string?] {
	if (label.length <= max) return [label];
	const cut = label.lastIndexOf(" ", max);
	const first = cut > 0 ? label.slice(0, cut) : label.slice(0, max);
	const rest = label.slice(first.length).trim();
	return [first, rest.length > max ? `${rest.slice(0, max - 1)}…` : rest];
}

const ROW = 46;
/** The chart draws the largest hazards only (Alex, 2026-11-22); the download keeps every row. */
export const HAZARD_TOP_N = 10;
const LABEL_W = 150;
/** Design width before the card is measured; the chart then draws at the card's width (G4b). */
const WIDTH = 360;

/** A hazard the chart draws: a reported figure above zero. */
export function hasFigure(r: HazardRankingRow): boolean {
	return r.cell.valueState === "reported" && r.cell.value !== null && r.cell.value > 0;
}

/** Reported figures first, largest first; every other state after them. */
export function rankHazards(rows: HazardRankingRow[]): HazardRankingRow[] {
	const drawn = (r: HazardRankingRow) => r.cell.valueState === "reported" && r.cell.value !== null;
	return [...rows].sort((a, b) => {
		if (drawn(a) !== drawn(b)) return drawn(a) ? -1 : 1;
		if (drawn(a)) return (b.cell.value as number) - (a.cell.value as number);
		return a.label.localeCompare(b.label);
	});
}

/** Panel 4's rows and notes, for its frame and the page-level CSV. */
export function rankingExport(rows: HazardRankingRow[], meta: PanelMeta): PanelExport {
	return { rows: rankHazards(rows).map((r) => cellRow(r.label, r.cell)), method: meta.method, notes: panelNotes(meta) };
}

export interface HazardRankingProps {
	ctx: ViewContext;
	title: string;
	measureLabel: string;
	rows: HazardRankingRow[];
	meta: PanelMeta;
	source: string;
	scope: string;
	provisional: boolean;
}

export function HazardRanking({
	ctx,
	title,
	measureLabel,
	rows,
	meta,
	source,
	scope,
	provisional,
}: HazardRankingProps) {
	const all = rankHazards(rows);
	const ranked = all.filter(hasFigure).slice(0, HAZARD_TOP_N);
	const max = Math.max(
		1,
		...ranked.map((r) => (r.cell.valueState === "reported" && r.cell.value ? r.cell.value : 0)),
	);
	const { rows: exportRows, notes } = rankingExport(rows, meta);
	const [boxRef, width] = useChartWidth(WIDTH);

	return (
		<ChartFrame
			ctx={ctx}
			title={title}
			rows={exportRows}
			meta={{ source, scope, method: meta.method, basis: provisional ? "provisional" : "published", notes }}
		>
			<div ref={boxRef} className="flex w-full min-w-0 flex-col gap-1">
				<span className="text-sm text-brand-text-muted">{measureLabel}</span>
				{/* One SVG, so the exported picture matches the screen. */}
				<svg
					viewBox={`0 0 ${width} ${ranked.length * ROW + 4}`}
					width={width}
					height={ranked.length * ROW + 4}
					preserveAspectRatio="xMinYMin meet"
					role="img"
					aria-label={ranked.map((r) => `${r.label}: ${cellText(ctx, r.cell)}`).join("; ")}
					fontSize={CHART_TEXT_PX}
				// Chart geometry runs left to right in every language, so labels at x = 0 stay inside in Arabic (G4b right-to-left check).
				direction="ltr"
					className="block max-w-full"
				>
					{ranked.map((r, i) => {
						const y = i * ROW + 4;
						const value = r.cell.valueState === "reported" ? r.cell.value : null;
						const [line1, line2] = wrapLabel(r.label);
						const stemEnd = LABEL_W + 4 + (value ? (value / max) * Math.max(40, width - LABEL_W - 80) : 0);
						return (
							<g
								key={r.hazardKey}
								// UX-3: the dashboard turns a click on a ranked hazard into the page filter.
								data-filter-kind={UX[3] && rowFilter("hazard", r.hipTypeId) ? "hazard" : undefined}
								data-filter-id={UX[3] && rowFilter("hazard", r.hipTypeId) ? r.hipTypeId : undefined}
								style={UX[3] && rowFilter("hazard", r.hipTypeId) ? { cursor: "pointer" } : undefined}
							>
								<text x={0} y={y + 12} fill="currentColor" fontWeight={500}>
									<tspan x={0}>{line1}</tspan>
									{line2 && (
										<tspan x={0} dy={14}>
											{line2}
										</tspan>
									)}
								</text>
								{value !== null && value > 0 ? (
									<>
										<line x1={LABEL_W + 4} x2={stemEnd} y1={y + 12} y2={y + 12} stroke={DASHBOARD_RAMP[2]} strokeWidth={2} />
										<circle cx={stemEnd} cy={y + 12} r={5} fill={hazardColour(r.hipTypeId)} />
										<text x={stemEnd + 9} y={y + 16} fill="currentColor">
											{cellText(ctx, r.cell)}
										</text>
									</>
								) : (
									<text x={LABEL_W + 4} y={y + 16} fill="currentColor" fontStyle="italic">
										{cellText(ctx, r.cell)}
									</text>
								)}
							</g>
						);
					})}
				</svg>
				{ranked.length === 0 && (
					<p role="status" className="m-0 text-sm">
						{ctx.t({ code: "dashboard.hazard_none", msg: "No hazard in scope reports this figure." })}
					</p>
				)}
				{ranked.length > 0 && all.length > ranked.length && (
					<span className="text-sm text-brand-text-muted">
						{ctx.t(
							{ code: "dashboard.hazard_shown_of", msg: "Showing {shown} of {total} hazards: the largest with a reported figure. Hazards with no reported figure are not shown. The download lists all {total}." },
							{ shown: ranked.length, total: all.length },
						)}
					</span>
				)}
			</div>
		</ChartFrame>
	);
}

export default HazardRanking;
