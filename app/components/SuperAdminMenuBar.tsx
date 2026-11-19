import { Link, useLocation, useNavigate, useSubmit } from "react-router";
import { urlLang } from "~/utils/url";
import { ViewContext } from "../frontend/context";
import { TopNav, type NavGroup, type NavItem } from "../frontend/shell/TopNav";

interface Props {
	isLoggedIn: boolean;
	siteName?: string;
	firstName?: string;
	lastName?: string;
}

// Super admin top menu on the shared top nav (ICT design guardrails step G3,
// PD-DEC-91). Same destinations as before; the look follows DESIGN.md "Top nav".
export default function SuperAdminMenuBar({
	isLoggedIn,
	siteName,
	firstName,
	lastName,
}: Props) {
	const ctx = new ViewContext();
	const location = useLocation();
	const submit = useSubmit();
	const navigate = useNavigate();

	const initials =
		`${(firstName || "").trim().charAt(0)}${(lastName || "").trim().charAt(0)}`.toUpperCase();

	const link = (id: string, label: string, to: string): NavItem => {
		const href = ctx.url(to);
		return { id, label, href, onAction: () => navigate(href) };
	};

	const groups: NavGroup[] = isLoggedIn
		? [
				{
					id: "super-admin",
					label: ctx.t({ code: "nav.super_admin", msg: "Super admin" }),
					current: location.pathname.startsWith(ctx.url("/admin")),
					items: [
						link(
							"country-accounts",
							"Country accounts management",
							"/admin/country-accounts",
						),
						link(
							"fictitious-countries",
							"Fictitious country management",
							"/admin/fictitious-country-mgmt",
						),
					],
				},
			]
		: [];

	const accountLabel = ctx.t({ code: "nav.account_menu", msg: "Account menu" });
	const account = isLoggedIn
		? {
				initials: initials || "?",
				label: accountLabel,
				items: [
					{
						id: "sign-out",
						label: ctx.t({ code: "nav.sign_out", msg: "Sign out" }),
						onAction: () =>
							submit(null, {
								method: "post",
								action: ctx.url("/admin/logout"),
							}),
					},
				],
			}
		: undefined;

	const signedOut = location.pathname.includes(
		ctx.url("admin/login"),
	) ? null : (
		<Link to={urlLang(ctx.lang, "/admin/login")} className="delta-nav-trigger">
			{ctx.t({ code: "common.signin", msg: "Sign-in" })}
		</Link>
	);

	return (
		<TopNav
			brand={
				<span className="t-body-strong shrink-0 text-accent">
					DELTA Resilience
				</span>
			}
			siteName={siteName}
			siteLabel={ctx.t({ code: "nav.site", msg: "Site" })}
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
