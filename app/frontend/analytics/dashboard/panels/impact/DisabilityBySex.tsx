// People with a disability, by sex (change request tracker, 2026-11-19; slide
// 3 #16): one bar per sex for the chosen effect, beside the sex and age
// estimate. Reported figures only. When no record in scope carries a
// disability breakdown, the panel says so in words instead of drawing bars.
import type { ViewContext } from "~/frontend/context";
import type { DisabilityBySexPanel } from "~/utils/dashboard/impactPanels5to16";
import type { PanelMeta } from "~/utils/dashboard/impactPanels";
import { ChartFrame } from "~/frontend/charts/ChartFrame";
import { cellRow, panelNotes, type PanelExport } from "../../panelCell";
import { RowBars } from "../blocks";
import type { DashboardPanel } from "../../types";
import { effectLabel } from "./panels5to16";

export function disabilityExport(p: DisabilityBySexPanel, meta: PanelMeta): PanelExport {
	return { rows: p.rows.map((r) => cellRow(r.sex, r.cell)), method: meta.method, notes: panelNotes(meta) };
}

export function disabilityBySexPanel(
	ctx: ViewContext,
	p: DisabilityBySexPanel,
	meta: PanelMeta,
	common: { source: string; scope: string; provisional: boolean },
): DashboardPanel {
	const t = (code: string, msg: string, r?: Record<string, unknown>) => ctx.t({ code, msg }, r);
	const title = t("dashboard.disability_by_sex", "Disability and sex disaggregation");
	const exportData = disabilityExport(p, meta);
	const measure = effectLabel(ctx.t, p.effect);
	return {
		id: "impact-disability",
		n: 32,
		title,
		exportData,
		render: () => (
			<ChartFrame ctx={ctx} title={title} rows={exportData.rows}
				meta={{ source: common.source, scope: common.scope, method: meta.method, basis: common.provisional ? "provisional" : "published", notes: exportData.notes }}>
				<span className="text-sm text-brand-text-muted">{t("dashboard.disability_measure", "{measure}, people with a disability", { measure })}</span>
				{p.coverage.recordsWithBreakdown === 0 ? (
					<p role="status" className="m-0 text-sm">
						{t("dashboard.disability_none", "No record in scope reports {measure} by disability and sex.", { measure: measure.toLowerCase() })}
					</p>
				) : (
					<RowBars ctx={ctx} label={title} order="given"
						rows={p.rows.map((r) => ({ key: r.sex, label: r.sex, bars: [{ cell: r.cell }] }))} />
				)}
			</ChartFrame>
		),
	};
}
