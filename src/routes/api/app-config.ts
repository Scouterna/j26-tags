import { createFileRoute } from "@tanstack/react-router";
import { getCookie } from "@tanstack/react-start/server";
import { verifyAndGetUser } from "#/lib/auth";
import { getCapabilities } from "#/lib/permissions";
import { ACCESS_TOKEN_COOKIE } from "#/server/auth";

/**
 * Shell navigation registration. j26-app fetches this and only renders the nav
 * item when it returns 200, so returning 401 for a user without any tags role
 * hides the tool entirely.
 */
export const Route = createFileRoute("/api/app-config")({
	server: {
		handlers: {
			GET: async () => {
				const token = getCookie(ACCESS_TOKEN_COOKIE);
				const user = token ? await verifyAndGetUser(token) : null;

				const caps = getCapabilities(user?.roles ?? []);
				if (!user || !caps.canLookup) {
					return new Response("Unauthorized", { status: 401 });
				}

				const navigation = [
					{
						type: "page",
						id: "page_tags",
						label: "Slå upp tagg",
						icon: "nfc",
						path: "/_services/tags",
					},
				];

				// Only managers get the admin entry; lookup-only staff never see it.
				if (caps.canManage) {
					navigation.push({
						type: "page",
						id: "page_tags_admin",
						label: "Hantera taggar",
						icon: "tags",
						path: "/_services/tags/admin",
					});
				}

				return Response.json({ navigation });
			},
		},
	},
});
