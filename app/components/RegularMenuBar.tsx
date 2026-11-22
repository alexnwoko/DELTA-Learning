import { useLocation, useNavigate, useSubmit, Link } from "react-router";
import { urlLang } from "~/utils/url";
import { ViewContext } from "../frontend/context";
import { TopNav, type NavGroup, type NavItem } from "../frontend/shell/TopNav";

interface Props {
	isLoggedIn: boolean;
	isCountryAccountSelected: boolean;
	siteName?: string;
	userRole: string;
	firstName?: string;
	lastName?: string;
	activeInstanceCount?: number;
}

// Top menu, ICT design guardrails step G3 (DESIGN.md "Top nav" and menu
// structure, unisdr/delta-design@a86cc3a; PD-DEC-91). Data, Analysis, About,
// Settings and the account menu as ICT lists them. Geoportal stays a
// top-level item beside Analysis (PD-DEC-86, D27; ICT question Q-10).
// Human effects is not in the Settings menu (ICT: a sub-feature of Disaster
// impact); its page stays reachable from the settings tabs (PD-DEC-91).
export default function RegularMenuBar({
	isLoggedIn,
	userRole,
	isCountryAccountSelected,
	siteName,
	firstName,
	lastName,
	activeInstanceCount = 0,
}: Props) {
	const ctx = new ViewContext();
	const location = useLocation();
	const submit = useSubmit();
	const navigate = useNavigate();
	const path = location.pathname;

	const initials =
		`${(firstName || "").trim().charAt(0)}${(lastName || "").trim().charAt(0)}`.toUpperCase();

	const link = (id: string, label: string, to: string): NavItem => {
		const href = ctx.url(to);
		return { id, label, href, onAction: () => navigate(href) };
	};
	const under = (...prefixes: string[]) =>
		prefixes.some((p) => path.startsWith(ctx.url(p)));

	const openInstanceSwitcher = () => {
		const redirectTo = `${location.pathname}${location.search}`;
		navigate(
			`${ctx.url("/user/select-instance")}?redirectTo=${encodeURIComponent(redirectTo)}`,
		);
	};

	const groups: NavGroup[] = [];
	if (isLoggedIn && isCountryAccountSelected) {
		groups.push(
			{
				id: "data",
				label: ctx.t({ code: "nav.data", msg: "Data" }),
				current: under(
					"/hazardous-event",
					"/disaster-event",
					"/disaster-record",
				),
				items: [
					link(
						"hazardous-events",
						ctx.t({ code: "nav.hazardous_events", msg: "Hazardous events" }),
						"/hazardous-event",
					),
					link(
						"disaster-events",
						ctx.t({ code: "nav.disaster_events", msg: "Disaster events" }),
						"/disaster-event",
					),
					link(
						"disaster-impact",
						ctx.t({ code: "nav.disaster_impact", msg: "Disaster impact" }),
						"/disaster-record",
					),
				],
			},
			{
				// One item per Analysis dashboard tab, in the tab order
				// (DASHBOARD_VIEWS, app/frontend/analytics/dashboard/views.ts).
				// Each opens its own tab; the old /analytics/hazards,
				// /sectors and /disaster-events paths still redirect.
				id: "analysis",
				label: ctx.t({ code: "nav.analysis", msg: "Analysis" }),
				current: under("/analytics"),
				items: [
					link(
						"analysis-disaster-impacts",
						ctx.t({
							code: "nav.analysis_disaster_impacts",
							msg: "Disaster impacts",
						}),
						"/analytics",
					),
					link(
						"analysis-hazardous-events",
						ctx.t({
							code: "nav.analysis_hazardous_events",
							msg: "Hazardous events",
						}),
						"/analytics?dim=hazardous_event",
					),
					link(
						"analysis-disaster-events",
						ctx.t({
							code: "nav.analysis_disaster_events",
							msg: "Disaster events",
						}),
						"/analytics?dim=disaster_event",
					),
					link(
						"analysis-sectors",
						ctx.t({ code: "nav.analysis_sectors", msg: "Sectors" }),
						"/analytics?view=sectors",
					),
				],
			},
			{
				id: "geoportal",
				label: ctx.t({ code: "nav.geoportal", msg: "Geoportal" }),
				current: under("/geoportal"),
				href: ctx.url("/geoportal"),
			},
		);
	}
	groups.push({
		id: "about",
		label: ctx.t({ code: "nav.about", msg: "About" }),
		current: under("/about"),
		items: [
			link(
				"about-the-system",
				ctx.t({ code: "nav.about_the_system", msg: "About the system" }),
				"/about/about-the-system",
			),
			link(
				"technical-specifications",
				ctx.t({
					code: "nav.technical_specifications",
					msg: "Technical specifications",
				}),
				"/about/technical-specifications",
			),
			link(
				"partners",
				ctx.t({ code: "nav.partners", msg: "Partners" }),
				"/about/partners",
			),
			link(
				"methodologies",
				ctx.t({ code: "nav.methodologies", msg: "Methodologies" }),
				"/about/methodologies",
			),
			link(
				"support",
				ctx.t({ code: "nav.support", msg: "Support" }),
				"/about/support",
			),
			link("faq", ctx.t({ code: "nav.faq", msg: "FAQ" }), "/about/faq"),
		],
	});
	if (isLoggedIn && userRole === "admin") {
		groups.push({
			id: "settings",
			label: ctx.t({ code: "nav.settings", msg: "Settings" }),
			current: under("/settings"),
			items: [
				link(
					"system-settings",
					ctx.t({ code: "nav.system_settings", msg: "System settings" }),
					"/settings/system",
				),
				link(
					"access-management",
					ctx.t({ code: "nav.access_management", msg: "Access management" }),
					"/settings/access-mgmnt",
				),
				link(
					"organization-management",
					ctx.t({
						code: "nav.organization_management",
						msg: "Organization management",
					}),
					"/settings/organizations",
				),
				link(
					"geographic-levels",
					ctx.t({ code: "nav.geographic_levels", msg: "Geographic levels" }),
					"/settings/geography",
				),
				link(
					"sectors",
					ctx.t({ code: "nav.sectors", msg: "Sectors" }),
					"/settings/sectors",
				),
				link(
					"api-keys",
					ctx.t({ code: "nav.api_keys", msg: "API keys" }),
					"/settings/api-key",
				),
				link(
					"assets",
					ctx.t({ code: "nav.assets", msg: "Assets" }),
					"/settings/assets",
				),
			],
		});
	}

	const accountLabel = ctx.t({ code: "nav.account_menu", msg: "Account menu" });
	const account = isLoggedIn
		? {
				initials: initials || "?",
				label: accountLabel,
				items: [
					link(
						"profile",
						ctx.t({ code: "nav.profile", msg: "Profile" }),
						"/user/profile",
					),
					link(
						"change-password",
						ctx.t({ code: "nav.change_password", msg: "Change password" }),
						"/user/change-password",
					),
					link(
						"totp",
						ctx.t({ code: "nav.totp_2fa", msg: "TOTP (2FA)" }),
						"/user/totp-enable",
					),
					{ id: "sep", label: "", separator: true },
					{
						id: "sign-out",
						label: ctx.t({ code: "nav.sign_out", msg: "Sign out" }),
						onAction: () =>
							submit(null, { method: "post", action: ctx.url("/user/logout") }),
					},
				],
			}
		: undefined;

	const signedOut = path.includes(ctx.url("user/login")) ? null : (
		<Link to={urlLang(ctx.lang, "/user/login")} className="delta-nav-trigger">
			{ctx.t({ code: "common.signin", msg: "Sign-in" })}
		</Link>
	);

	return (
		<TopNav
			brand={
				// The DELTA Resilience logo (Alex, 2026-10-19), on every page.
				<img
					src="/assets/images/delta-resilience-logo.png"
					alt="DELTA Resilience: Disaster Event Loss and Damage Tracking and Analysis for Resilience"
					width={705}
					height={130}
					className="h-8 w-auto shrink-0"
				/>
			}
			siteName={siteName}
			siteLabel={ctx.t({ code: "nav.site", msg: "Site" })}
			onSwitchSite={
				isLoggedIn && activeInstanceCount > 1 ? openInstanceSwitcher : undefined
			}
			switchSiteLabel={ctx.t({ code: "nav.switch_instance", msg: "Switch" })}
			groups={groups}
			navLabel={ctx.t({ code: "nav.main", msg: "Main" })}
			mobileNavLabel={ctx.t({ code: "nav.navigation", msg: "Navigation" })}
			account={account}
			signedOut={signedOut}
			rtl={ctx.lang === "ar"}
		/>
	);
}
