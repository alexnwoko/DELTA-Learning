// Top navigation, ICT design guardrails step G3 (unisdr/delta-design@a86cc3a,
// DESIGN.md "Top nav" and menu structure). Built as ICT's own example page
// builds it (example-page-source/src/ui.jsx NavMenu and ClickMenu): React
// Aria MenuTrigger, Menu and Popover. react-aria-components 1.22.1 has no
// MenuBar component. Styles in app/styles/topnav.css, ICT tokens only.
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
	Button,
	Menu,
	MenuItem,
	MenuTrigger,
	Popover,
	Separator,
} from "react-aria-components";
import { ChevronDown, ChevronsUpDown, Menu as MenuIcon, X } from "lucide-react";
import { Link } from "react-router";

export interface NavItem {
	id: string;
	label: string;
	/** Where the item goes; the menu navigates with onAction. */
	href?: string;
	/** Runs on choose; omitted for a separator. */
	onAction?: () => void;
	separator?: boolean;
}

export interface NavGroup {
	id: string;
	label: string;
	current?: boolean;
	/** A group with items opens a menu; one without is a plain link to href. */
	items?: NavItem[];
	href?: string;
}

function MenuBody({ label, items }: { label: string; items: NavItem[] }) {
	return (
		<Menu
			className="delta-menu-list"
			aria-label={label}
			onAction={(key) => items.find((it) => it.id === key)?.onAction?.()}
		>
			{items.map((it) =>
				it.separator ? (
					<Separator key={it.id} className="delta-menu-sep" />
				) : (
					<MenuItem
						key={it.id}
						id={it.id}
						textValue={it.label}
						className="delta-menu-item"
					>
						{it.label}
					</MenuItem>
				),
			)}
		</Menu>
	);
}

/** A top-nav menu: opens on hover (mouse), press or keyboard. */
function NavMenu({
	group,
	openId,
	setOpenId,
	align,
}: {
	group: NavGroup;
	openId: string | null;
	setOpenId: (fn: (cur: string | null) => string | null) => void;
	align: "start" | "end";
}) {
	const open = openId === group.id;
	const timers = useRef<{
		o?: ReturnType<typeof setTimeout>;
		c?: ReturnType<typeof setTimeout>;
	}>({});
	const hoverOpened = useRef(false);
	const pressing = useRef(false);
	const host = useRef<HTMLDivElement>(null);

	const clear = () => {
		clearTimeout(timers.current.o);
		clearTimeout(timers.current.c);
	};
	const enter = (e: React.PointerEvent) => {
		if (e.pointerType !== "mouse") return;
		clear();
		timers.current.o = setTimeout(() => {
			hoverOpened.current = true;
			setOpenId(() => group.id);
		}, 80);
	};
	const leave = (e: React.PointerEvent) => {
		if (e.pointerType !== "mouse") return;
		clear();
		timers.current.c = setTimeout(
			() => setOpenId((cur) => (cur === group.id ? null : cur)),
			200,
		);
	};
	const onOpenChange = (next: boolean) => {
		// A mouse press on a trigger that hover already opened keeps it open.
		if (!next && pressing.current && hoverOpened.current) return;
		if (!next) hoverOpened.current = false;
		setOpenId((cur) => (next ? group.id : cur === group.id ? null : cur));
	};

	// Close on a press outside: the popover is non-modal.
	useEffect(() => {
		if (!open) return;
		const down = (e: PointerEvent) => {
			const t = e.target as Element | null;
			if (host.current && t && host.current.contains(t)) return;
			if (t?.closest?.("[data-nav-pop]")) return;
			setOpenId((cur) => (cur === group.id ? null : cur));
		};
		document.addEventListener("pointerdown", down);
		return () => document.removeEventListener("pointerdown", down);
	}, [open, group.id, setOpenId]);

	useEffect(() => clear, []);

	return (
		<div
			ref={host}
			className="relative flex"
			onPointerEnter={enter}
			onPointerLeave={leave}
			onPointerDownCapture={() => {
				pressing.current = true;
				setTimeout(() => {
					pressing.current = false;
				}, 0);
			}}
		>
			<MenuTrigger isOpen={open} onOpenChange={onOpenChange}>
				<Button
					className="delta-nav-trigger"
					data-current={group.current ? "" : undefined}
				>
					{group.label}
					<ChevronDown className="delta-i delta-chev" aria-hidden="true" />
				</Button>
				<Popover
					className="delta-pop"
					placement={align === "end" ? "bottom end" : "bottom start"}
					offset={0}
					isNonModal
				>
					<div className="delta-pop-gap" data-nav-pop>
						<div className="delta-pop-card">
							<MenuBody
								label={group.label}
								items={(group.items ?? []).map((it) => ({
									...it,
									onAction: () => {
										setOpenId(() => null);
										it.onAction?.();
									},
								}))}
							/>
						</div>
					</div>
				</Popover>
			</MenuTrigger>
		</div>
	);
}

/** Click-only menu: the account (avatar) menu. */
function ClickMenu({
	trigger,
	label,
	items,
	placement,
}: {
	trigger: ReactNode;
	label: string;
	items: NavItem[];
	placement: "bottom start" | "bottom end";
}) {
	return (
		<MenuTrigger>
			{trigger}
			<Popover className="delta-pop" placement={placement} offset={4}>
				<div className="delta-pop-card">
					<MenuBody label={label} items={items} />
				</div>
			</Popover>
		</MenuTrigger>
	);
}

export interface TopNavProps {
	/** Logo or wordmark, left. */
	brand: ReactNode;
	siteName?: string;
	/** The overline above the site name. */
	siteLabel: string;
	/** Present when the user may switch instance: the site name is then a button. */
	onSwitchSite?: () => void;
	switchSiteLabel: string;
	groups: NavGroup[];
	navLabel: string;
	mobileNavLabel: string;
	/** Initials for the avatar; omitted when signed out. */
	account?: { initials: string; label: string; items: NavItem[] };
	/** Shown instead of the avatar when signed out, for example a sign-in link. */
	signedOut?: ReactNode;
	rtl: boolean;
}

export function TopNav({
	brand,
	siteName,
	siteLabel,
	onSwitchSite,
	switchSiteLabel,
	groups,
	navLabel,
	mobileNavLabel,
	account,
	signedOut,
	rtl,
}: TopNavProps) {
	const [openNav, setOpenNav] = useState<string | null>(null);
	const [mobileOpen, setMobileOpen] = useState(false);
	const endAlign = rtl ? "start" : "end";

	const site = siteName ? (
		<span className="flex min-w-0 flex-col">
			<span className="t-overline hidden text-fg-2 md:block">{siteLabel}</span>
			<span className="delta-site-name truncate">{siteName}</span>
		</span>
	) : null;

	return (
		<div className="delta-topnav-inner">
			<div className="flex min-w-0 items-center gap-4">
				{brand}
				{siteName ? (
					<>
						<span
							className="hidden h-6 w-px bg-border md:block"
							aria-hidden="true"
						/>
						{onSwitchSite ? (
							<Button
								className="delta-site-btn"
								aria-label={`${siteLabel} ${siteName}, ${switchSiteLabel}`}
								onPress={onSwitchSite}
							>
								{site}
								<ChevronsUpDown
									className="delta-i delta-chev text-fg-2"
									aria-hidden="true"
								/>
							</Button>
						) : (
							<span className="delta-site-static">{site}</span>
						)}
					</>
				) : null}
			</div>
			<div className="flex items-center gap-4">
				<nav className="hidden gap-1 md:flex" aria-label={navLabel}>
					{groups.map((g, i) =>
						g.items ? (
							<NavMenu
								key={g.id}
								group={g}
								openId={openNav}
								setOpenId={setOpenNav}
								align={
									i === groups.length - 1 ? endAlign : rtl ? "end" : "start"
								}
							/>
						) : (
							<Link
								key={g.id}
								to={g.href ?? "#"}
								className="delta-nav-trigger"
								aria-current={g.current ? "page" : undefined}
								data-current={g.current ? "" : undefined}
							>
								{g.label}
							</Link>
						),
					)}
				</nav>
				{account ? (
					<ClickMenu
						placement={rtl ? "bottom start" : "bottom end"}
						label={account.label}
						items={account.items}
						trigger={
							<Button className="delta-avatar" aria-label={account.label}>
								{account.initials}
							</Button>
						}
					/>
				) : (
					signedOut
				)}
				{groups.length > 0 ? (
					<Button
						className="delta-icon-btn delta-nav-toggle"
						aria-label={mobileNavLabel}
						aria-expanded={mobileOpen}
						onPress={() => setMobileOpen((o) => !o)}
					>
						{mobileOpen ? (
							<X className="delta-i" aria-hidden="true" />
						) : (
							<MenuIcon className="delta-i" aria-hidden="true" />
						)}
					</Button>
				) : null}
			</div>
			{mobileOpen ? (
				<nav className="delta-mnav md:hidden" aria-label={mobileNavLabel}>
					{groups.map((g) => (
						<div key={g.id}>
							{g.items ? (
								<>
									<h2 className="delta-mnav-title">{g.label}</h2>
									{g.items
										.filter((it) => !it.separator)
										.map((it) => (
											<Link
												key={it.id}
												to={it.href ?? "#"}
												className="delta-mnav-link"
												onClick={() => setMobileOpen(false)}
											>
												{it.label}
											</Link>
										))}
								</>
							) : (
								<Link
									to={g.href ?? "#"}
									className="delta-mnav-link"
									onClick={() => setMobileOpen(false)}
								>
									{g.label}
								</Link>
							)}
						</div>
					))}
				</nav>
			) : null}
		</div>
	);
}
