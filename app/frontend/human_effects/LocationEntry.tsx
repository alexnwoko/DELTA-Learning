// Human effects by location: the entry screen (PD-DEC-168 to 172).
// A table of the footprint places plus "Location not specified" (one row per
// place, one column per effect, search and filter for long lists); "Add
// records" on a row opens that place's effect sections below (PD-DEC-176). "Category presence" is asked once per
// effect for the record (variant 1). Grid rules: ./locationGrid.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { ViewContext } from "~/frontend/context";
import {
	AGES,
	SEXES,
	DISAB_SEXES,
	POVERTY,
	LocationGrid,
	Cells,
	Presence,
	gridTotal,
	sexSum,
	validateGrid,
	warnings,
} from "./locationGrid";

export interface EntryLocation {
	divisionId: string | null;
	name: string;
}
export interface EntryLocationData {
	divisionId: string | null;
	grid: LocationGrid;
	presence: Presence;
	kept: number;
	asOf: string | null;
	total: number | null;
}
export interface EntryEffect {
	table: string;
	label: string;
	asOf: boolean;
	recordPresence: Presence;
	recordTotal: number | null;
	locations: EntryLocationData[];
}

interface Props {
	ctx: ViewContext;
	locations: EntryLocation[];
	effects: EntryEffect[];
	saveUrl: string;
	/** Tab to open first: a division id, null for "Location not specified" (PD-DEC-174). */
	initialDivisionId?: string | null;
}

const NS = "__not_specified";
const locKey = (d: string | null) => d ?? NS;

function clone<T>(v: T): T {
	return JSON.parse(JSON.stringify(v));
}

export function LocationEntry(props: Props) {
	const { ctx } = props;
	const [effects, setEffects] = useState<EntryEffect[]>(() => clone(props.effects));
	const [active, setActive] = useState<string>(() => {
		const keys = props.locations.map((l) => locKey(l.divisionId));
		const wanted =
			props.initialDivisionId === undefined ? undefined : locKey(props.initialDivisionId);
		return wanted !== undefined && keys.includes(wanted)
			? wanted
			: locKey(props.locations[0]?.divisionId ?? null);
	});
	const panelHeadRef = useRef<HTMLHeadingElement | null>(null);
	const [focusPanel, setFocusPanel] = useState(false);
	const openPlace = (k: string) => {
		setActive(k);
		setFocusPanel(true);
	};
	useEffect(() => {
		if (!focusPanel) return;
		setFocusPanel(false);
		panelHeadRef.current?.focus();
		panelHeadRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
	}, [active, focusPanel]);

	const sexLabel: Record<string, string> = {
		m: ctx.t({ code: "human_effects.sex.male", msg: "Male" }),
		f: ctx.t({ code: "human_effects.sex.female", msg: "Female" }),
		o: ctx.t({ code: "he_loc.sex_other", msg: "Other or not stated" }),
	};

	const savePresence = async (table: string, value: Presence) => {
		const res = await fetch(props.saveUrl, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ op: "presence", table, presence: value }),
		});
		const j = await res.json().catch(() => null);
		if (j?.ok) {
			setEffects((prev) =>
				prev.map((e) => (e.table === table ? { ...e, recordPresence: j.recordPresence } : e)),
			);
		}
	};

	return (
		<div className="he-loc">
			<style>{CSS}</style>
			<table className="he-loc-presence">
				<caption>{ctx.t({ code: "he_loc.presence_caption", msg: "Category presence for this record" })}</caption>
				<tbody>
					{effects.map((e) => (
						<tr key={e.table}>
							<th scope="row">
								<label htmlFor={"rp-" + e.table}>{e.label}</label>
							</th>
							<td>
								<select
									id={"rp-" + e.table}
									value={e.recordPresence === true ? "yes" : e.recordPresence === false ? "no" : ""}
									onChange={(ev) =>
										savePresence(e.table, ev.target.value === "yes" ? true : ev.target.value === "no" ? false : null)
									}
								>
									<option value="">{ctx.t({ code: "he_loc.not_specified", msg: "Not specified" })}</option>
									<option value="yes">{ctx.t({ code: "common.yes", msg: "Yes" })}</option>
									<option value="no">{ctx.t({ code: "common.no", msg: "No" })}</option>
								</select>
							</td>
							<td className="he-loc-muted">
								{e.recordTotal != null
									? ctx.t({ code: "he_loc.record_total_n", msg: "Record total: {n}" }, { n: e.recordTotal })
									: ""}
							</td>
						</tr>
					))}
				</tbody>
			</table>
			<p className="he-loc-note">
				{ctx.t({
					code: "he_loc.presence_note",
					msg: "Effects marked Yes open a table for every location. Choose Add records on a location to enter its figures. Entering figures sets Yes.",
				})}
			</p>

			<PlacesTable
				ctx={ctx}
				effects={effects}
				locations={props.locations}
				active={active}
				onOpen={openPlace}
			/>

			{props.locations.map((l, i) => {
				const k = locKey(l.divisionId);
				if (k !== active) return null;
				const prev = props.locations[i - 1];
				const next = props.locations[i + 1];
				return (
					<section
						key={k}
						id={"panel-" + k}
						className="he-loc-panel"
						aria-labelledby={"panel-h-" + k}
					>
						<div className="he-loc-panelhead">
							<h3 id={"panel-h-" + k} tabIndex={-1} ref={panelHeadRef}>
								{ctx.t({ code: "he_loc.records_for", msg: "Records for {name}" }, { name: l.name })}
							</h3>
							<span className="he-loc-muted">
								{ctx.t(
									{ code: "he_loc.place_n_of", msg: "Location {i} of {n}" },
									{ i: i + 1, n: props.locations.length },
								)}
							</span>
							<span className="he-loc-spacer" />
							<button
								type="button"
								className="he-loc-btn"
								disabled={!prev}
								onClick={() => prev && openPlace(locKey(prev.divisionId))}
							>
								{ctx.t({ code: "he_loc.prev_place", msg: "Previous location" })}
							</button>
							<button
								type="button"
								className="he-loc-btn"
								disabled={!next}
								onClick={() => next && openPlace(locKey(next.divisionId))}
							>
								{ctx.t({ code: "he_loc.next_place", msg: "Next location" })}
							</button>
						</div>
						<p className="he-loc-note">
							{l.divisionId === null
								? ctx.t({
										code: "he_loc.unspec_note",
										msg: "Use this for figures the source gives without a location. They count in the record total but are not shown on the map.",
									})
								: ctx.t({ code: "he_loc.loc_note", msg: "Figures entered here are stored for {name} and shown on the map at that location." }, { name: l.name })}
						</p>
						{effects.map((e) => (
							<EffectSection
								key={e.table + k}
								ctx={ctx}
								effect={e}
								location={l}
								sexLabel={sexLabel}
								saveUrl={props.saveUrl}
								onSaved={(data, recordTotal, recordPresence) =>
									setEffects((prev) =>
										prev.map((x) =>
											x.table !== e.table
												? x
												: {
														...x,
														recordTotal,
														recordPresence,
														locations: x.locations.map((y) => (y.divisionId === l.divisionId ? data : y)),
													},
										),
									)
								}
							/>
						))}
					</section>
				);
			})}
		</div>
	);
}

function EffectSection(props: {
	ctx: ViewContext;
	effect: EntryEffect;
	location: EntryLocation;
	sexLabel: Record<string, string>;
	saveUrl: string;
	onSaved: (d: EntryLocationData, recordTotal: number | null, recordPresence: Presence) => void;
}) {
	const { ctx, effect: e, location: l } = props;
	const saved = e.locations.find((x) => x.divisionId === l.divisionId)!;
	const [grid, setGrid] = useState<LocationGrid>(() => clone(saved.grid));
	const [manualMode, setManualMode] = useState(saved.grid.manualTotal != null);
	const [asOf, setAsOf] = useState<string>(saved.asOf ?? "");
	const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
	const [busy, setBusy] = useState(false);
	const pres = e.recordPresence;
	const idp = (e.table + "-" + (l.divisionId ?? "ns")).replace(/[^\w-]/g, "");

	const warn = useMemo(() => warnings(grid), [grid]);
	const sumSex = sexSum(grid);
	const effective: LocationGrid = { ...grid, manualTotal: manualMode ? grid.manualTotal : null };

	const setCell = (group: keyof Omit<LocationGrid, "manualTotal">, key: string, v: string) => {
		setGrid((g) => {
			const c: Cells = { ...g[group] };
			if (v === "") delete c[key];
			else c[key] = Number(v);
			return { ...g, [group]: c };
		});
		setMsg(null);
	};

	const groupLabel: Record<string, string> = {
		disability: ctx.t({ code: "he_loc.with_disability", msg: "With disability" }),
		national: ctx.t({ code: "he_loc.below_national", msg: "Below national poverty line" }),
		global: ctx.t({ code: "he_loc.below_global", msg: "Below global poverty line" }),
	};
	const yes = ctx.t({ code: "common.yes", msg: "Yes" });
	const no = ctx.t({ code: "common.no", msg: "No" });
	const povLabel: Record<string, string> = { below: yes, above: no };
	const note = ctx.t({ code: "he_loc.breakdown_note", msg: "Breakdown of the same people; not added to the total" });

	const save = async () => {
		const errs = validateGrid(effective);
		if (errs.length) {
			const m = errs.find((x) => x.code === "manual_below_sex") as any;
			setMsg({
				kind: "error",
				text: m
					? ctx.t({ code: "he_loc.err_manual", msg: "The total entered by hand ({manual}) is less than the Sex columns ({sex})." }, { manual: m.manual, sex: m.sex })
					: ctx.t({ code: "he_loc.err_number", msg: "Use whole numbers of 0 or more." }),
			});
			return;
		}
		setBusy(true);
		try {
			const res = await fetch(props.saveUrl, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ op: "grid", table: e.table, divisionId: l.divisionId, grid: effective, asOf: asOf || null }),
			});
			const j = await res.json().catch(() => null);
			if (!j?.ok) {
				setMsg({ kind: "error", text: ctx.t({ code: "he_loc.err_save", msg: "Not saved. Please try again." }) });
				return;
			}
			props.onSaved(
				{ divisionId: l.divisionId, grid: clone(effective), presence: j.presence, kept: saved.kept, asOf: asOf || null, total: j.total },
				j.recordTotal,
				j.recordPresence,
			);
			setMsg({
				kind: "ok",
				text:
					ctx.t({ code: "he_loc.saved", msg: "Saved {effect} for {place}." }, { effect: e.label.toLowerCase(), place: l.name }) +
					(warn.length ? " " + ctx.t({ code: "he_loc.saved_warn", msg: "Saved with the warnings shown above." }) : ""),
			});
		} finally {
			setBusy(false);
		}
	};

	const num = (label: string, value: number | undefined, on: (v: string) => void) => (
		<input type="number" min={0} step={1} inputMode="numeric" aria-label={label} value={value ?? ""} onChange={(ev) => on(ev.target.value)} />
	);
	const rowTot = (age: string) => {
		let s: number | null = null;
		for (const x of SEXES) {
			const v = grid.sexAge[x + "|" + age];
			if (v != null) s = (s ?? 0) + v;
		}
		return s;
	};
	const colSum = (c: Cells, col: string) => {
		let s: number | null = null;
		for (const a of AGES) {
			const v = c[col + "|" + a];
			if (v != null) s = (s ?? 0) + v;
		}
		return s;
	};
	const over = (group: string, age: string) => warn.some((w) => w.group === group && w.age === age);
	const total = gridTotal(effective);

	return (
		<section className="he-loc-effect" aria-label={e.label + ", " + l.name}>
			<div className="he-loc-head">
				<h3>{e.label}</h3>
				<span className={"he-loc-badge " + (pres === true ? "yes" : pres === false ? "no" : "")}>
					{ctx.t({ code: "he_loc.category_presence", msg: "Category presence" })}:{" "}
					{pres === true ? yes : pres === false ? no : ctx.t({ code: "he_loc.not_specified", msg: "Not specified" })}
				</span>
				<span className="he-loc-spacer" />
				<span className="he-loc-muted">
					{saved.total != null
						? ctx.t({ code: "he_loc.saved_total", msg: "Saved total: {n}" }, { n: saved.total })
						: ctx.t({ code: "he_loc.nothing_saved", msg: "Nothing saved" })}
				</span>
			</div>
			{pres === false && (
				<div className="he-loc-body he-loc-note">
					{ctx.t({ code: "he_loc.recorded_no", msg: "Recorded as No: confirmed none." })}
				</div>
			)}
			{pres === true && (
				<div className="he-loc-body">
					{e.asOf && (
						<p>
							<label htmlFor={"asof-" + idp}>{ctx.t({ code: "he_loc.missing_as_of", msg: "Missing as of" })} </label>
							<input type="date" id={"asof-" + idp} value={asOf} onChange={(ev) => setAsOf(ev.target.value)} />
						</p>
					)}
					<div className="he-loc-scroll">
						<table className="he-loc-grid">
							<caption className="he-loc-sr">{e.label + ", " + l.name}</caption>
							<thead>
								<tr>
									<th scope="col" rowSpan={2}>{ctx.t({ code: "he_loc.age", msg: "Age" })}</th>
									<th scope="colgroup" colSpan={3} className="grp">
										{ctx.t({ code: "he_loc.sex", msg: "Sex" })}
										<span className="grpnote">{ctx.t({ code: "he_loc.sex_note", msg: "Counts the people: this group makes the total" })}</span>
									</th>
									<th scope="col" rowSpan={2} className="tot">{ctx.t({ code: "he_loc.total", msg: "Total" })}</th>
									{(["disability", "national", "global"] as const).map((g) => (
										<th key={g} scope="colgroup" colSpan={2} className="grp bd">
											{groupLabel[g]}
											<span className="grpnote">{note}</span>
										</th>
									))}
								</tr>
								<tr>
									{SEXES.map((s) => <th key={s} scope="col">{props.sexLabel[s]}</th>)}
									{DISAB_SEXES.map((s) => <th key={"d" + s} scope="col" className="bd">{props.sexLabel[s]}</th>)}
									{POVERTY.map((p) => <th key={"n" + p} scope="col" className="bd">{povLabel[p]}</th>)}
									{POVERTY.map((p) => <th key={"g" + p} scope="col" className="bd">{povLabel[p]}</th>)}
								</tr>
							</thead>
							<tbody>
								{AGES.map((a) => (
									<tr key={a}>
										<th scope="row">{a}</th>
										{SEXES.map((s) => (
											<td key={s}>{num(`${e.label}, ${a}, ${props.sexLabel[s]}`, grid.sexAge[s + "|" + a], (v) => setCell("sexAge", s + "|" + a, v))}</td>
										))}
										<td className="tot">{rowTot(a) ?? "—"}</td>
										{DISAB_SEXES.map((s) => (
											<td key={"d" + s} className={"bd" + (over("disability", a) ? " over" : "")}>
												{num(`${e.label}, ${a}, ${groupLabel.disability}, ${props.sexLabel[s]}`, grid.disab[s + "|" + a], (v) => setCell("disab", s + "|" + a, v))}
											</td>
										))}
										{POVERTY.map((p) => (
											<td key={"n" + p} className={"bd" + (over("national", a) ? " over" : "")}>
												{num(`${e.label}, ${a}, ${groupLabel.national}: ${povLabel[p]}`, grid.natPov[p + "|" + a], (v) => setCell("natPov", p + "|" + a, v))}
											</td>
										))}
										{POVERTY.map((p) => (
											<td key={"g" + p} className={"bd" + (over("global", a) ? " over" : "")}>
												{num(`${e.label}, ${a}, ${groupLabel.global}: ${povLabel[p]}`, grid.globPov[p + "|" + a], (v) => setCell("globPov", p + "|" + a, v))}
											</td>
										))}
									</tr>
								))}
								<tr>
									<th scope="row">{ctx.t({ code: "he_loc.total", msg: "Total" })}</th>
									{SEXES.map((s) => <td key={s} className="tot">{colSum(grid.sexAge, s) ?? "—"}</td>)}
									<td className="tot">{total ?? "—"}{manualMode && grid.manualTotal != null ? " " + ctx.t({ code: "he_loc.by_hand", msg: "(by hand)" }) : ""}</td>
									{DISAB_SEXES.map((s) => <td key={"d" + s} className="tot bd">{colSum(grid.disab, s) ?? "—"}</td>)}
									{POVERTY.map((p) => <td key={"n" + p} className="tot bd">{colSum(grid.natPov, p) ?? "—"}</td>)}
									{POVERTY.map((p) => <td key={"g" + p} className="tot bd">{colSum(grid.globPov, p) ?? "—"}</td>)}
								</tr>
							</tbody>
						</table>
					</div>
					<div className="he-loc-warn" role="status" aria-live="polite">
						{warn.map((w, i) => (
							<p key={i}>
								⚠{" "}
								{ctx.t(
									{ code: "he_loc.warn_over", msg: "{group}, age {age}: {sum} is more than the {sex} people counted under Sex." },
									{ group: groupLabel[w.group], age: w.age, sum: w.sum, sex: w.sexTotal ?? 0 },
								)}
							</p>
						))}
					</div>
					{saved.kept > 0 && (
						<p className="he-loc-note">
							{ctx.t(
								{ code: "he_loc.kept", msg: "{n} earlier entries with other breakdowns are kept as they are. Use the earlier table view to see them." },
								{ n: saved.kept },
							)}
						</p>
					)}
					<fieldset className="he-loc-totalmode">
						<legend>{ctx.t({ code: "he_loc.total", msg: "Total" })}</legend>
						<label>
							<input type="radio" name={"mode-" + idp} checked={!manualMode} onChange={() => setManualMode(false)} />{" "}
							{ctx.t({ code: "he_loc.auto_total", msg: "Add up the Sex columns automatically" })}
						</label>
						<label>
							<input type="radio" name={"mode-" + idp} checked={manualMode} onChange={() => setManualMode(true)} />{" "}
							{ctx.t({ code: "he_loc.manual_total", msg: "Enter the total by hand (include people whose age or sex is not known)" })}
						</label>
						<input
							type="number"
							min={0}
							aria-label={ctx.t({ code: "he_loc.manual_total_input", msg: "Total entered by hand" })}
							disabled={!manualMode}
							value={grid.manualTotal ?? ""}
							onChange={(ev) => setGrid((g) => ({ ...g, manualTotal: ev.target.value === "" ? null : Number(ev.target.value) }))}
						/>
						{sumSex != null && manualMode ? (
							<span className="he-loc-muted"> {ctx.t({ code: "he_loc.sex_sum", msg: "Sex columns: {n}" }, { n: sumSex })}</span>
						) : null}
					</fieldset>
					<div className="he-loc-actions">
						<button type="button" className="mg-button mg-button-primary" disabled={busy} onClick={save}>
							{ctx.t({ code: "he_loc.save_effect", msg: "Save {effect}" }, { effect: e.label.toLowerCase() })}
						</button>
						<button
							type="button"
							className="mg-button mg-button-outline"
							onClick={() => {
								setGrid(clone(saved.grid));
								setManualMode(saved.grid.manualTotal != null);
								setAsOf(saved.asOf ?? "");
								setMsg(null);
							}}
						>
							{ctx.t({ code: "he_loc.undo", msg: "Undo changes" })}
						</button>
						<span role="status" className={msg ? (msg.kind === "ok" ? "he-loc-ok" : "he-loc-error") : ""}>
							{msg?.text}
						</span>
					</div>
				</div>
			)}
		</section>
	);
}

function PlacesTable(props: {
	ctx: ViewContext;
	effects: EntryEffect[];
	locations: EntryLocation[];
	active: string;
	onOpen: (k: string) => void;
}) {
	const { ctx, effects, locations } = props;
	const [q, setQ] = useState("");
	const [filter, setFilter] = useState<"all" | "with" | "empty">("all");
	const cell = (e: EntryEffect, d: string | null) =>
		e.locations.find((x) => x.divisionId === d)?.total ?? null;
	const hasFigures = (d: string | null) => effects.some((e) => cell(e, d) !== null);
	const needle = q.trim().toLowerCase();
	const shown = locations.filter((l) => {
		if (needle && !l.name.toLowerCase().includes(needle)) return false;
		if (filter === "with" && !hasFigures(l.divisionId)) return false;
		if (filter === "empty" && hasFigures(l.divisionId)) return false;
		return true;
	});
	const withCount = locations.filter((l) => hasFigures(l.divisionId)).length;
	return (
		<section className="he-loc-places" aria-labelledby="he-loc-places-h">
			<div className="he-loc-placeshead">
				<h3 id="he-loc-places-h">{ctx.t({ code: "he_loc.places_title", msg: "Locations" })}</h3>
				<span className="he-loc-muted">
					{ctx.t(
						{ code: "he_loc.places_count", msg: "{n} locations, {w} with figures" },
						{ n: locations.length, w: withCount },
					)}
				</span>
				<span className="he-loc-spacer" />
				<button
					type="button"
					className="he-loc-btn"
					disabled
					aria-describedby="he-loc-bulk-note"
				>
					{ctx.t({ code: "he_loc.bulk_upload", msg: "Bulk upload (CSV)" })}
				</button>
				<span id="he-loc-bulk-note" className="he-loc-muted">
					{ctx.t({ code: "he_loc.bulk_later", msg: "Available in a later release" })}
				</span>
			</div>
			<div className="he-loc-filters">
				<label>
					{ctx.t({ code: "he_loc.search_places", msg: "Search locations" })}{" "}
					<input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} />
				</label>
				<label>
					{ctx.t({ code: "he_loc.show", msg: "Show" })}{" "}
					<select value={filter} onChange={(ev) => setFilter(ev.target.value as typeof filter)}>
						<option value="all">{ctx.t({ code: "he_loc.show_all", msg: "All locations" })}</option>
						<option value="with">{ctx.t({ code: "he_loc.show_with", msg: "With figures" })}</option>
						<option value="empty">{ctx.t({ code: "he_loc.show_empty", msg: "No figures yet" })}</option>
					</select>
				</label>
				<span className="he-loc-muted" role="status">
					{ctx.t(
						{ code: "he_loc.showing_n", msg: "Showing {s} of {n}" },
						{ s: shown.length, n: locations.length },
					)}
				</span>
			</div>
			<div className="he-loc-scroll he-loc-placesscroll">
				<table className="he-loc-placestable">
					<caption className="he-loc-sr">
						{ctx.t({ code: "he_loc.places_caption", msg: "Human effects by location. Choose Add records to enter a location's figures." })}
					</caption>
					<thead>
						<tr>
							<th scope="col">{ctx.t({ code: "he_loc.location", msg: "Location" })}</th>
							{effects.map((e) => (
								<th key={e.table} scope="col" className="num">{e.label}</th>
							))}
						</tr>
					</thead>
					<tbody>
						{shown.map((l) => {
							const k = locKey(l.divisionId);
							const open = props.active === k;
							return (
								<tr key={k} className={open ? "open" : undefined}>
									<th scope="row">
										<span className="he-loc-placecell">
											<span>{l.name}</span>
											<button
												type="button"
												className="he-loc-btn he-loc-add"
												aria-expanded={open}
												aria-controls={"panel-" + k}
												aria-label={ctx.t(
													{ code: "he_loc.add_records_for", msg: "Add records for {name}" },
													{ name: l.name },
												)}
												onClick={() => props.onOpen(k)}
											>
												{ctx.t({ code: "he_loc.add_records", msg: "Add records" })}
											</button>
										</span>
									</th>
									{effects.map((e) => {
										const v = cell(e, l.divisionId);
										return (
											<td key={e.table} className="num">
												{v ?? <span className="he-loc-dash">-</span>}
											</td>
										);
									})}
								</tr>
							);
						})}
						{shown.length === 0 && (
							<tr>
								<td colSpan={effects.length + 1} className="he-loc-muted">
									{ctx.t({ code: "he_loc.no_match", msg: "No location matches." })}
								</td>
							</tr>
						)}
					</tbody>
					<tfoot>
						<tr className="he-loc-recordtotal">
							<th scope="row">{ctx.t({ code: "he_loc.record_total", msg: "Record total" })}</th>
							{effects.map((e) => (
								<td key={e.table} className="num">
									{e.recordTotal ?? <span className="he-loc-dash">-</span>}
								</td>
							))}
						</tr>
					</tfoot>
				</table>
			</div>
			<p className="he-loc-note">
				{ctx.t({ code: "he_loc.summary_rule", msg: "Record total = sum of the locations + Location not specified. A dash means not reported, never zero. A saved 0 means confirmed none." })}
			</p>
		</section>
	);
}

const CSS = `
.he-loc { margin-top: 12px; }
.he-loc-note { color: #5b6776; font-size: 14px; }
.he-loc-muted { color: #5b6776; font-size: 14px; }
.he-loc-presence { border-collapse: collapse; margin-bottom: 6px; }
.he-loc-presence caption { text-align: left; font-weight: 600; padding-bottom: 4px; }
.he-loc-presence th, .he-loc-presence td { padding: 4px 10px 4px 0; text-align: left; }
.he-loc-presence select { min-height: 32px; }
.he-loc-places { margin: 16px 0; }
.he-loc-placeshead, .he-loc-panelhead { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
.he-loc-placeshead h3, .he-loc-panelhead h3 { margin: 0; font-size: 18px; }
.he-loc-filters { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; font-size: 14px; }
.he-loc-filters input, .he-loc-filters select { min-height: 32px; }
.he-loc-placesscroll { max-height: 520px; overflow: auto; border: 1px solid #cfd6de; }
.he-loc-placestable { border-collapse: collapse; width: 100%; font-size: 14px; }
.he-loc-placestable th, .he-loc-placestable td { border-bottom: 1px solid #cfd6de; padding: 6px 10px; text-align: left; }
.he-loc-placestable thead th { position: sticky; top: 0; background: #e6eef6; font-weight: 600; z-index: 1; }
.he-loc-placestable tfoot th, .he-loc-placestable tfoot td { position: sticky; bottom: 0; background: #f3f6f9; font-weight: 700; }
.he-loc-placestable td.num, .he-loc-placestable th.num { text-align: right; }
.he-loc-placestable tbody th { font-weight: 500; }
.he-loc-placestable tr.open th, .he-loc-placestable tr.open td { background: #eaf2fb; }
.he-loc-placecell { display: inline-flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.he-loc-btn { border: 1px solid #8a96a3; border-radius: 4px; background: #fff; color: #004f91; padding: 4px 10px; min-height: 32px; cursor: pointer; font-size: 13px; }
.he-loc-btn:disabled { color: #8a96a3; cursor: not-allowed; background: #f3f4f6; }
.he-loc-btn:focus-visible { outline: 3px solid #004f91; outline-offset: 2px; }
.he-loc-dash { color: #8a96a3; }
.he-loc-panel { border-top: 3px solid #004f91; padding-top: 12px; margin-top: 8px; }
.he-loc-panelhead h3:focus { outline: 3px solid #004f91; outline-offset: 2px; }
.he-loc-effect { border: 1px solid #cfd6de; border-radius: 8px; margin-bottom: 12px; background: #fff; }
.he-loc-head { display: flex; gap: 14px; align-items: center; padding: 10px 14px; flex-wrap: wrap; }
.he-loc-head h3 { margin: 0; font-size: 16px; min-width: 110px; }
.he-loc-spacer { flex: 1; }
.he-loc-badge { font-size: 12px; border-radius: 10px; padding: 1px 8px; background: #eef0f2; color: #5b6776; }
.he-loc-badge.yes { background: #e3f3e8; color: #1e7b3a; }
.he-loc-badge.no { background: #f6e9e9; color: #8a1f1f; }
.he-loc-body { border-top: 1px solid #cfd6de; padding: 12px 14px; }
.he-loc-scroll { overflow-x: auto; }
.he-loc-grid { border-collapse: collapse; }
.he-loc-grid th, .he-loc-grid td { border: 1px solid #cfd6de; padding: 4px 6px; }
.he-loc-grid th { background: #e6eef6; font-weight: 600; }
.he-loc-grid th.grp { text-align: center; }
.he-loc-grid tbody th[scope=row] { min-width: 7ch; white-space: nowrap; text-align: center; }
.he-loc-grid .bd { background: #f7f9fc; }
.he-loc-grid th.bd { background: #eef3ea; }
.he-loc-grid td.tot { background: #f3f6f9; font-weight: 600; text-align: right; }
.he-loc-grid td.over { background: #fff1d6; outline: 2px solid #c98a00; outline-offset: -2px; }
.he-loc-grid input[type=number] { width: 6ch; min-height: 28px; text-align: right; }
.he-loc .grpnote { display: block; font-weight: 400; font-size: 12px; color: #5b6776; }
.he-loc-warn p { margin: 6px 0 0; color: #8a5a00; font-size: 14px; }
.he-loc-totalmode { border: none; padding: 0; margin: 12px 0 0; display: flex; gap: 16px; flex-wrap: wrap; align-items: center; }
.he-loc-totalmode legend { font-weight: 600; padding: 0; }
.he-loc-totalmode label { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; }
.he-loc-totalmode input[type=number] { width: 9ch; min-height: 28px; }
.he-loc-actions { margin-top: 12px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.he-loc-ok { color: #1e7b3a; }
.he-loc-error { color: #a11; }
.he-loc-summary { margin-top: 18px; }
.he-loc-summary table { border-collapse: collapse; }
.he-loc-summary th, .he-loc-summary td { border: 1px solid #cfd6de; padding: 4px 10px; }
.he-loc-summary .num { text-align: right; }
.he-loc-recordtotal th, .he-loc-recordtotal td { font-weight: 700; background: #f3f6f9; }
.he-loc-sr { position: absolute; left: -9999px; }
.he-loc-filters input[type=search] { border: 1px solid #6b7785; border-radius: 4px; padding: 4px 8px; min-height: 32px; min-width: 22ch; background: #fff; }
`;
