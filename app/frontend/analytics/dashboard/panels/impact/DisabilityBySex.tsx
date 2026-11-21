// People with a disability, by sex and by age group (change request tracker,
// 2026-11-19, slide 3 #16; PD-DEC-128 item 4): reported figures of the
// chosen effect, beside the sex and age panels. A record's split may cross
// sex, age and disability; each record counts once (the loader's counting
// rule). Where no record splits disability by age, the panel shows sex only
// and says so; with no disability split at all, one line in words.
import type { ViewContext } from "~/frontend/context";
import type { DisabilityBySexPanel } from "~/utils/dashboard/impactPanels5to16";
import type { PanelMeta } from "~/utils/dashboard/impactPanels";
import { ChartFrame } from "~/frontend/charts/ChartFrame";
import { cellRow, panelNotes, type PanelExport } from "../../panelCell";
import { RowBars } from "../blocks";
import type { DashboardPanel } from "../../types";
import { effectLabel } from "./panels5to16";

export function disabilityExport(p: DisabilityBySexPanel, meta: PanelMeta): PanelExport {
	return {
		rows: [...p.rows.map((r) => cellRow(r.sex, r.cell, "Sex")), ...p.byAge.map((r) => cellRow(r.age, r.cell, "Age"))],
		method: meta.method,
		notes: panelNotes(meta),
	};
}

export function disabilityBySexPanel(
	ctx: ViewContext,
	p: DisabilityBySexPanel,
	meta: PanelMeta,
	common: { source: string; scope: string; provisional: boolean },
): DashboardPanel {
	const t = (code: string, msg: string, r?: Record<string, unknown>) => ctx.t({ code, msg }, r);
	const title = t("dashboard.disability_by_sex_age", "Disability by sex and age");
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
					<>
						<h4 className="m-0 text-sm font-semibold">{t("dashboard.dim_sex", "Sex")}</h4>
						<RowBars ctx={ctx} label={`${title}: ${t("dashboard.dim_sex", "Sex")}`} order="given"
							rows={p.rows.map((r) => ({ key: `sex-${r.sex}`, label: r.sex, bars: [{ cell: r.cell }] }))} />
						<h4 className="m-0 text-sm font-semibold">{t("dashboard.dim_age", "Age")}</h4>
						{p.ageCoverage.recordsWithBreakdown === 0 ? (
							<p className="m-0 text-sm text-brand-text-muted">
								{t("dashboard.disability_no_age", "No record in scope splits {measure} of people with a disability by age.", { measure: measure.toLowerCase() })}
							</p>
						) : (
							<RowBars ctx={ctx} label={`${title}: ${t("dashboard.dim_age", "Age")}`} order="given"
								rows={p.byAge.map((r) => ({ key: `age-${r.age}`, label: r.age, bars: [{ cell: r.cell }] }))} />
						)}
					</>
				)}
			</ChartFrame>
		),
	};
}
