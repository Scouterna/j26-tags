import { describe, expect, it } from "vitest";
import {
	type GroupRecord,
	type MemberRecord,
	resolveTag,
	resolveTags,
	type TagRecord,
} from "./resolve-tag";

const AT = new Date("2026-07-27T09:00:00.000Z");

const tag = (over: Partial<TagRecord> = {}): TagRecord => ({
	id: "04A21B",
	groupId: null,
	memberNo: null,
	updatedAt: AT,
	...over,
});

const group = (over: Partial<GroupRecord> = {}): GroupRecord => ({
	groupId: "1234",
	name: "Bromma Scoutkår",
	lat: 57.7089,
	lng: 11.9746,
	...over,
});

const member = (over: Partial<MemberRecord> = {}): MemberRecord => ({
	memberNo: "555001",
	lat: 55.7047,
	lng: 13.191,
	...over,
});

describe("resolveTag", () => {
	it("prefers the group's camp site over the member's position", () => {
		const result = resolveTag(
			tag({ groupId: "1234", memberNo: "555001" }),
			group(),
			member(),
		);
		expect(result).toMatchObject({
			group: "Bromma Scoutkår",
			lat: 57.7089,
			lng: 11.9746,
			coordinateSource: "group",
			resolved: true,
			unresolved: [],
		});
	});

	it("falls back to the member when the group has no coordinates", () => {
		const result = resolveTag(
			tag({ groupId: "1234", memberNo: "555001" }),
			group({ lat: null, lng: null }),
			member(),
		);
		expect(result).toMatchObject({
			group: "Bromma Scoutkår",
			lat: 55.7047,
			lng: 13.191,
			coordinateSource: "member",
			resolved: true,
		});
	});

	it("resolves a member-only tag", () => {
		const result = resolveTag(tag({ memberNo: "555001" }), null, member());
		expect(result).toMatchObject({
			group: null,
			groupId: null,
			memberNo: "555001",
			coordinateSource: "member",
			resolved: true,
		});
	});

	it("resolves a group-only tag", () => {
		const result = resolveTag(tag({ groupId: "1234" }), group(), null);
		expect(result).toMatchObject({
			group: "Bromma Scoutkår",
			coordinateSource: "group",
			resolved: true,
		});
	});

	it("reports an unresolved group reference but keeps the number", () => {
		const result = resolveTag(tag({ groupId: "9999" }), null, null);
		expect(result).toMatchObject({
			groupId: "9999",
			group: null,
			lat: null,
			lng: null,
			coordinateSource: null,
			unresolved: ["group"],
			resolved: false,
		});
	});

	it("reports both references as unresolved", () => {
		const result = resolveTag(
			tag({ groupId: "9999", memberNo: "888" }),
			null,
			null,
		);
		expect(result.unresolved).toEqual(["group", "member"]);
		expect(result.resolved).toBe(false);
	});

	it("still resolves partially — a known member with an unknown group", () => {
		const result = resolveTag(
			tag({ groupId: "9999", memberNo: "555001" }),
			null,
			member(),
		);
		expect(result).toMatchObject({
			group: null,
			coordinateSource: "member",
			unresolved: ["group"],
			resolved: false,
		});
		// The coordinates are still useful even though the tag isn't fully resolved.
		expect(result.lat).toBeCloseTo(55.7047);
	});

	it("treats a tag with no references as unresolved", () => {
		const result = resolveTag(tag(), null, null);
		expect(result).toMatchObject({ resolved: false, unresolved: [] });
	});

	it("yields no coordinates when neither record has any", () => {
		const result = resolveTag(
			tag({ groupId: "1234", memberNo: "555001" }),
			group({ lat: null, lng: null }),
			member({ lat: null, lng: null }),
		);
		expect(result).toMatchObject({
			lat: null,
			lng: null,
			coordinateSource: null,
			resolved: true,
		});
	});

	it("accepts 0,0 as real coordinates", () => {
		const result = resolveTag(
			tag({ groupId: "1234" }),
			group({ lat: 0, lng: 0 }),
			null,
		);
		expect(result).toMatchObject({ lat: 0, lng: 0, coordinateSource: "group" });
	});
});

describe("resolveTags", () => {
	it("matches each tag to its own group and member", () => {
		const results = resolveTags(
			[
				tag({ id: "A1B2", groupId: "1234" }),
				tag({ id: "C3D4", memberNo: "555001" }),
				tag({ id: "E5F6", groupId: "9999" }),
			],
			[group()],
			[member()],
		);

		expect(results.map((r) => [r.tagId, r.group, r.coordinateSource])).toEqual([
			["A1B2", "Bromma Scoutkår", "group"],
			["C3D4", null, "member"],
			["E5F6", null, null],
		]);
		expect(results[2].unresolved).toEqual(["group"]);
	});
});
