import { describe, expect, it } from "vitest";
import {
	CsvFormatError,
	parseGroupCsv,
	parseMemberCsv,
	parseTagCsv,
} from "./csv";

describe("parseTagCsv", () => {
	it("parses a plain comma-separated file", () => {
		const { rows, errors } = parseTagCsv(
			[
				"tagId,groupId,memberNo",
				"04:a2:1b,1234,555001",
				"DEADBEEF,,901234",
				"CAFE0001,5678,",
			].join("\n"),
		);

		expect(errors).toEqual([]);
		expect(rows).toEqual([
			{ rowNumber: 2, tagId: "04A21B", groupId: "1234", memberNo: "555001" },
			{ rowNumber: 3, tagId: "DEADBEEF", groupId: null, memberNo: "901234" },
			{ rowNumber: 4, tagId: "CAFE0001", groupId: "5678", memberNo: null },
		]);
	});

	it("handles semicolon delimiters from Swedish Excel", () => {
		const { rows, errors } = parseTagCsv("tagId;groupId\n04A21B;1234");
		expect(errors).toEqual([]);
		expect(rows[0]).toMatchObject({ tagId: "04A21B", groupId: "1234" });
	});

	it("strips a UTF-8 BOM before reading the header", () => {
		const { rows, errors } = parseTagCsv("﻿tagId,groupId\n04A21B,1234");
		expect(errors).toEqual([]);
		expect(rows).toHaveLength(1);
	});

	it("accepts columns in any order and omits optional ones", () => {
		const { rows, errors } = parseTagCsv("memberNo,tagId\n555001,04A21B");
		expect(errors).toEqual([]);
		expect(rows[0]).toMatchObject({
			tagId: "04A21B",
			groupId: null,
			memberNo: "555001",
		});
	});

	it("skips blank lines without counting them as rows", () => {
		const { rows, errors } = parseTagCsv(
			"tagId,groupId\n\n04A21B,1234\n\nCAFE0001,5678\n",
		);
		expect(errors).toEqual([]);
		expect(rows.map((r) => r.rowNumber)).toEqual([3, 5]);
	});

	it("requires a group or member reference on every row", () => {
		const { rows, errors } = parseTagCsv("tagId,groupId,memberNo\n04A21B,,");
		expect(rows).toEqual([]);
		expect(errors).toEqual([
			{ rowNumber: 2, message: "Ange kårnummer eller medlemsnummer." },
		]);
	});

	it("reports an invalid tag id with its line number", () => {
		const { errors } = parseTagCsv("tagId,groupId\n!!,1234");
		expect(errors).toEqual([
			{ rowNumber: 2, message: 'Ogiltigt tagg-ID: "!!"' },
		]);
	});

	it("reports a malformed group number", () => {
		const { errors } = parseTagCsv("tagId,groupId\n04A21B,12/34");
		expect(errors[0].message).toBe("Ogiltigt kårnummer.");
	});

	it("reports a duplicate tag id within the batch", () => {
		const { rows, errors } = parseTagCsv(
			"tagId,groupId\n04A21B,1234\n04:a2:1b,5678",
		);
		expect(rows).toHaveLength(1);
		expect(errors[0].rowNumber).toBe(3);
		expect(errors[0].message).toContain("flera gånger");
	});

	it("treats placeholder values as blank", () => {
		const { rows } = parseTagCsv("tagId,groupId,memberNo\n04A21B,-,555001");
		expect(rows[0]).toMatchObject({ groupId: null, memberNo: "555001" });
	});

	it("throws on an empty file", () => {
		expect(() => parseTagCsv("   \n\n")).toThrow(CsvFormatError);
	});

	it("throws when the tagId column is missing", () => {
		expect(() => parseTagCsv("groupId\n1234")).toThrow(/saknar kolumn/);
	});

	it("throws on a column that no longer exists, so stale files are caught", () => {
		// lat/lng/group moved to the Group and Member tables.
		expect(() =>
			parseTagCsv("tagId,group,lat,lng\n04A21B,Bromma,57,11"),
		).toThrow(/Okänd/);
	});
});

describe("parseGroupCsv", () => {
	it("parses groups with and without coordinates", () => {
		const { rows, errors } = parseGroupCsv(
			[
				"groupId;name;lat;lng",
				"1234;Bromma Scoutkår;57,7089;11,9746",
				"5678;Lund Scoutkår;;",
			].join("\n"),
		);

		expect(errors).toEqual([]);
		expect(rows[0]).toMatchObject({
			rowNumber: 2,
			groupId: "1234",
			name: "Bromma Scoutkår",
		});
		expect(rows[0].lat).toBeCloseTo(57.7089);
		expect(rows[1]).toMatchObject({
			groupId: "5678",
			name: "Lund Scoutkår",
			lat: null,
			lng: null,
		});
	});

	it("honours quoted names containing the delimiter", () => {
		const { rows, errors } = parseGroupCsv(
			'groupId,name\n1234,"Bromma, Stockholm"',
		);
		expect(errors).toEqual([]);
		expect(rows[0].name).toBe("Bromma, Stockholm");
	});

	it("requires a name", () => {
		const { errors } = parseGroupCsv("groupId,name\n1234,");
		expect(errors[0].message).toBe("Kårnamn måste anges.");
	});

	it("rejects a half-specified coordinate pair", () => {
		const { errors } = parseGroupCsv("groupId,name,lat,lng\n1234,B,57.7,");
		expect(errors[0].message).toContain("både latitud och longitud");
	});

	it("rejects out-of-range coordinates", () => {
		const { errors } = parseGroupCsv("groupId,name,lat,lng\n1234,B,91,11");
		expect(errors[0].message).toContain("Latitud");
	});

	it("reports duplicate group numbers", () => {
		const { rows, errors } = parseGroupCsv(
			"groupId,name\n1234,Bromma\n1234,Annan",
		);
		expect(rows).toHaveLength(1);
		expect(errors[0].message).toContain("flera gånger");
	});

	it("throws when name is missing from the header", () => {
		expect(() => parseGroupCsv("groupId\n1234")).toThrow(/saknar kolumn/);
	});
});

describe("parseMemberCsv", () => {
	it("parses members with and without coordinates", () => {
		const { rows, errors } = parseMemberCsv(
			["memberNo;lat;lng", "555001;55,7047;13,1910", "901234;;"].join("\n"),
		);

		expect(errors).toEqual([]);
		expect(rows[0]).toMatchObject({ rowNumber: 2, memberNo: "555001" });
		expect(rows[0].lat).toBeCloseTo(55.7047);
		expect(rows[1]).toMatchObject({ memberNo: "901234", lat: null, lng: null });
	});

	it("accepts a file with only member numbers", () => {
		const { rows, errors } = parseMemberCsv("memberNo\n555001\n901234");
		expect(errors).toEqual([]);
		expect(rows).toHaveLength(2);
	});

	it("reports an invalid member number", () => {
		const { errors } = parseMemberCsv("memberNo\n55 5001");
		expect(errors[0].message).toContain("Ogiltigt medlemsnummer");
	});

	it("reports duplicate member numbers", () => {
		const { rows, errors } = parseMemberCsv("memberNo\n555001\n555001");
		expect(rows).toHaveLength(1);
		expect(errors[0].message).toContain("flera gånger");
	});
});
