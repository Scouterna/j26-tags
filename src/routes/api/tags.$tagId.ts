import { createFileRoute } from "@tanstack/react-router";
import { prisma } from "#/db";
import { requireApiKey } from "#/lib/api-key";
import { resolveTag } from "#/lib/resolve-tag";
import { toTagDto } from "#/lib/tag-dto";
import { parseTagId } from "#/lib/tag-input";

/**
 * Machine API: resolve a single tag id to its group and coordinates. The id is
 * normalised first, so `04:a2:1b` and `04A21B` both work.
 *
 * Registering happens on the collection route (POST /api/tags), so this route is
 * read-only; other methods are rejected explicitly rather than falling through to
 * the SSR router, which would answer 200 with the app's HTML shell.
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

				const tagId = parseTagId(params.tagId);
				if (!tagId) {
					return Response.json({ error: "invalid_tag_id" }, { status: 400 });
				}

				const tag = await prisma.tag.findUnique({ where: { id: tagId } });
				if (!tag) {
					return Response.json({ error: "not_found" }, { status: 404 });
				}

				const [group, member] = await Promise.all([
					tag.groupId
						? prisma.group.findUnique({
								where: { groupId: tag.groupId },
								select: { groupId: true, name: true, lat: true, lng: true },
							})
						: Promise.resolve(null),
					tag.memberNo
						? prisma.member.findUnique({
								where: { memberNo: tag.memberNo },
								select: { memberNo: true, lat: true, lng: true },
							})
						: Promise.resolve(null),
				]);

				return Response.json(toTagDto(resolveTag(tag, group, member)));
			},

			POST: () => methodNotAllowed(),
			PUT: () => methodNotAllowed(),
			PATCH: () => methodNotAllowed(),
			DELETE: () => methodNotAllowed(),
		},
	},
});

function methodNotAllowed(): Response {
	return Response.json(
		{ error: "method_not_allowed" },
		{ status: 405, headers: { Allow: "GET" } },
	);
}
