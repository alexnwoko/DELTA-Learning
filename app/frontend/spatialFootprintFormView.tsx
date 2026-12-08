import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { ContentRepeater } from "~/components/ContentRepeater";
import { previewGeoJSON } from "~/components/ContentRepeater/controls/mapper";
import { TreeView } from "~/components/TreeView";
import { rewindGeoJSON } from "~/utils/spatialUtils";
import { ViewContext } from "./context";

type ContentRepeaterTableColumn = NonNullable<
	React.ComponentProps<typeof ContentRepeater>["table_columns"]
>[number];

type ContentRepeaterDialogField = NonNullable<
	React.ComponentProps<typeof ContentRepeater>["dialog_fields"]
>[number];

export function SpatialFootprintFormView({
	ctx,
	divisions = [],
	ctryIso3 = "",
	treeData = [],
	initialData = [],
	onChange,
}: {
	ctx: ViewContext;
	divisions: any;
	ctryIso3: string;
	treeData: any[];
	initialData: any;
	geographicLevel?: boolean;
	onChange?: (items: any) => void;
}) {
	const dialogTreeViewRef = useRef<any>(null);
	const treeViewRef = useRef<any>(null);
	const contentRepeaterRef = useRef<any>(null);
	// Lets the memoised dialog fields call the current openMulti.
	const openMultiRef = useRef<(mode: "button" | "item") => void>(() => {});
	const [isTreeDialogOpen, setIsTreeDialogOpen] = useState(false);
	const [lazyTreeData, setLazyTreeData] = useState<any[] | null>(null);
	const treeViewDiscard = useCallback((e?: any) => {
		if (e) e.preventDefault();
		setIsTreeDialogOpen(false);
		treeViewRef.current?.treeViewClear();
	}, []);
	const hasTreeDataRef = useRef<boolean>((treeData?.length ?? 0) > 0);

	useEffect(() => {
		if ((treeData?.length ?? 0) > 0) {
			hasTreeDataRef.current = true;
		}
	}, [treeData]);

	const ensureTreeDataLoaded = useCallback(async () => {
		if (hasTreeDataRef.current) {
			return;
		}

		const response = await fetch(ctx.url("/api/division/tree"));
		if (!response.ok) {
			throw new Error("Failed to load division tree");
		}

		const data = await response.json();
		const nextTreeData = Array.isArray(data) ? data : [];
		if (nextTreeData.length > 0) {
			hasTreeDataRef.current = true;
		}
		setLazyTreeData(nextTreeData);
	}, [ctx]);

	const treeViewOpen = useCallback((e: any) => {
		e.preventDefault();
		treeViewRef.current?.treeViewClear();
		setIsTreeDialogOpen(true);
	}, []);

	useEffect(() => {
		if (!isTreeDialogOpen) {
			return;
		}

		ensureTreeDataLoaded().catch((error) => {
			console.error("Failed to load geographic level tree", error);
		});
	}, [isTreeDialogOpen, ensureTreeDataLoaded]);

	const handleTreeDialogShow = useCallback(() => {
		setTimeout(() => {
			dialogTreeViewRef.current?.focus();
		}, 10);

		const contHeight = [
			dialogTreeViewRef.current?.closest(".p-dialog")?.offsetHeight || 0,
			dialogTreeViewRef.current
				?.closest(".p-dialog")
				?.querySelector(".p-dialog-header")?.offsetHeight || 0,
			dialogTreeViewRef.current?.querySelector(".tree-filters")?.offsetHeight ||
			0,
			dialogTreeViewRef.current?.querySelector(".tree-footer")?.offsetHeight ||
			0,
		];
		const getHeight =
			contHeight[0] - contHeight[1] - contHeight[2] - contHeight[3] - 16;
		const dtsFormBody =
			dialogTreeViewRef.current?.querySelector(".dts-form__body");

		if (dtsFormBody) {
			dtsFormBody.style.height = `${window.innerHeight - getHeight}px`;
		}
	}, []);

	const tableColumns = useMemo<ContentRepeaterTableColumn[]>(
		() => [
			{
				type: "dialog_field",
				dialog_field_id: "title",
				caption: ctx.t({
					code: "common.title",
					msg: "Title",
				}),
				width: "40%",
			},
			{
				type: "custom",
				caption: ctx.t({
					code: "common.option",
					msg: "Option",
				}),
				render: (item: any) => {
					if (item.map_option === "Map coordinates") {
						return (
							<span>
								{ctx.t({
									code: "spatial_footprint.map_coordinates",
									msg: "Map coordinates",
								})}
							</span>
						);
					} else if (item.map_option === "Geographic level") {
						return (
							<span>
								{ctx.t({
									code: "spatial_footprint.geographic_level",
									msg: "Geographic level",
								})}
							</span>
						);
					}
					return null;
				},
				width: "40%",
			},
			{
				type: "action",
				caption: ctx.t({
					code: "common.action",
					msg: "Action",
				}),
				width: "20%",
			},
		],
		[ctx],
	);

	const dialogFields = useMemo<ContentRepeaterDialogField[]>(
		() => [
			{
				id: "title",
				caption: ctx.t({
					code: "common.title",
					msg: "Title",
				}),
				type: "input",
				required: true,
			},
			{
				id: "map_option",
				caption: ctx.t({
					code: "spatial_footprint.item_type",
					msg: "Item type",
				}),
				type: "option",
				options: [
					{
						value: "Map coordinates",
						label: ctx.t({
							code: "geographies.map_coordinates",
							msg: "Map coordinates",
						}),
					},
					{
						value: "Geographic level",
						label: ctx.t({
							code: "geographies.geographic_level",
							msg: "Geographic level",
						}),
					},
				],
				onChange: (
					e: any,
					_formData: any,
					_setFormData: any,
					dialogFieldsArg?: any[] | null,
					setDialogFields?:
						| React.Dispatch<React.SetStateAction<any[]>>
						| null,
				) => {
					const value = e.target.value;

					if (setDialogFields && dialogFieldsArg?.length) {
						setDialogFields(
							dialogFieldsArg.map((field) => {
								if (field.id === "map_coords") {
									return {
										...field,
										show: value === "Map coordinates",
									};
								}

								if (field.id === "geographic_level") {
									return {
										...field,
										show: value === "Geographic level",
									};
								}

								return field;
							}),
						);
					}
				},
			},
			{
				id: "map_coords",
				caption: ctx.t({
					code: "spatial_footprint.map_coordinates",
					msg: "Map coordinates",
				}),
				type: "mapper",
				placeholder: "",
				mapperGeoJSONField: "geojson",
			},
			{
				id: "geographic_level",
				caption: ctx.t({
					code: "spatial_footprint.geographic_level",
					msg: "Geographic level",
				}),
				type: "custom",
				render: (data: any, _handleFieldChange: any, formData: any) => {
					return (
						<div className="space-y-3">
							<div
								id="spatialFootprint_geographic_level_container"
								className="space-y-3"
							>
								<div className="p-inputgroup">
									<InputText
										value={data || ""}
										readOnly
										className="w-full"
										placeholder={ctx.t({
											code: "spatial_footprint.select_geographic_level",
											msg: "Select geographic level",
										})}
										onClick={() => {
											if (formData["geojson"]) {
												previewGeoJSON(formData["geojson"]);
											}
										}}
									/>
									<Button
										type="button"
										label={ctx.t({
											code: "common.select",
											msg: "Select",
										})}
										icon="pi pi-globe"
										outlined
										onClick={(e: any) => {
											// Adding: tick one or several locations, one row each.
											// Editing a row: one row is one location, so pick one.
											if (contentRepeaterRef.current?.isEditing?.()) {
												treeViewOpen(e);
												return;
											}
											e.preventDefault();
											openMultiRef.current("item");
										}}
									/>
								</div>
							</div>
							<textarea
								id="spatialFootprint_geographic_level"
								name="spatialFootprint_geographic_level"
								className="dts-hidden-textarea"
								style={{ display: "none" }}
							></textarea>
						</div>
					);
				},
			},
			{
				id: "geojson",
				caption: ctx.t({
					code: "common.map_coordinates_geographic_level",
					msg: "Map coordinates / Geographic level",
				}),
				type: "hidden",
				required: true,
			},
		],
		[ctx, treeViewOpen],
	);

	const parsedData = (() => {
		try {
			if (Array.isArray(initialData)) return initialData;
			if (typeof initialData === "string") return JSON.parse(initialData) || [];
			return [];
		} catch {
			return [];
		}
	})();

	const effectiveTreeData = lazyTreeData ?? treeData ?? [];

	// "Add several locations": tick any number of geographic levels and add one
	// footprint row per place in one go (PD-DEC-172).
	const latestItemsRef = useRef<any[]>(parsedData);
	const [multiOpen, setMultiOpen] = useState(false);
	const [multiFilter, setMultiFilter] = useState("");
	const [multiChecked, setMultiChecked] = useState<Record<string, any>>({});
	const [multiBusy, setMultiBusy] = useState(false);
	// "button": opened from Add several locations. "item": opened from
	// Add > Geographic level > Select; the Add dialog closes after applying.
	const [multiMode, setMultiMode] = useState<"button" | "item">("button");
	const flatTree = useMemo(() => {
		const out: { node: any; depth: number; path: string }[] = [];
		const walk = (nodes: any[], depth: number, path: string) => {
			for (const n of nodes || []) {
				out.push({ node: n, depth, path });
				walk(n.children, depth + 1, path ? path + " / " + n.name : n.name);
			}
		};
		walk(effectiveTreeData, 0, "");
		return out;
	}, [effectiveTreeData]);
	const existingDivisionIds = () =>
		new Set(
			(latestItemsRef.current || [])
				.filter((it: any) => it?.map_option === "Geographic level")
				.map((it: any) => String(it?.geojson?.properties?.division_id ?? "")),
		);
	const openMulti = async (mode: "button" | "item" = "button") => {
		setMultiMode(mode);
		try {
			await ensureTreeDataLoaded();
		} catch (err) {
			console.error(err);
		}
		setMultiChecked({});
		setMultiFilter("");
		setMultiOpen(true);
	};
	const applyMulti = async () => {
		const have = existingDivisionIds();
		const picked = Object.values(multiChecked).filter(
			(n: any) => !have.has(String(n.id)),
		);
		const seen = new Set<string>();
		const unique = picked.filter((n: any) =>
			seen.has(String(n.id)) ? false : (seen.add(String(n.id)), true),
		);
		if (!unique.length) {
			setMultiOpen(false);
			if (multiMode === "item") contentRepeaterRef.current?.closeDialog?.();
			return;
		}
		setMultiBusy(true);
		try {
			const items = await Promise.all(
				unique.map(async (n: any) => {
					let geometry: any = null;
					try {
						const res = await fetch(`/${ctx.lang}/api/geojson/${n.id}`);
						if (res.ok) geometry = (await res.json())?.geojson ?? null;
					} catch (err) {
						console.error("Error fetching GeoJSON", err);
					}
					const h = n.hiddenData || {};
					let geojson: any = {
						type: "Feature",
						geometry,
						properties: {
							division_id: n.id,
							division_ids: n.ids ? String(n.ids).split(",") : [n.id],
							import_id: h.importId ?? null,
							level: h.level ?? null,
							name: h.name ?? null,
							national_id: h.nationalId ?? null,
						},
					};
					if (geojson?.geometry?.type) geojson = rewindGeoJSON(geojson);
					return {
						title: n.name,
						map_option: "Geographic level",
						geographic_level: n.path || n.name,
						geojson,
					};
				}),
			);
			// One location picked from the Add dialog keeps a title typed there.
			if (multiMode === "item" && items.length === 1) {
				const typed = String(
					contentRepeaterRef.current?.getFormData?.()?.title ?? "",
				).trim();
				if (typed) items[0].title = typed;
			}
			contentRepeaterRef.current?.addItems?.(items);
			if (multiMode === "item") contentRepeaterRef.current?.closeDialog?.();
			setMultiOpen(false);
		} finally {
			setMultiBusy(false);
		}
	};
	openMultiRef.current = openMulti;
	const multiCount = Object.keys(multiChecked).length;
	const filterText = multiFilter.trim().toLowerCase();

	return (
		<>
			<ContentRepeater
				ctx={ctx}
				divisions={divisions}
				ctryIso3={ctryIso3}
				caption={ctx.t({
					code: "record.spatial_footprint",
					msg: "Spatial footprint",
				})}
				ref={contentRepeaterRef}
				id="spatialFootprint"
				mapper_preview={true}
				extra_actions={[
					{
						label: ctx.t({
							code: "spatial_footprint.add_several",
							msg: "Add several locations",
						}),
						onClick: () => openMulti("button"),
					},
				]}
				table_columns={tableColumns}
				dialog_fields={dialogFields}
				data={parsedData}
				onChange={(items: any) => {
					try {
						latestItemsRef.current = Array.isArray(items) ? items : [];
						onChange?.(Array.isArray(items) ? items : []);
					} catch {
						console.error("Failed to process items.");
					}
				}}
			/>
			<Dialog
				visible={multiOpen}
				onHide={() => setMultiOpen(false)}
				modal
				baseZIndex={4000}
				header={ctx.t({
					code: "spatial_footprint.add_several_title",
					msg: "Tick every location affected",
				})}
				style={{ width: "min(92vw, 48rem)" }}
				footer={
					<div className="flex gap-2 justify-end">
						<Button
							type="button"
							outlined
							label={ctx.t({ code: "common.cancel", msg: "Cancel" })}
							onClick={() => setMultiOpen(false)}
						/>
						<Button
							type="button"
							disabled={!multiCount || multiBusy}
							label={ctx.t(
								{
									code: "spatial_footprint.add_n_places",
									msg: "Add {n} locations to the footprint",
								},
								{ n: multiCount },
							)}
							onClick={applyMulti}
						/>
					</div>
				}
			>
				<p className="mb-2">
					{ctx.t({
						code: "spatial_footprint.add_several_note",
						msg: "Each ticked location becomes its own footprint row. Locations already in the footprint are not added twice. Save the record afterwards.",
					})}
				</p>
				<label htmlFor="sf-multi-filter" className="mr-2">
					{ctx.t({ code: "common.filter", msg: "Filter" })}
				</label>
				<InputText
					id="sf-multi-filter"
					value={multiFilter}
					onChange={(e) => setMultiFilter(e.target.value)}
				/>
				<ul
					className="mt-3"
					style={{ listStyle: "none", padding: 0, maxHeight: "50vh", overflow: "auto" }}
				>
					{flatTree
						.filter(
							({ node, path }) =>
								!filterText ||
								String(node.name).toLowerCase().includes(filterText) ||
								path.toLowerCase().includes(filterText),
						)
						.map(({ node, depth, path }) => {
							const id = "sf-multi-" + node.id;
							return (
								<li key={node.id} style={{ paddingLeft: depth * 20 }}>
									<label
										htmlFor={id}
										style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 28, cursor: "pointer" }}
									>
										<input
											type="checkbox"
											id={id}
											style={{ width: 18, height: 18 }}
											checked={!!multiChecked[node.id]}
											onChange={(e) =>
												setMultiChecked((prev) => {
													const next = { ...prev };
													if (e.target.checked) next[node.id] = { ...node, path: path ? path + " / " + node.name : node.name };
													else delete next[node.id];
													return next;
												})
											}
										/>
										{node.name}
										{filterText && path ? <span style={{ color: "#5b6776" }}> ({path})</span> : null}
									</label>
								</li>
							);
						})}
				</ul>
			</Dialog>
			<Dialog
				visible={isTreeDialogOpen}
				onHide={treeViewDiscard}
				onShow={handleTreeDialogShow}
				modal
				baseZIndex={4000}
				className="tree-dialog"
				header={ctx.t({
					code: "spatial_footprint.select_geographic_level",
					msg: "Select geographic level",
				})}
				style={{ width: "min(92vw, 64rem)" }}
				breakpoints={{
					"1199px": "90vw",
					"767px": "95vw",
				}}
			>
				<div ref={dialogTreeViewRef}>
					<TreeView
						ctx={ctx}
						dialogMode={false}
						ref={treeViewRef}
						treeData={effectiveTreeData}
						caption={ctx.t({
							code: "spatial_footprint.select_geographic_level",
							msg: "Select geographic level",
						})}
						rootCaption={ctx.t({
							code: "spatial_footprint.geographic_levels",
							msg: "Geographic levels",
						})}
						onApply={async (selectedItems: any) => {
							if (contentRepeaterRef.current?.handleFieldChange) {
								const selectedItem = selectedItems?.data?.find(
									(item: any) => item.id == selectedItems.selectedId,
								);
								if (!selectedItem) {
									treeViewDiscard();
									return;
								}

								const parseMaybeJSON = (value: unknown) => {
									if (typeof value !== "string") {
										return value ?? null;
									}
									try {
										return JSON.parse(value);
									} catch {
										return value;
									}
								};

								const metadata = {
									division_id: selectedItems.selectedId || null,
									division_ids: selectedItems.dataIds
										? selectedItems.dataIds.split(",")
										: [],
									import_id: parseMaybeJSON(selectedItem?.importId),
									level: parseMaybeJSON(selectedItem?.level),
									name: parseMaybeJSON(selectedItem?.name),
									national_id: parseMaybeJSON(selectedItem?.nationalId),
								};

								// Always set selected geographic level text first.
								const setFieldGeoLevel = {
									id: "geographic_level",
									value: selectedItems.names,
								};
								contentRepeaterRef.current.handleFieldChange(
									setFieldGeoLevel,
									selectedItems.names,
								);

								let geometry: any = null;
								try {
									const res = await fetch(`/${ctx.lang}/api/geojson/${selectedItem.id}`);
									if (res.ok) {
										const data = await res.json();
										geometry = data?.geojson ?? null;
									}
								} catch (err) {
									console.error("Error fetching GeoJSON", err);
								}

								let geojsonValue: any = {
									type: "Feature",
									geometry,
									properties: metadata,
								};

								if (geojsonValue?.geometry?.type) {
									geojsonValue = rewindGeoJSON(geojsonValue);
								}

								const setFieldGeojson = { id: "geojson", value: geojsonValue };
								contentRepeaterRef.current.handleFieldChange(
									setFieldGeojson,
									geojsonValue,
								);

								treeViewDiscard();
							}
						}}
						onClose={() => {
							treeViewDiscard();
						}}
						appendCss={`
                            ul.tree li div[disable="true"] {
                                color: #ccc;
                            }
                            ul.tree li div[disable="true"] .btn-face.select {
                                display: none;
                            }
                        `}
						disableButtonSelect={true}
						showActionFooter={true}
					/>
				</div>
			</Dialog>
		</>
	);
}
