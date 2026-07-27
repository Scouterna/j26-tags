import { createFileRoute } from "@tanstack/react-router";
import { prisma } from "#/db";
import { requireApiKey } from "#/lib/api-key";
import { toTagDto } from "#/lib/tag-dto";
import { isValidTagId, normalizeTagId } from "#/lib/tag-id";

/**
 * Machine API: resolve a single tag id to its metadata. The id is normalised
 * first, so `04:a2:1b` and `04A21B` both work.
 */
export const Route = createFileRoute("/api/tags/$tagId")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				try {
					requireApiKey(request);
				} catch (err) {
					if (err instanceof Response) return err;
					throw err;
				}

				const tagId = normalizeTagId(params.tagId);
				if (!isValidTagId(tagId)) {
					return Response.json({ error: "invalid_tag_id" }, { status: 400 });
				}

				const tag = await prisma.tag.findUnique({ where: { id: tagId } });
				if (!tag) {
					return Response.json({ error: "not_found" }, { status: 404 });
				}

				return Response.json(toTagDto(tag));
			},
		},
	},
});
