import { describe, expect, it } from "vitest";
import { getCapabilities, Role } from "./permissions";

describe("getCapabilities", () => {
	it("grants nothing to a user with no roles", () => {
		expect(getCapabilities([])).toEqual({
			isAdmin: false,
			canManage: false,
			canLookup: false,
		});
	});

	it("defaults to no roles when called with no argument", () => {
		expect(getCapabilities().canLookup).toBe(false);
	});

	it("grants everything to admin", () => {
		expect(getCapabilities([Role.Admin])).toEqual({
			isAdmin: true,
			canManage: true,
			canLookup: true,
		});
	});

	it("grants manage and lookup to tags:write", () => {
		expect(getCapabilities([Role.Write])).toEqual({
			isAdmin: false,
			canManage: true,
			canLookup: true,
		});
	});

	it("grants lookup only to tags:read", () => {
		expect(getCapabilities([Role.Read])).toEqual({
			isAdmin: false,
			canManage: false,
			canLookup: true,
		});
	});

	it("ignores unknown roles", () => {
		expect(getCapabilities(["something-else"]).canLookup).toBe(false);
	});

	it("combines roles additively", () => {
		expect(getCapabilities([Role.Read, Role.Write])).toEqual({
			isAdmin: false,
			canManage: true,
			canLookup: true,
		});
	});
});
