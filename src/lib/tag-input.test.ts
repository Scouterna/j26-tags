import { describe, expect, it } from "vitest";
import {
	parseCoordinates,
	parseGroupFields,
	parseReferenceNo,
	parseTagId,
	parseTagRefs,
} from "./tag-input";

describe("parseTagId", () => {
	it("normalises a valid id", () => {
		expect(parseTagId("04:a2:1b")).toBe("04A21B");
	});

	it("returns null for unusable input", () => {
		for (const raw of ["", "A1", "!!", null, undefined, 42, {}]) {
			expect(parseTagId(raw)).toBeNull();
		}
	});
});

describe("parseReferenceNo", () => {
	it("accepts numeric strings and integers", () => {
		expect(parseReferenceNo("1234")).toBe("1234");
		expect(parseReferenceNo(1234)).toBe("1234");
		expect(parseReferenceNo(" 1234 ")).toBe("1234");
	});

	it("accepts alphanumeric and dashed numbers", () => {
		expect(parseReferenceNo("FUNK-01")).toBe("FUNK-01");
	});

	it("rejects empty, over-long and punctuated values", () => {
		for (const raw of [
			"",
			"   ",
			"12 34",
			"12/34",
			"a".repeat(33),
			null,
			1.5,
			{},
		]) {
			expect(parseReferenceNo(raw)).toBeNull();
		}
	});
});

describe("parseTagRefs", () => {
	it("accepts a group and a member together", () => {
		expect(parseTagRefs({ groupId: "1234", memberNo: "555001" })).toEqual({
			ok: true,
			value: { groupId: "1234", memberNo: "555001" },
		});
	});

	it("accepts a group alone", () => {
		expect(parseTagRefs({ groupId: "1234" })).toEqual({
			ok: true,
			value: { groupId: "1234", memberNo: null },
		});
	});

	it("accepts a member alone", () => {
		expect(parseTagRefs({ memberNo: "555001" })).toEqual({
			ok: true,
			value: { groupId: null, memberNo: "555001" },
		});
	});

	it("requires at least one reference", () => {
		for (const raw of [{}, { groupId: "" }, { groupId: null, memberNo: "" }]) {
			const result = parseTagRefs(raw);
			expect(result.ok).toBe(false);
			if (!result.ok) expect(result.code).toBe("missing_reference");
		}
	});

	it("rejects a malformed group or member number", () => {
		const g = parseTagRefs({ groupId: "12/34" });
		expect(g.ok).toBe(false);
		if (!g.ok) expect(g.code).toBe("invalid_group_id");

		const m = parseTagRefs({ memberNo: "55 5001" });
		expect(m.ok).toBe(false);
		if (!m.ok) expect(m.code).toBe("invalid_member_no");
	});
});

describe("parseCoordinates", () => {
	it("accepts numbers, numeric strings and comma decimals", () => {
		const a = parseCoordinates({ lat: 57.7089, lng: 11.9746 });
		expect(a.ok && a.value).toMatchObject({ lat: 57.7089, lng: 11.9746 });

		const b = parseCoordinates({ lat: "57,7089", lng: "11.9746" });
		expect(b.ok).toBe(true);
		if (b.ok) expect(b.value.lat).toBeCloseTo(57.7089);
	});

	it("treats absent values as null", () => {
		expect(parseCoordinates({})).toEqual({
			ok: true,
			value: { lat: null, lng: null },
		});
	});

	it("accepts 0,0", () => {
		const result = parseCoordinates({ lat: 0, lng: 0 });
		expect(result.ok && result.value).toMatchObject({ lat: 0, lng: 0 });
	});

	it("rejects out-of-range and non-numeric values", () => {
		const cases: Array<[Record<string, unknown>, string]> = [
			[{ lat: 91, lng: 0 }, "invalid_latitude"],
			[{ lat: "abc", lng: 0 }, "invalid_latitude"],
			[{ lat: 0, lng: 181 }, "invalid_longitude"],
			[{ lat: 0, lng: {} }, "invalid_longitude"],
		];
		for (const [raw, code] of cases) {
			const result = parseCoordinates(raw);
			expect(result.ok).toBe(false);
			if (!result.ok) expect(result.code).toBe(code);
		}
	});

	it("rejects a half-specified pair", () => {
		const result = parseCoordinates({ lat: 57.7 });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.code).toBe("incomplete_coordinates");
	});
});

describe("parseGroupFields", () => {
	it("trims the name and carries coordinates through", () => {
		expect(
			parseGroupFields({ name: " Bromma Scoutkår ", lat: 57.7, lng: 11.9 }),
		).toEqual({
			ok: true,
			value: { name: "Bromma Scoutkår", lat: 57.7, lng: 11.9 },
		});
	});

	it("requires a name", () => {
		for (const name of ["", "   ", undefined, 42]) {
			const result = parseGroupFields({ name });
			expect(result.ok).toBe(false);
			if (!result.ok) expect(result.code).toBe("name_required");
		}
	});

	it("propagates coordinate errors", () => {
		const result = parseGroupFields({ name: "B", lat: 91, lng: 0 });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.code).toBe("invalid_latitude");
	});
});
