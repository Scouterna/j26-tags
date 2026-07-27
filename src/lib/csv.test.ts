import { describe, expect, it } from "vitest";
import { CsvFormatError, parseTagCsv } from "./csv";

describe("parseTagCsv", () => {
	it("parses a plain comma-separated file", () => {
		const { rows, errors } = parseTagCsv(
			[
				"tagId,group,groupId,lat,lng",
				"04:a2:1b,Bromma Scoutkår,1234,57.7089,11.9746",
				"DEADBEEF,Funktionär,,,",
			].join("\n"),
		);

		expect(errors).toEqual([]);
		expect(rows).toEqual([
			{
				rowNumber: 2,
				tagId: "04A21B",
				group: "Bromma Scoutkår",
				groupId: "1234",
				lat: 57.7089,
				lng: 11.9746,
			},
			{
				rowNumber: 3,
				tagId: "DEADBEEF",
				group: "Funktionär",
				groupId: null,
				lat: null,
				lng: null,
			},
		]);
	});

	it("handles semicolon delimiters and comma decimals from Swedish Excel", () => {
		const { rows, errors } = parseTagCsv(
			["tagId;group;lat;lng", "04A21B;Bromma;57,7089;11,9746"].join("\n"),
		);

		expect(errors).toEqual([]);
		expect(rows[0].lat).toBeCloseTo(57.7089);
		expect(rows[0].lng).toBeCloseTo(11.9746);
	});

	it("strips a UTF-8 BOM before reading the header", () => {
		const { rows, errors } = parseTagCsv("﻿tagId,group\n04A21B,Bromma");
		expect(errors).toEqual([]);
		expect(rows).toHaveLength(1);
	});

	it("accepts columns in any order and tolerates missing optional columns", () => {
		const { rows, errors } = parseTagCsv("group,tagId\nFunktionär,04A21B");
		expect(errors).toEqual([]);
		expect(rows[0]).toMatchObject({
			tagId: "04A21B",
			group: "Funktionär",
			groupId: null,
			lat: null,
			lng: null,
		});
	});

	it("honours quoted fields containing the delimiter", () => {
		const { rows, errors } = parseTagCsv(
			'tagId,group\n04A21B,"Bromma, Stockholm"',
		);
		expect(errors).toEqual([]);
		expect(rows[0].group).toBe("Bromma, Stockholm");
	});

	it("skips blank lines without counting them as rows", () => {
		const { rows, errors } = parseTagCsv(
			"tagId,group\n\n04A21B,Bromma\n\n1234,Funktionär\n",
		);
		expect(errors).toEqual([]);
		expect(rows.map((r) => r.rowNumber)).toEqual([3, 5]);
	});

	it("reports an invalid tag id with its line number", () => {
		const { rows, errors } = parseTagCsv("tagId,group\n!!,Bromma");
		expect(rows).toEqual([]);
		expect(errors).toEqual([
			{ rowNumber: 2, message: 'Ogiltigt tagg-ID: "!!"' },
		]);
	});

	it("reports a duplicate tag id within the batch", () => {
		const { rows, errors } = parseTagCsv(
			"tagId,group\n04A21B,Bromma\n04:a2:1b,Funktionär",
		);
		expect(rows).toHaveLength(1);
		expect(errors[0].rowNumber).toBe(3);
		expect(errors[0].message).toContain("flera gånger");
	});

	it("reports an empty group", () => {
		const { errors } = parseTagCsv("tagId,group\n04A21B,");
		expect(errors).toEqual([
			{ rowNumber: 2, message: "Grupp får inte vara tom" },
		]);
	});

	it("rejects non-numeric and out-of-range coordinates", () => {
		expect(
			parseTagCsv("tagId,group,lat,lng\n04A21B,B,abc,11").errors[0].message,
		).toContain("Ogiltig latitud");
		expect(
			parseTagCsv("tagId,group,lat,lng\n04A21B,B,91,11").errors[0].message,
		).toContain("Ogiltig latitud");
		expect(
			parseTagCsv("tagId,group,lat,lng\n04A21B,B,57,181").errors[0].message,
		).toContain("Ogiltig longitud");
	});

	it("rejects a half-specified coordinate pair", () => {
		const { errors } = parseTagCsv("tagId,group,lat,lng\n04A21B,Bromma,57.7,");
		expect(errors[0].message).toContain("både latitud och longitud");
	});

	it("treats placeholder values as blank", () => {
		const { rows } = parseTagCsv(
			"tagId,group,groupId,lat,lng\n04A21B,Funktionär,-,null,-",
		);
		expect(rows[0]).toMatchObject({ groupId: null, lat: null, lng: null });
	});

	it("throws on an empty file", () => {
		expect(() => parseTagCsv("   \n\n")).toThrow(CsvFormatError);
	});

	it("throws when a required column is missing", () => {
		expect(() => parseTagCsv("tagId,lat\n04A21B,57")).toThrow(/saknar kolumn/);
	});

	it("throws on an unknown column so typos are not silently dropped", () => {
		expect(() => parseTagCsv("tagId,group,grupp\n04A21B,B,x")).toThrow(/Okänd/);
	});
});
