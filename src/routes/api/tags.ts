import { createFileRoute } from "@tanstack/react-router";
import { prisma } from "#/db";
import { requireApiKey } from "#/lib/api-key";
import { toTagDto } from "#/lib/tag-dto";

/**
 * Machine API: list every tag. Guarded by the static `TAGS_API_KEY`, not by the
 * Keycloak cookie.
 */
export const Route = createFileRoute("/api/tags")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				try {
					requireApiKey(request);
				} catch (err) {
					if (err instanceof Response) return err;
					throw err;
				}

				const tags = await prisma.tag.findMany({
					orderBy: [{ group: "asc" }, { id: "asc" }],
				});

				return Response.json({ tags: tags.map(toTagDto) });
			},
		},
	},
});
