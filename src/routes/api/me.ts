import { createFileRoute } from "@tanstack/react-router";
import { getCookie } from "@tanstack/react-start/server";
import { verifyAndGetUser } from "#/lib/auth";
import { getCapabilities } from "#/lib/permissions";
import { ACCESS_TOKEN_COOKIE } from "#/server/auth";

/**
 * Who am I, according to the shell's session cookie? Cookie auth only — the
 * machine API key does not open this endpoint.
 */
export const Route = createFileRoute("/api/me")({
	server: {
		handlers: {
			GET: async () => {
				const token = getCookie(ACCESS_TOKEN_COOKIE);
				const user = token ? await verifyAndGetUser(token) : null;

				if (!user) {
					return Response.json({ error: "unauthorized" }, { status: 401 });
				}

				const { isAdmin, canManage, canLookup } = getCapabilities(user.roles);

				return Response.json({
					user: {
						sub: user.sub,
						name: user.name,
						email: user.email,
						preferredUsername: user.preferredUsername,
						picture: user.picture ?? null,
					},
					roles: user.roles,
					capabilities: { isAdmin, canManage, canLookup },
				});
			},
		},
	},
});
