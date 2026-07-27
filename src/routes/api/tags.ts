import { createFileRoute } from "@tanstack/react-router";
import { prisma } from "#/db";
import { requireApiKey } from "#/lib/api-key";
import { resolveTags } from "#/lib/resolve-tag";
import { API_ACTOR_NAME, toTagDto } from "#/lib/tag-dto";
import { parseTagId, parseTagRefs } from "#/lib/tag-input";

/**
 * Machine API for the tag registry. Guarded by the static `TAGS_API_KEY`, never by
 * the Keycloak cookie.
 *
 * Errors carry a stable `error` code rather than a human message — machine clients
 * should match on the code, not on prose that may be reworded.
 */

/**
 * Fields that used to live on a tag and are now owned by Group/Member. Note
 * `groupId` is NOT here — it is the tag's own reference column, unchanged.
 */
const MOVED_FIELDS = ["group", "lat", "lng"] as const;

export const Route = createFileRoute("/api/tags")({
	server: {
		handlers: {
			// List every tag, with group name and coordinates resolved.
			GET: async ({ request }) => {
				const denied = checkKey(request);
				if (denied) return denied;

				const tags = await prisma.tag.findMany({
					orderBy: [{ groupId: "asc" }, { id: "asc" }],
				});

				const groupIds = [
					...new Set(tags.map((t) => t.groupId).filter((n) => n !== null)),
				];
				const memberNos = [
					...new Set(tags.map((t) => t.memberNo).filter((n) => n !== null)),
				];

				const [groups, members] = await Promise.all([
					prisma.group.findMany({
						where: { groupId: { in: groupIds } },
						select: { groupId: true, name: true, lat: true, lng: true },
					}),
					prisma.member.findMany({
						where: { memberNo: { in: memberNos } },
						select: { memberNo: true, lat: true, lng: true },
					}),
				]);

				return Response.json({
					tags: resolveTags(tags, groups, members).map(toTagDto),
				});
			},

			// Register a new tag against a group number, a member number, or both.
			// Deliberately not an upsert: re-registering an id that already exists is
			// far more likely to be a mistake than an intent to overwrite, so it is a
			// 409 rather than a silent replacement.
			POST: async ({ request }) => {
				const denied = checkKey(request);
				if (denied) return denied;

				let body: unknown;
				try {
					body = await request.json();
				} catch {
					return Response.json({ error: "invalid_json" }, { status: 400 });
				}
				if (typeof body !== "object" || body === null || Array.isArray(body)) {
					return Response.json({ error: "invalid_body" }, { status: 400 });
				}

				const raw = body as Record<string, unknown>;

				// Reject the old fields loudly instead of ignoring them: a client still
				// sending a group name and coordinates would otherwise believe it had
				// stored them.
				const moved = MOVED_FIELDS.filter((f) => raw[f] !== undefined);
				if (moved.length > 0) {
					return Response.json(
						{
							error: "moved_field",
							fields: moved,
							hint: "Group name and coordinates now live on the group/member records. Send groupId and/or memberNo instead.",
						},
						{ status: 400 },
					);
				}

				const tagId = parseTagId(raw.tagId);
				if (!tagId) {
					return Response.json({ error: "invalid_tag_id" }, { status: 400 });
				}

				const refs = parseTagRefs(raw);
				if (!refs.ok) {
					return Response.json({ error: refs.code }, { status: 400 });
				}

				const existing = await prisma.tag.findUnique({
					where: { id: tagId },
					select: { id: true },
				});
				if (existing) {
					return Response.json(
						{ error: "already_exists", tagId },
						{ status: 409 },
					);
				}

				const tag = await prisma.tag.create({
					data: {
						id: tagId,
						...refs.value,
						// No JWT on this path, so there is no Keycloak sub to record.
						updatedBy: null,
						updatedByName: API_ACTOR_NAME,
					},
				});

				// Resolve before responding so the caller can see whether the numbers it
				// sent actually match anything — a 201 with resolved:false means the tag
				// was stored but its group/member has not been imported yet.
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

				const [resolved] = resolveTags(
					[tag],
					group ? [group] : [],
					member ? [member] : [],
				);

				return Response.json(toTagDto(resolved), { status: 201 });
			},

			// Without these, an unhandled method falls through to the SSR router and
			// answers 200 with the app's HTML shell — which a machine client could
			// easily mistake for success.
			PUT: () => methodNotAllowed("GET, POST"),
			PATCH: () => methodNotAllowed("GET, POST"),
			DELETE: () => methodNotAllowed("GET, POST"),
		},
	},
});

/** Returns a Response to send when the key is missing or wrong, else null. */
function checkKey(request: Request): Response | null {
	try {
		requireApiKey(request);
		return null;
	} catch (err) {
		if (err instanceof Response) return err;
		throw err;
	}
}

function methodNotAllowed(allow: string): Response {
	return Response.json(
		{ error: "method_not_allowed" },
		{ status: 405, headers: { Allow: allow } },
	);
}
