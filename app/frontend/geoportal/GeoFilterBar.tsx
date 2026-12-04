// Question bar for the geoportal (review R05): What (dimension, measure),
// Where (map level), When (validated period with presets), Hazard (type,
// cluster, hazard from the HIPs tree, TR-170) and, for reviewers only, the
// provisional basis (AB-01). Every change rewrites the URL as delta.query/1
// plus the geo view parameter `level` (TR-175).
import { useEffect, useState, type ReactNode } from "react";
import {
	Button,
	Checkbox,
	ComboBox,
	FieldError,
	Header,
	Input,
	Label,
	ListBox,
	ListBoxItem,
	ListBoxSection,
	Popover,
	Select,
	SelectValue,
	Text,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	type Key,
} from "react-aria-components";

import type { DeltaQuery, QueryDimension } from "~/utils/deltaQuery";
import {
	GEO_DIMENSION_LABELS,
	GEO_MEASURE_INFO,
	geoMeasureInfo,
	geoMeasuresFor,
} from "~/utils/geoMeasures";
import { fmt, plainT, type GeoT } from "~/frontend/geoportal/i18n";
import {
	applyChips,
	applyPlace,
	hazardSearchOptions,
	lockedFacets,
	periodPresets,
	yearOptions,
	PLACE_ALL,
	placeKey,
	querySummary,
	selectedChips,
	type ChipSet,
	type LockedFilters,
	type PlaceOptions,
} from "~/frontend/geoportal/filterBarState";
import type { GeoLabel } from "~/utils/geoMeasures";

export type { ChipSet, LockedFilters, PlaceOptions };

/** English labels, kept for callers that render outside a translator. */
export const DIMENSION_LABELS: Record<QueryDimension, string> = {
	hazardous_event: GEO_DIMENSION_LABELS.hazardous_event.msg,
	disaster_event: GEO_DIMENSION_LABELS.disaster_event.msg,
	disaster_impact: GEO_DIMENSION_LABELS.disaster_impact.msg,
};

export const MEASURE_LABELS: Record<string, string> = Object.fromEntries(
	Object.entries(GEO_MEASURE_INFO).map(([k, v]) => [k, v.label.msg]),
);

export interface HazardNode {
	id: string;
	name: string;
	recordCountSubtree: number;
}

export interface HazardTree {
	types: HazardNode[];
	clusters: (HazardNode & { typeId: string })[];
	hazards: (HazardNode & { clusterId: string; code: string })[];
}

/** The nested shape getHazardTree returns (G6): clusters inside types, hazards inside clusters. */
export interface NestedHazardTree {
	types: (HazardNode & {
		clusters: (HazardNode & {
			hazards: (HazardNode & { code: string })[];
		})[];
	})[];
}

/**
 * Flattens G6's nested hazard tree into the bar's three lists, keeping each
 * node's parent id. Pure; shared by the geoportal page and the analytics
 * dashboard so both read the tree the same way.
 */
export function flattenHazardTree(
	tree: NestedHazardTree | null | undefined,
): HazardTree | null {
	if (!tree) return null;
	const node = (n: HazardNode): HazardNode => ({
		id: n.id,
		name: n.name,
		recordCountSubtree: n.recordCountSubtree,
	});
	return {
		types: tree.types.map(node),
		clusters: tree.types.flatMap((t) =>
			t.clusters.map((c) => ({ ...node(c), typeId: t.id })),
		),
		hazards: tree.types.flatMap((t) =>
			t.clusters.flatMap((c) =>
				c.hazards.map((h) => ({ ...node(h), clusterId: c.id, code: h.code })),
			),
		),
	};
}

export interface GeoFilterBarProps {
	query: DeltaQuery;
	level: number;
	levels: readonly number[];
	canReview: boolean;
	onChange: (next: { query: DeltaQuery; level: number }) => void;
	hazardTree?: HazardTree | null;
	/** Year used for the period presets; defaults to the current year. */
	thisYear?: number;
	t?: GeoT;
	// Shared-bar props for D1 (contract v0.1, section 2.2). All optional; the
	// defaults keep the geoportal's behaviour.
	/** "none" when the page renders the dimension as its own tab list. */
	dimensionControl?: "toggle" | "none";
	/** Measure options; null hides the select. Default: geo measures. */
	measures?: { id: string; label: GeoLabel }[] | null;
	/** Sub-category buttons (contract section 3). */
	chips?: ChipSet | null;
	/** Division or region, never both (contract section 4). */
	place?: PlaceOptions | null;
	/** The geoportal's map level select. */
	levelControl?: boolean;
	/** Year spans of the period presets, after "All years". */
	presets?: readonly number[];
	/** Same object the page gives withLockedFilters; shown read-only. */
	locked?: LockedFilters;
	/** meta.notApplied from the last response, shown as chips. */
	notApplied?: readonly string[];
	/** One line of scope and basis; scopeLabel names the instance. */
	summary?: boolean;
	scopeLabel?: string;
	/**
	 * "row" (D1, Alex 2026-10-17): one wrapping row of labelled selects in
	 * the order of the Analytics layout mock-up. Default "groups".
	 */
	layout?: "groups" | "row";
	/** Row layout: the tenant's year span for the From and To selects. */
	years?: { min: number; max: number };
	/** Row layout: content at the row's end, for example a page button. */
	end?: ReactNode;
}

const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const ALL = "__all__";

function SelectField(props: {
	label: string;
	value: string;
	options: { id: string; label: string; disabled?: boolean }[];
	onChange: (id: string) => void;
	isDisabled?: boolean;
}) {
	return (
		<Select
			isDisabled={props.isDisabled}
			selectedKey={props.value}
			disabledKeys={props.options.filter((o) => o.disabled).map((o) => o.id)}
			onSelectionChange={(k: Key | null) =>
				k !== null && props.onChange(String(k))
			}
			className="flex flex-col gap-1 min-w-0"
		>
			<Label className="text-[0.8125rem] font-bold text-data-dashboard-ink">{props.label}</Label>
			<Button className="border border-brand-border-control geo-control rounded-[8px] px-2 py-1 min-h-[40px] text-start min-w-36 max-w-64 truncate bg-brand-surface data-[hovered]:border-data-dashboard-hover data-[hovered]:bg-data-dashboard-tint data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-brand-focus-ring">
				<SelectValue />
			</Button>
			<Popover className="bg-brand-surface border border-brand-border-control rounded shadow">
				<ListBox items={props.options} className="max-h-72 overflow-auto">
					{(o) => (
						<ListBoxItem
							id={o.id}
							className="px-2 py-1 cursor-pointer data-[focused]:bg-brand-surface-subtle data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-brand-focus-ring data-[selected]:font-semibold data-[disabled]:text-brand-text-muted data-[disabled]:opacity-60 data-[disabled]:cursor-default"
						>
							{o.label}
						</ListBoxItem>
					)}
				</ListBox>
			</Popover>
		</Select>
	);
}

/**
 * The Hazard field (release 20, Alex 4 Dec 2026): search every specific
 * hazard by name, code or cluster, without choosing a type and cluster
 * first. Picking one sets only the hazard; the bar then shows its cluster
 * and type as filled in, as the data-entry hazard picker does. A chosen type
 * or cluster still narrows the list.
 */
function HazardSearchField(props: {
	label: string;
	tree: HazardTree;
	value: string | undefined;
	narrow: { typeId?: string; clusterId?: string };
	onChange: (hazardId: string | undefined) => void;
	isDisabled?: boolean;
	t: GeoT;
}) {
	const { t } = props;
	const selected = props.value
		? props.tree.hazards.find((h) => h.id === props.value)
		: undefined;
	const [input, setInput] = useState(selected?.name ?? "");
	const [showAll, setShowAll] = useState(true);
	// The pick waits on the page's URL change; hold it here meanwhile so the
	// box keeps the picked name. Without this the box emptied and refilled
	// while focused, and React Aria reopened the list after every pick.
	const [picked, setPicked] = useState<string | null | undefined>(undefined);
	useEffect(() => {
		setPicked(undefined);
		setInput(selected?.name ?? "");
		setShowAll(true);
	}, [props.value, selected?.name]);
	const all = {
		id: ALL,
		name: t({ code: "geoportal.row.all_hazards", msg: "All hazards" }),
		code: "",
		count: -1,
		clusterName: "",
		typeName: "",
	};
	const found = hazardSearchOptions(props.tree, showAll ? "" : input, props.narrow);
	const items = showAll || input === "" ? [all, ...found] : found;
	return (
		<ComboBox
			isDisabled={props.isDisabled}
			items={items}
			inputValue={input}
			selectedKey={picked !== undefined ? picked : (props.value ?? null)}
			disabledKeys={found.filter((o) => o.count === 0).map((o) => o.id)}
			allowsEmptyCollection
			onInputChange={(v) => {
				setInput(v);
				setShowAll(false);
				if (v === "" && props.value) {
					setPicked(null);
					props.onChange(undefined);
				}
			}}
			onOpenChange={(open, trigger) => {
				if (open && trigger === "manual") setShowAll(true);
			}}
			onSelectionChange={(k: Key | null) => {
				if (k === null) return;
				const id = String(k);
				if (id === ALL) {
					setPicked(null);
					setInput("");
					setShowAll(true);
					props.onChange(undefined);
				} else {
					setPicked(id);
					setInput(props.tree.hazards.find((h) => h.id === id)?.name ?? "");
					props.onChange(id);
				}
			}}
			className="flex flex-col gap-1 min-w-0"
		>
			<Label className="text-[0.8125rem] font-bold text-data-dashboard-ink">{props.label}</Label>
			<div className="flex">
				<Input
					placeholder={t({
						code: "geoportal.hazard.search_placeholder",
						msg: "Search, e.g. flood",
					})}
					className="border border-brand-border-control geo-control rounded-s-[8px] border-e-0 px-2 py-1 min-h-[40px] min-w-44 max-w-64 bg-brand-surface data-[hovered]:border-data-dashboard-hover data-[focused]:outline data-[focused]:outline-2 data-[focused]:outline-offset-2 data-[focused]:outline-brand-focus-ring"
				/>
				<Button
					aria-label={t({
						code: "geoportal.hazard.show_all",
						msg: "Show all hazards",
					})}
					className="border border-brand-border-control geo-control rounded-e-[8px] px-2 min-h-[40px] bg-brand-surface data-[hovered]:bg-data-dashboard-tint data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-brand-focus-ring"
				>
					<span aria-hidden="true">▾</span>
				</Button>
			</div>
			<Popover className="bg-brand-surface border border-brand-border-control rounded shadow min-w-[--trigger-width]">
				<ListBox
					className="max-h-72 overflow-auto"
					renderEmptyState={() => (
						<div className="px-2 py-1 text-brand-text-muted">
							{t({
								code: "geoportal.hazard.no_match",
								msg: "No hazard matches",
							})}
						</div>
					)}
				>
					{(o: (typeof items)[number]) => (
						<ListBoxItem
							id={o.id}
							textValue={o.id === ALL ? "" : o.name}
							className="px-2 py-1 cursor-pointer data-[focused]:bg-brand-surface-subtle data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-brand-focus-ring data-[selected]:font-semibold data-[disabled]:text-brand-text-muted data-[disabled]:opacity-60 data-[disabled]:cursor-default"
						>
							<Text slot="label">
								{o.id === ALL ? o.name : `${o.name} (${fmt(o.count)})`}
							</Text>
							{o.id !== ALL && (
								<Text slot="description" className="block text-xs text-brand-text-muted">
									{`${o.clusterName} · ${o.typeName} · ${o.code}`}
								</Text>
							)}
						</ListBoxItem>
					)}
				</ListBox>
			</Popover>
		</ComboBox>
	);
}

function DateField(props: {
	label: string;
	value: string;
	onCommit: (v: string) => void;
	t: GeoT;
	isDisabled?: boolean;
}) {
	const [text, setText] = useState(props.value);
	useEffect(() => setText(props.value), [props.value]);
	const invalid = text !== "" && !DATE.test(text);
	return (
		<TextField
			isDisabled={props.isDisabled}
			value={text}
			onChange={setText}
			isInvalid={invalid}
			onBlur={() => !invalid && text !== props.value && props.onCommit(text)}
			onKeyDown={(e) => {
				if (e.key === "Enter" && !invalid) props.onCommit(text);
			}}
			className="flex flex-col gap-1"
		>
			<Label className="text-[0.8125rem] font-bold text-data-dashboard-ink">{props.label}</Label>
			<Input
				placeholder="YYYY"
				className="border border-brand-border-control geo-control rounded-[8px] px-2 py-1 min-h-[40px] w-28 data-[hovered]:border-data-dashboard-hover data-[hovered]:bg-data-dashboard-tint data-[invalid]:border-brand-danger"
			/>
			<FieldError className="text-xs text-brand-danger">
				{props.t({
					code: "geoportal.when.invalid",
					msg: "Use YYYY, YYYY-MM or YYYY-MM-DD",
				})}
			</FieldError>
		</TextField>
	);
}

const itemClass =
	"px-2 py-1 cursor-pointer data-[focused]:bg-brand-surface-subtle data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-brand-focus-ring data-[selected]:font-semibold";

/** One "Area" control: all areas, a division or a region (contract s4). */
function PlaceField(props: {
	place: PlaceOptions;
	value: string;
	onChange: (key: string) => void;
	isDisabled?: boolean;
	t: GeoT;
}) {
	const { t } = props;
	const divisions = props.place.divisions ?? [];
	const regions = props.place.regions ?? [];
	return (
		<Select
			isDisabled={props.isDisabled}
			selectedKey={props.value}
			onSelectionChange={(k: Key | null) =>
				k !== null && props.onChange(String(k))
			}
			className="flex flex-col gap-1 min-w-0"
		>
			<Label className="text-[0.8125rem] font-bold text-data-dashboard-ink">
				{t({ code: "geoportal.place.area", msg: "Area" })}
			</Label>
			<Button className="border border-brand-border-control geo-control rounded-[8px] px-2 py-1 min-h-[40px] text-start min-w-36 max-w-64 truncate bg-brand-surface data-[hovered]:border-data-dashboard-hover data-[hovered]:bg-data-dashboard-tint data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-brand-focus-ring">
				<SelectValue />
			</Button>
			<Popover className="bg-brand-surface border border-brand-border-control rounded shadow">
				<ListBox className="max-h-72 overflow-auto">
					<ListBoxItem id={PLACE_ALL} className={itemClass}>
						{t({ code: "geoportal.place.all", msg: "All areas" })}
					</ListBoxItem>
					{divisions.length > 0 && (
						<ListBoxSection>
							<Header className="px-2 pt-2 text-xs font-semibold text-brand-text-muted">
								{t({ code: "geoportal.place.divisions", msg: "Divisions" })}
							</Header>
							{divisions.map((d) => (
								<ListBoxItem key={d.id} id={`d:${d.id}`} className={itemClass}>
									{d.name}
								</ListBoxItem>
							))}
						</ListBoxSection>
					)}
					{regions.length > 0 && (
						<ListBoxSection>
							<Header className="px-2 pt-2 text-xs font-semibold text-brand-text-muted">
								{t({ code: "geoportal.place.regions", msg: "Regions" })}
							</Header>
							{regions.map((r) => (
								<ListBoxItem
									key={r.regionId}
									id={`r:${r.regionId}`}
									className={itemClass}
								>
									{r.name}
								</ListBoxItem>
							))}
						</ListBoxSection>
					)}
				</ListBox>
			</Popover>
		</Select>
	);
}

/** Sub-category buttons (contract s3). A zero count disables a chip; null shows no number. */
function ChipGroup(props: {
	chips: ChipSet;
	selected: string[];
	onChange: (selected: string[]) => void;
	isDisabled?: boolean;
	t: GeoT;
}) {
	const { chips, t } = props;
	const single = chips.kind === "hip_type";
	const label =
		chips.kind === "hip_type"
			? t({ code: "geoportal.chips.hip_type", msg: "Hazard type" })
			: chips.kind === "effect"
				? t({ code: "geoportal.chips.effect", msg: "Effect" })
				: t({ code: "geoportal.chips.sector", msg: "Sector" });
	const options = chips.options.map((o) => {
		if (chips.kind === "hip_type") {
			const h = o as Extract<ChipSet, { kind: "hip_type" }>["options"][number];
			return {
				id: h.id,
				text: h.count === null ? h.label : `${h.label} (${fmt(h.count)})`,
				disabled: h.count === 0,
				color: h.colorToken,
			};
		}
		if (chips.kind === "effect") {
			const e = o as Extract<ChipSet, { kind: "effect" }>["options"][number];
			return { id: e.id as string, text: t(e.label), disabled: false };
		}
		const s = o as Extract<ChipSet, { kind: "sector" }>["options"][number];
		return { id: s.id, text: s.label, disabled: false };
	});
	return (
		<div className="flex flex-col gap-1">
			<span className="text-[0.8125rem] font-bold text-data-dashboard-ink" id={`geo-chips-${chips.kind}`}>
				{label}
			</span>
			<ToggleButtonGroup
				aria-labelledby={`geo-chips-${chips.kind}`}
				selectionMode={single ? "single" : "multiple"}
				isDisabled={props.isDisabled}
				selectedKeys={props.selected}
				onSelectionChange={(keys) =>
					props.onChange(Array.from(keys).map(String))
				}
				className="flex flex-wrap gap-1"
			>
				{options.map((o) => (
					<ToggleButton
						key={o.id}
						id={o.id}
						isDisabled={o.disabled}
						className="inline-flex items-center gap-1 rounded-full border border-brand-border-control px-3 py-0.5 text-sm bg-brand-surface data-[selected]:bg-brand-interactive data-[selected]:text-brand-text-on-interactive data-[disabled]:opacity-60 data-[disabled]:cursor-default data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-brand-focus-ring"
					>
						{"color" in o && o.color && (
							<span
								aria-hidden="true"
								className="inline-block w-2.5 h-2.5 rounded-full"
								style={{ background: o.color }}
							/>
						)}
						{o.text}
					</ToggleButton>
				))}
			</ToggleButtonGroup>
		</div>
	);
}

/**
 * Plain names for the "Show by" levels (Alex, 2026-10-22): the area type
 * first, the admin level in brackets for people who know the term.
 */
export function showByLabel(level: number, t: GeoT): string {
	switch (level) {
		case 0:
			return t({ code: "geoportal.show_by.country", msg: "Whole country" });
		case 1:
			return t({ code: "geoportal.show_by.level1", msg: "Provinces or states (admin 1)" });
		case 2:
			return t({ code: "geoportal.show_by.level2", msg: "Districts (admin 2)" });
		case 3:
			return t({ code: "geoportal.show_by.level3", msg: "Local areas (admin 3)" });
		default:
			return t({ code: "geoportal.show_by.other", msg: "Admin level {n}" }, { n: level });
	}
}

/**
 * The Dimension buttons in the Analysis view-button style (DashboardShell
 * tabClass; Alex, 2026-10-20), which G4 moved to ICT's pill tabs (GR-078):
 * 32px, 12px side padding, inset when selected. G8, PD-DEC-129.
 */
const DIMENSION_BUTTON =
	"group inline-flex h-[32px] cursor-pointer items-center justify-center gap-2 rounded-full px-3 pb-[2px] text-[14px] font-normal text-fg-2 outline-none data-[hovered]:bg-inset/55 data-[hovered]:text-fg data-[selected]:bg-inset data-[selected]:text-fg data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-brand-focus-ring data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50";

function Group(props: { label: string; children: React.ReactNode }) {
	return (
		<fieldset className="flex flex-wrap items-end gap-2 border-0 p-0 m-0 min-w-0">
			<legend className="sr-only">{props.label}</legend>
			{props.children}
		</fieldset>
	);
}

export function GeoFilterBar(props: GeoFilterBarProps) {
	const { query, level } = props;
	const t = props.t ?? plainT;
	const set = (patch: Partial<DeltaQuery>, nextLevel = level) =>
		props.onChange({ query: { ...query, ...patch }, level: nextLevel });

	const setDimension = (dimension: QueryDimension) => {
		const measures = geoMeasuresFor(dimension);
		const measure =
			query.measure && measures.includes(query.measure as never)
				? query.measure
				: measures[0];
		set({ dimension, measure: measure as DeltaQuery["measure"] });
	};

	const setTime = (from: string | undefined, to: string | undefined) => {
		const time = { ...(from && { from }), ...(to && { to }) };
		set({
			where: {
				...query.where,
				time: time.from || time.to ? time : undefined,
			},
		});
	};
	const from = query.where.time?.from ?? "";
	const to = query.where.time?.to ?? "";
	const thisYear = props.thisYear ?? new Date().getFullYear();
	const presets = periodPresets(props.presets ?? [10, 5], thisYear).map(
		(p) => ({
			...p,
			label:
				p.years === 0
					? t({ code: "geoportal.when.all", msg: "All years" })
					: p.years === 1
						? t({ code: "geoportal.when.last_1", msg: "Last 1 year" })
						: t(
								{ code: "geoportal.when.last_n", msg: "Last {n} years" },
								{ n: p.years },
							),
		}),
	);
	const locks = new Set(lockedFacets(props.locked));
	const measureOptions =
		props.measures === undefined
			? geoMeasuresFor(query.dimension).map((m) => ({
					id: m as string,
					label: t(geoMeasureInfo(m).label),
				}))
			: props.measures === null
				? null
				: props.measures.map((m) => ({ id: m.id, label: t(m.label) }));

	const hz = query.where.hazard ?? {};
	const tree = props.hazardTree;
	const setHazard = (h: {
		typeId?: string;
		clusterId?: string;
		hazardId?: string;
	}) =>
		set({
			where: {
				...query.where,
				hazard: h.typeId || h.clusterId || h.hazardId ? h : undefined,
			},
		});
	const count = (n: HazardNode) => `${n.name} (${fmt(n.recordCountSubtree)})`;
	const clusterId =
		hz.clusterId ??
		(hz.hazardId
			? tree?.hazards.find((h) => h.id === hz.hazardId)?.clusterId
			: undefined);
	const typeId =
		hz.typeId ??
		(clusterId
			? tree?.clusters.find((c) => c.id === clusterId)?.typeId
			: undefined);

	if (props.layout === "row") {
		const span = props.years;
		const years = span ? yearOptions(span) : [];
		const yFrom = from.slice(0, 4);
		const yTo = to.slice(0, 4);
		const anyYear = t({ code: "geoportal.row.any_year", msg: "Any" });
		const allLabel = (code: string, msg: string) => ({
			id: ALL,
			label: t({ code, msg }),
		});
		return (
			<div className="geo-filter-bar geo-filter-row flex flex-col gap-1.5 py-1">
				<div className="flex flex-wrap items-end delta-layer px-[12px] py-[8px] gap-x-3 gap-y-1.5 [&_.geo-control]:min-h-[36px]">
					{props.dimensionControl !== "none" && (
						<SelectField
							label={t({ code: "geoportal.group.dimension", msg: "Dimension" })}
							value={query.dimension}
							isDisabled={locks.has("dimension")}
							options={(
								Object.keys(GEO_DIMENSION_LABELS) as QueryDimension[]
							).map((d) => ({ id: d, label: t(GEO_DIMENSION_LABELS[d]) }))}
							onChange={(d) => setDimension(d as QueryDimension)}
						/>
					)}
					{measureOptions && measureOptions.length > 0 && (
						<SelectField
							label={t({ code: "geoportal.group.measure", msg: "Measure" })}
							value={query.measure ?? measureOptions[0].id}
							options={measureOptions}
							onChange={(m) => set({ measure: m as DeltaQuery["measure"] })}
						/>
					)}
					{span && (
						<>
							<SelectField
								label={t({ code: "geoportal.row.from_year", msg: "From year" })}
								value={yFrom || ALL}
								isDisabled={locks.has("period")}
								options={[
									{ id: ALL, label: anyYear },
									...years.map((y) => ({
										id: String(y),
										label: String(y),
										disabled: Boolean(yTo) && y > Number(yTo),
									})),
								]}
								onChange={(v) =>
									setTime(v === ALL ? undefined : v, to || undefined)
								}
							/>
							<SelectField
								label={t({ code: "geoportal.row.to_year", msg: "To year" })}
								value={yTo || ALL}
								isDisabled={locks.has("period")}
								options={[
									{ id: ALL, label: anyYear },
									...years.map((y) => ({
										id: String(y),
										label: String(y),
										disabled: Boolean(yFrom) && y < Number(yFrom),
									})),
								]}
								onChange={(v) =>
									setTime(from || undefined, v === ALL ? undefined : v)
								}
							/>
						</>
					)}
					{tree && (
						<>
							<SelectField
								label={t({ code: "geoportal.row.hip_type", msg: "Hazard type" })}
								value={typeId ?? ALL}
								isDisabled={locks.has("hazard")}
								options={[
									allLabel("geoportal.row.all_types", "All types"),
									...tree.types.map((n) => ({
										id: n.id,
										label: count(n),
										disabled: n.recordCountSubtree === 0,
									})),
								]}
								onChange={(id) => setHazard(id === ALL ? {} : { typeId: id })}
							/>
							<SelectField
								label={t({
									code: "geoportal.row.hip_cluster",
									msg: "Hazard cluster",
								})}
								value={clusterId ?? ALL}
								isDisabled={!typeId || locks.has("hazard")}
								options={[
									allLabel("geoportal.row.all_clusters", "All clusters"),
									...tree.clusters
										.filter((c) => c.typeId === typeId)
										.map((n) => ({
											id: n.id,
											label: count(n),
											disabled: n.recordCountSubtree === 0,
										})),
								]}
								onChange={(id) =>
									setHazard(id === ALL ? { typeId } : { clusterId: id })
								}
							/>
							<HazardSearchField
								label={t({ code: "geoportal.hazard.hazard", msg: "Hazard" })}
								tree={tree}
								value={hz.hazardId}
								narrow={{ typeId: hz.typeId, clusterId: hz.clusterId }}
								isDisabled={locks.has("hazard")}
								onChange={(id) =>
									setHazard(id ? { hazardId: id } : { typeId: hz.typeId, clusterId: hz.clusterId })
								}
								t={t}
							/>
						</>
					)}
					{/* One Area picker (provinces, districts, regions), as on the
					    Geoportal; "Show by" sets the breakdown (Alex, 2026-10-22). */}
					{props.place && (
						<PlaceField
							place={props.place}
							value={placeKey(query)}
							isDisabled={locks.has("place")}
							onChange={(k) =>
								props.onChange({ query: applyPlace(query, k), level })
							}
							t={t}
						/>
					)}
					{props.levelControl !== false && props.levels.length > 1 && (
						<SelectField
							label={t({ code: "geoportal.show_by", msg: "Analysis level" })}
							value={String(level)}
							options={props.levels.map((l) => ({
								id: String(l),
								label: showByLabel(l, t),
							}))}
							onChange={(l) => props.onChange({ query, level: Number(l) })}
						/>
					)}
					{props.canReview && (
						<Checkbox
							isSelected={query.scope.basis === "provisional"}
							onChange={(on) =>
								set({
									scope: {
										...query.scope,
										basis: on ? "provisional" : "published",
									},
								})
							}
							className="flex items-center gap-2 text-sm pb-1"
						>
							{({ isSelected }) => (
								<>
									<span
										aria-hidden="true"
										className={`inline-flex items-center justify-center w-4 h-4 border rounded text-xs leading-none ${isSelected ? "bg-brand-interactive border-brand-interactive text-brand-text-on-interactive" : "bg-brand-surface border-brand-border-control"}`}
									>
										{isSelected ? "✓" : ""}
									</span>
									{t({
										code: "geoportal.basis.provisional",
										msg: "Include data not yet published (Provisional)",
									})}
								</>
							)}
						</Checkbox>
					)}
					{props.end && <div className="ms-auto">{props.end}</div>}
				</div>
				{props.chips && props.chips.options.length > 0 && (
					<ChipGroup
						chips={props.chips}
						selected={selectedChips(query, props.chips)}
						isDisabled={
							(props.chips.kind === "hip_type" && locks.has("hazard")) ||
							(props.chips.kind === "effect" && locks.has("effect")) ||
							(props.chips.kind === "sector" && locks.has("sector"))
						}
						onChange={(sel) =>
							props.onChange({
								query: applyChips(query, props.chips as ChipSet, sel),
								level,
							})
						}
						t={t}
					/>
				)}
				{(locks.size > 0 || (props.notApplied?.length ?? 0) > 0) && (
					<ul
						className="flex flex-wrap gap-1 text-xs"
						aria-label={t({
							code: "geoportal.filters.status",
							msg: "Filter status",
						})}
					>
						{[...locks].map((f) => (
							<li
								key={`lock-${f}`}
								className="rounded-full border border-brand-border-control px-2 py-0.5 bg-brand-surface-subtle"
							>
								{t(
									{
										code: "geoportal.filters.locked",
										msg: "Fixed by this page: {facet}",
									},
									{ facet: f },
								)}
							</li>
						))}
						{(props.notApplied ?? []).map((n) => (
							<li
								key={`na-${n}`}
								className="rounded-full border border-brand-border-control px-2 py-0.5"
							>
								{t(
									{
										code: "geoportal.filters.not_applied",
										msg: "Not applied: {filter}",
									},
									{ filter: n },
								)}
							</li>
						))}
					</ul>
				)}
			</div>
		);
	}
	return (
		<div className="geo-filter-bar flex flex-wrap items-end gap-x-6 gap-y-2 py-2">
			{props.summary && (
				<p
					className="w-full text-sm text-brand-text-muted"
					data-testid="geo-filter-summary"
				>
					{querySummary(
						query,
						{ scopeLabel: props.scopeLabel, hazardTree: tree },
						t,
					)}
				</p>
			)}
			<div className="w-full">
					{props.dimensionControl !== "none" && (
						<div className="flex flex-col gap-1">
							<span className="sr-only" id="geo-dim-label">
								{t({ code: "geoportal.group.dimension", msg: "Dimension" })}
							</span>
							<ToggleButtonGroup
								aria-labelledby="geo-dim-label"
								selectionMode="single"
								disallowEmptySelection
								isDisabled={locks.has("dimension")}
								selectedKeys={[query.dimension]}
								onSelectionChange={(keys) => {
									const [first] = Array.from(keys);
									if (first) setDimension(first as QueryDimension);
								}}
								className="delta-layer inline-flex flex-wrap gap-1 p-1"
							>
								{(Object.keys(GEO_DIMENSION_LABELS) as QueryDimension[]).map(
									(d) => (
										<ToggleButton
											key={d}
											id={d}
											className={DIMENSION_BUTTON}
										>
											{t(GEO_DIMENSION_LABELS[d])}
										</ToggleButton>
									),
								)}
							</ToggleButtonGroup>
						</div>
					)}
			</div>
			{/* Row 2 (Alex, 2026-10-20): Hazard type, Measure, Map level, Period,
			    From, To; controls 10% lower (36px). */}
			<div className="w-full flex flex-wrap items-end gap-x-6 gap-y-2 [&_.geo-control]:min-h-[36px]">
				{tree && !locks.has("hazard") && (
					<Group label={t({ code: "geoportal.group.hazard", msg: "Hazard" })}>
						<SelectField
							label={t({ code: "geoportal.hazard.type", msg: "Hazard type" })}
							value={typeId ?? ALL}
							options={[
								{
									id: ALL,
									label: t({ code: "geoportal.hazard.all", msg: "All hazards" }),
								},
								...tree.types.map((n) => ({
									id: n.id,
									label: count(n),
									disabled: n.recordCountSubtree === 0,
								})),
							]}
							onChange={(id) => setHazard(id === ALL ? {} : { typeId: id })}
						/>
						{typeId && (
							<SelectField
								label={t({ code: "geoportal.hazard.cluster", msg: "Cluster" })}
								value={clusterId ?? ALL}
								options={[
									{
										id: ALL,
										label: t({
											code: "geoportal.hazard.all_in_type",
											msg: "All in this type",
										}),
									},
									...tree.clusters
										.filter((c) => c.typeId === typeId)
										.map((n) => ({
											id: n.id,
											label: count(n),
											disabled: n.recordCountSubtree === 0,
										})),
								]}
								onChange={(id) =>
									setHazard(id === ALL ? { typeId } : { clusterId: id })
								}
							/>
						)}
						<HazardSearchField
							label={t({ code: "geoportal.hazard.hazard", msg: "Hazard" })}
							tree={tree}
							value={hz.hazardId}
							narrow={{ typeId: hz.typeId, clusterId: hz.clusterId }}
							onChange={(id) =>
								setHazard(id ? { hazardId: id } : { typeId: hz.typeId, clusterId: hz.clusterId })
							}
							t={t}
						/>
					</Group>
				)}

				<Group label={t({ code: "geoportal.group.what", msg: "What" })}>
					{measureOptions && measureOptions.length > 0 && (
						<SelectField
							label={t({ code: "geoportal.group.measure", msg: "Measure" })}
							value={query.measure ?? measureOptions[0].id}
							options={measureOptions}
							onChange={(m) => set({ measure: m as DeltaQuery["measure"] })}
						/>
					)}
					{props.chips && props.chips.options.length > 0 && (
						<ChipGroup
							chips={props.chips}
							selected={selectedChips(query, props.chips)}
							isDisabled={
								(props.chips.kind === "hip_type" && locks.has("hazard")) ||
								(props.chips.kind === "effect" && locks.has("effect")) ||
								(props.chips.kind === "sector" && locks.has("sector"))
							}
							onChange={(sel) =>
								props.onChange({
									query: applyChips(query, props.chips as ChipSet, sel),
									level,
								})
							}
							t={t}
						/>
					)}
				</Group>

				<Group label={t({ code: "geoportal.group.where", msg: "Where" })}>
					{props.levelControl !== false && (
						<SelectField
							label={t({ code: "geoportal.show_by", msg: "Analysis level" })}
							value={String(level)}
							options={props.levels.map((l) => ({
								id: String(l),
								label: showByLabel(l, t),
							}))}
							onChange={(l) => props.onChange({ query, level: Number(l) })}
						/>
					)}
					{props.place && (
						<PlaceField
							place={props.place}
							value={placeKey(query)}
							isDisabled={locks.has("place")}
							onChange={(k) =>
								props.onChange({ query: applyPlace(query, k), level })
							}
							t={t}
						/>
					)}
				</Group>

				<Group label={t({ code: "geoportal.group.when", msg: "When" })}>
					<SelectField
						label={t({ code: "geoportal.when.period", msg: "Period" })}
						isDisabled={locks.has("period")}
						value={
							presets.find((p) => p.from === from && p.to === to)?.id ?? "custom"
						}
						options={[
							...presets.map((p) => ({ id: p.id, label: p.label })),
							{
								id: "custom",
								label: t({ code: "geoportal.when.custom", msg: "Custom" }),
								disabled: true,
							},
						]}
						onChange={(id) => {
							const p = presets.find((x) => x.id === id);
							if (p) setTime(p.from || undefined, p.to || undefined);
						}}
					/>
					<DateField
						label={t({ code: "geoportal.when.from", msg: "From" })}
						value={from}
						onCommit={(v) => setTime(v || undefined, to || undefined)}
						t={t}
						isDisabled={locks.has("period")}
					/>
					<DateField
						label={t({ code: "geoportal.when.to", msg: "To" })}
						value={to}
						onCommit={(v) => setTime(from || undefined, v || undefined)}
						t={t}
						isDisabled={locks.has("period")}
					/>
				</Group>

				{props.canReview && (
					<Group label={t({ code: "geoportal.group.basis", msg: "Basis" })}>
						<Checkbox
							isSelected={query.scope.basis === "provisional"}
							onChange={(on) =>
								set({
									scope: {
										...query.scope,
										basis: on ? "provisional" : "published",
									},
								})
							}
							className="flex items-center gap-2 text-sm pb-1"
						>
							{({ isSelected }) => (
								<>
									<span
										aria-hidden="true"
										className={`inline-flex items-center justify-center w-4 h-4 border rounded text-xs leading-none ${isSelected ? "bg-brand-interactive border-brand-interactive text-brand-text-on-interactive" : "bg-brand-surface border-brand-border-control"}`}
									>
										{isSelected ? "✓" : ""}
									</span>
									{t({
										code: "geoportal.basis.provisional",
										msg: "Include data not yet published (Provisional)",
									})}
								</>
							)}
						</Checkbox>
					</Group>
				)}
			</div>
			{(locks.size > 0 || (props.notApplied?.length ?? 0) > 0) && (
				<ul
					className="w-full flex flex-wrap gap-1 text-xs"
					aria-label={t({
						code: "geoportal.filters.status",
						msg: "Filter status",
					})}
				>
					{[...locks].map((f) => (
						<li
							key={`lock-${f}`}
							className="rounded-full border border-brand-border-control px-2 py-0.5 bg-brand-surface-subtle"
						>
							{t(
								{
									code: "geoportal.filters.locked",
									msg: "Fixed by this page: {facet}",
								},
								{ facet: f },
							)}
						</li>
					))}
					{(props.notApplied ?? []).map((n) => (
						<li
							key={`na-${n}`}
							className="rounded-full border border-brand-border-control px-2 py-0.5"
						>
							{t(
								{
									code: "geoportal.filters.not_applied",
									msg: "Not applied: {filter}",
								},
								{ filter: n },
							)}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
