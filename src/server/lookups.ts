import { createServerFn } from "@tanstack/react-start";
import { prisma } from "#/db";
import type { AppUser } from "#/lib/auth";
import {
	CsvFormatError,
	type CsvRowError,
	parseGroupCsv,
	parseMemberCsv,
} from "#/lib/csv";
import { getCapabilities } from "#/lib/permissions";
import {
	parseCoordinates,
	parseGroupFields,
	parseReferenceNo,
} from "#/lib/tag-input";
import { requireUser } from "#/server/auth";
import { withLogging } from "#/server/utils";

/**
 * Server functions for the two lookup tables a tag resolves against: Group
 * (number to name and camp site) and Member (number to the member's position).
 *
 * Both are populated by CSV import and correctable by hand, and neither is
 * referenced by a foreign key — deleting a group does not delete tags pointing at
 * it, those tags simply become unresolved. That is deliberate, but it means delete
 * is a quieter operation than it looks, so the counts are reported back.
 */

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const MAX_IMPORT_ROWS = 20000;

async function requireLookup(): Promise<AppUser> {
	const user = await requireUser();
	if (!getCapabilities(user.roles).canLookup) {
		throw new Response("Forbidden", { status: 403 });
	}
	return user;
}

async function requireManage(): Promise<AppUser> {
	const user = await requireUser();
	if (!getCapabilities(user.roles).canManage) {
		throw new Response("Forbidden", { status: 403 });
	}
	return user;
}

function badRequest(message: string): never {
	throw new Response(message, { status: 400 });
}

function editorStamp(user: AppUser) {
	return { updatedBy: user.sub, updatedByName: user.name };
}

export interface ListInput {
	query?: string;
	page?: number;
	pageSize?: number;
}

function paging(input: ListInput) {
	const page = Math.max(1, Math.floor(input.page ?? 1));
	const pageSize = Math.min(
		MAX_PAGE_SIZE,
		Math.max(1, Math.floor(input.pageSize ?? DEFAULT_PAGE_SIZE)),
	);
	return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

// ── Groups ───────────────────────────────────────────────────────────────────

export const listGroups = createServerFn({ method: "GET" })
	.inputValidator((input: ListInput | undefined) => input ?? {})
	.handler(({ data }) =>
		withLogging("listGroups", async () => {
			await requireLookup();
			const { page, pageSize, skip, take } = paging(data);

			const query = data.query?.trim() ?? "";
			const where = query
				? {
						OR: [
							{ groupId: { contains: query, mode: "insensitive" as const } },
							{ name: { contains: query, mode: "insensitive" as const } },
						],
					}
				: {};

			const [groups, total] = await Promise.all([
				prisma.group.findMany({ where, orderBy: { name: "asc" }, skip, take }),
				prisma.group.count({ where }),
			]);

			return { groups, total, page, pageSize };
		}),
	);

export const getGroup = createServerFn({ method: "GET" })
	.inputValidator((input: { groupId: string }) => input)
	.handler(({ data }) =>
		withLogging("getGroup", async () => {
			await requireLookup();
			const groupId = parseReferenceNo(data.groupId);
			if (!groupId) badRequest("Ogiltigt kårnummer.");

			const group = await prisma.group.findUnique({ where: { groupId } });
			if (!group) throw new Response("Not Found", { status: 404 });

			// How many tags point here — useful before editing or deleting.
			const tagCount = await prisma.tag.count({ where: { groupId } });
			return { group, tagCount };
		}),
	);

export interface GroupInput {
	groupId: string;
	name: string;
	lat?: number | string | null;
	lng?: number | string | null;
}

export const createGroup = createServerFn({ method: "POST" })
	.inputValidator((input: GroupInput) => input)
	.handler(({ data }) =>
		withLogging("createGroup", async () => {
			const user = await requireManage();

			const groupId = parseReferenceNo(data.groupId);
			if (!groupId) badRequest("Ogiltigt kårnummer.");

			const fields = parseGroupFields(data);
			if (!fields.ok) badRequest(fields.message);

			const existing = await prisma.group.findUnique({ where: { groupId } });
			if (existing) {
				throw new Response(`Kåren ${groupId} finns redan.`, { status: 409 });
			}

			return prisma.group.create({
				data: { groupId, ...fields.value, ...editorStamp(user) },
			});
		}),
	);

export const updateGroup = createServerFn({ method: "POST" })
	.inputValidator((input: GroupInput) => input)
	.handler(({ data }) =>
		withLogging("updateGroup", async () => {
			const user = await requireManage();

			// The number is the identity tags point at, so it is not editable.
			const groupId = parseReferenceNo(data.groupId);
			if (!groupId) badRequest("Ogiltigt kårnummer.");

			const fields = parseGroupFields(data);
			if (!fields.ok) badRequest(fields.message);

			const existing = await prisma.group.findUnique({ where: { groupId } });
			if (!existing) throw new Response("Not Found", { status: 404 });

			return prisma.group.update({
				where: { groupId },
				data: { ...fields.value, ...editorStamp(user) },
			});
		}),
	);

export const deleteGroup = createServerFn({ method: "POST" })
	.inputValidator((input: { groupId: string }) => input)
	.handler(({ data }) =>
		withLogging("deleteGroup", async () => {
			await requireManage();

			const groupId = parseReferenceNo(data.groupId);
			if (!groupId) badRequest("Ogiltigt kårnummer.");

			const existing = await prisma.group.findUnique({ where: { groupId } });
			if (!existing) throw new Response("Not Found", { status: 404 });

			// No cascade: tags keep the number and become unresolved. Report how many
			// so the caller can warn.
			const orphaned = await prisma.tag.count({ where: { groupId } });
			await prisma.group.delete({ where: { groupId } });
			return { groupId, orphaned };
		}),
	);

// ── Members ──────────────────────────────────────────────────────────────────

export const listMembers = createServerFn({ method: "GET" })
	.inputValidator((input: ListInput | undefined) => input ?? {})
	.handler(({ data }) =>
		withLogging("listMembers", async () => {
			await requireLookup();
			const { page, pageSize, skip, take } = paging(data);

			const query = data.query?.trim() ?? "";
			const where = query
				? { memberNo: { contains: query, mode: "insensitive" as const } }
				: {};

			const [members, total] = await Promise.all([
				prisma.member.findMany({
					where,
					orderBy: { memberNo: "asc" },
					skip,
					take,
				}),
				prisma.member.count({ where }),
			]);

			return { members, total, page, pageSize };
		}),
	);

export const getMember = createServerFn({ method: "GET" })
	.inputValidator((input: { memberNo: string }) => input)
	.handler(({ data }) =>
		withLogging("getMember", async () => {
			await requireLookup();
			const memberNo = parseReferenceNo(data.memberNo);
			if (!memberNo) badRequest("Ogiltigt medlemsnummer.");

			const member = await prisma.member.findUnique({ where: { memberNo } });
			if (!member) throw new Response("Not Found", { status: 404 });

			const tagCount = await prisma.tag.count({ where: { memberNo } });
			return { member, tagCount };
		}),
	);

export interface MemberInput {
	memberNo: string;
	lat?: number | string | null;
	lng?: number | string | null;
}

export const createMember = createServerFn({ method: "POST" })
	.inputValidator((input: MemberInput) => input)
	.handler(({ data }) =>
		withLogging("createMember", async () => {
			const user = await requireManage();

			const memberNo = parseReferenceNo(data.memberNo);
			if (!memberNo) badRequest("Ogiltigt medlemsnummer.");

			const coords = parseCoordinates(data);
			if (!coords.ok) badRequest(coords.message);

			const existing = await prisma.member.findUnique({ where: { memberNo } });
			if (existing) {
				throw new Response(`Medlemmen ${memberNo} finns redan.`, {
					status: 409,
				});
			}

			return prisma.member.create({
				data: { memberNo, ...coords.value, ...editorStamp(user) },
			});
		}),
	);

export const updateMember = createServerFn({ method: "POST" })
	.inputValidator((input: MemberInput) => input)
	.handler(({ data }) =>
		withLogging("updateMember", async () => {
			const user = await requireManage();

			const memberNo = parseReferenceNo(data.memberNo);
			if (!memberNo) badRequest("Ogiltigt medlemsnummer.");

			const coords = parseCoordinates(data);
			if (!coords.ok) badRequest(coords.message);

			const existing = await prisma.member.findUnique({ where: { memberNo } });
			if (!existing) throw new Response("Not Found", { status: 404 });

			return prisma.member.update({
				where: { memberNo },
				data: { ...coords.value, ...editorStamp(user) },
			});
		}),
	);

export const deleteMember = createServerFn({ method: "POST" })
	.inputValidator((input: { memberNo: string }) => input)
	.handler(({ data }) =>
		withLogging("deleteMember", async () => {
			await requireManage();

			const memberNo = parseReferenceNo(data.memberNo);
			if (!memberNo) badRequest("Ogiltigt medlemsnummer.");

			const existing = await prisma.member.findUnique({ where: { memberNo } });
			if (!existing) throw new Response("Not Found", { status: 404 });

			const orphaned = await prisma.tag.count({ where: { memberNo } });
			await prisma.member.delete({ where: { memberNo } });
			return { memberNo, orphaned };
		}),
	);

// ── CSV import ───────────────────────────────────────────────────────────────

export type LookupImportMode = "create-only" | "upsert";

export interface LookupImportPreviewRow {
	rowNumber: number;
	/** groupId or memberNo, depending on the kind. */
	key: string;
	/** Group name; always null for members. */
	name: string | null;
	lat: number | null;
	lng: number | null;
	status: "new" | "update" | "skip";
}

export interface LookupImportPreview {
	rows: LookupImportPreviewRow[];
	errors: CsvRowError[];
	counts: { new: number; update: number; errors: number };
}

function summarise(
	rows: LookupImportPreviewRow[],
	errors: CsvRowError[],
): LookupImportPreview {
	return {
		rows,
		errors,
		counts: {
			new: rows.filter((r) => r.status === "new").length,
			update: rows.filter((r) => r.status === "update").length,
			errors: errors.length,
		},
	};
}

function statusFor(
	exists: boolean,
	mode: LookupImportMode,
): LookupImportPreviewRow["status"] {
	if (!exists) return "new";
	return mode === "upsert" ? "update" : "skip";
}

async function buildGroupPreview(
	csv: string,
	mode: LookupImportMode,
): Promise<LookupImportPreview> {
	let parsed: ReturnType<typeof parseGroupCsv>;
	try {
		parsed = parseGroupCsv(csv);
	} catch (err) {
		if (err instanceof CsvFormatError) badRequest(err.message);
		throw err;
	}
	if (parsed.rows.length > MAX_IMPORT_ROWS) {
		badRequest(`Max ${MAX_IMPORT_ROWS} rader per import.`);
	}

	const existing = await prisma.group.findMany({
		where: { groupId: { in: parsed.rows.map((r) => r.groupId) } },
		select: { groupId: true },
	});
	const existingNos = new Set(existing.map((g) => g.groupId));

	return summarise(
		parsed.rows.map((row) => ({
			rowNumber: row.rowNumber,
			key: row.groupId,
			name: row.name,
			lat: row.lat,
			lng: row.lng,
			status: statusFor(existingNos.has(row.groupId), mode),
		})),
		parsed.errors,
	);
}

async function buildMemberPreview(
	csv: string,
	mode: LookupImportMode,
): Promise<LookupImportPreview> {
	let parsed: ReturnType<typeof parseMemberCsv>;
	try {
		parsed = parseMemberCsv(csv);
	} catch (err) {
		if (err instanceof CsvFormatError) badRequest(err.message);
		throw err;
	}
	if (parsed.rows.length > MAX_IMPORT_ROWS) {
		badRequest(`Max ${MAX_IMPORT_ROWS} rader per import.`);
	}

	const existing = await prisma.member.findMany({
		where: { memberNo: { in: parsed.rows.map((r) => r.memberNo) } },
		select: { memberNo: true },
	});
	const existingNos = new Set(existing.map((m) => m.memberNo));

	return summarise(
		parsed.rows.map((row) => ({
			rowNumber: row.rowNumber,
			key: row.memberNo,
			name: null,
			lat: row.lat,
			lng: row.lng,
			status: statusFor(existingNos.has(row.memberNo), mode),
		})),
		parsed.errors,
	);
}

export const previewGroupImport = createServerFn({ method: "POST" })
	.inputValidator((input: { csv: string; mode: LookupImportMode }) => input)
	.handler(({ data }) =>
		withLogging("previewGroupImport", async () => {
			await requireManage();
			return buildGroupPreview(data.csv, data.mode);
		}),
	);

export const previewMemberImport = createServerFn({ method: "POST" })
	.inputValidator((input: { csv: string; mode: LookupImportMode }) => input)
	.handler(({ data }) =>
		withLogging("previewMemberImport", async () => {
			await requireManage();
			return buildMemberPreview(data.csv, data.mode);
		}),
	);

/** Shared guard: an import is all-or-nothing, so reject before writing anything. */
function assertCommittable(preview: LookupImportPreview): void {
	if (preview.errors.length > 0) {
		badRequest(
			`Importen avbröts: ${preview.errors.length} rad(er) innehåller fel. Rätta filen och försök igen.`,
		);
	}
	if (preview.rows.length === 0) {
		badRequest("Filen innehåller inga rader att importera.");
	}
}

export const commitGroupImport = createServerFn({ method: "POST" })
	.inputValidator((input: { csv: string; mode: LookupImportMode }) => input)
	.handler(({ data }) =>
		withLogging("commitGroupImport", async () => {
			const user = await requireManage();
			const preview = await buildGroupPreview(data.csv, data.mode);
			assertCommittable(preview);

			const stamp = editorStamp(user);
			const toCreate = preview.rows.filter((r) => r.status === "new");
			const toUpdate = preview.rows.filter((r) => r.status === "update");

			await prisma.$transaction([
				...toCreate.map((row) =>
					prisma.group.create({
						data: {
							groupId: row.key,
							name: row.name ?? "",
							lat: row.lat,
							lng: row.lng,
							...stamp,
						},
					}),
				),
				...toUpdate.map((row) =>
					prisma.group.update({
						where: { groupId: row.key },
						data: {
							name: row.name ?? "",
							lat: row.lat,
							lng: row.lng,
							...stamp,
						},
					}),
				),
			]);

			return {
				created: toCreate.length,
				updated: toUpdate.length,
				skipped: preview.rows.filter((r) => r.status === "skip").length,
			};
		}),
	);

export const commitMemberImport = createServerFn({ method: "POST" })
	.inputValidator((input: { csv: string; mode: LookupImportMode }) => input)
	.handler(({ data }) =>
		withLogging("commitMemberImport", async () => {
			const user = await requireManage();
			const preview = await buildMemberPreview(data.csv, data.mode);
			assertCommittable(preview);

			const stamp = editorStamp(user);
			const toCreate = preview.rows.filter((r) => r.status === "new");
			const toUpdate = preview.rows.filter((r) => r.status === "update");

			await prisma.$transaction([
				...toCreate.map((row) =>
					prisma.member.create({
						data: { memberNo: row.key, lat: row.lat, lng: row.lng, ...stamp },
					}),
				),
				...toUpdate.map((row) =>
					prisma.member.update({
						where: { memberNo: row.key },
						data: { lat: row.lat, lng: row.lng, ...stamp },
					}),
				),
			]);

			return {
				created: toCreate.length,
				updated: toUpdate.length,
				skipped: preview.rows.filter((r) => r.status === "skip").length,
			};
		}),
	);
