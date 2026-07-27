import { describe, expect, it } from "vitest";
import { isValidTagId, normalizeTagId } from "./tag-id";

describe("normalizeTagId", () => {
	it("collapses every common separator style to one canonical id", () => {
		for (const raw of [
			"04:a2:1b",
			"04-A2-1B",
			" 04 a2 1b ",
			"04a21b",
			"04.A2.1B",
			"04_a2_1b",
		]) {
			expect(normalizeTagId(raw)).toBe("04A21B");
		}
	});

	it("leaves an already-canonical id untouched", () => {
		expect(normalizeTagId("DEADBEEF")).toBe("DEADBEEF");
	});

	it("returns an empty string for whitespace-only input", () => {
		expect(normalizeTagId("   ")).toBe("");
	});
});

describe("isValidTagId", () => {
	it("accepts plausible uids of varying length", () => {
		expect(isValidTagId("04A21B")).toBe(true);
		expect(isValidTagId("DEADBEEF")).toBe(true);
		expect(isValidTagId("1234")).toBe(true);
	});

	it("rejects empty, too-short and over-long ids", () => {
		expect(isValidTagId("")).toBe(false);
		expect(isValidTagId("A1")).toBe(false);
		expect(isValidTagId("A".repeat(65))).toBe(false);
	});

	it("rejects lowercase and leftover punctuation", () => {
		expect(isValidTagId("04a21b")).toBe(false);
		expect(isValidTagId("04:A2")).toBe(false);
	});
});
