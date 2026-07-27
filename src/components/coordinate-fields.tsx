import { Stack, TextField } from "@mui/material";

export interface CoordinateValues {
	lat: string;
	lng: string;
}

export const emptyCoordinates: CoordinateValues = { lat: "", lng: "" };

/**
 * Coordinates stay strings in form state so a half-typed "57." or "-" isn't
 * coerced to NaN mid-keystroke. Converted on submit.
 */
export function coordinatesToInput(values: CoordinateValues): {
	lat: number | null;
	lng: number | null;
} {
	const parse = (raw: string): number | null => {
		const trimmed = raw.trim().replace(",", ".");
		return trimmed === "" ? null : Number(trimmed);
	};
	return { lat: parse(values.lat), lng: parse(values.lng) };
}

/** Returns a Swedish error message, or null when the values are acceptable. */
export function validateCoordinates(values: CoordinateValues): string | null {
	const { lat, lng } = coordinatesToInput(values);
	if ((lat === null) !== (lng === null)) {
		return "Ange både latitud och longitud, eller ingen av dem.";
	}
	if (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) {
		return "Latitud måste vara ett tal mellan -90 och 90.";
	}
	if (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180)) {
		return "Longitud måste vara ett tal mellan -180 och 180.";
	}
	return null;
}

export function coordinatesFrom(record: {
	lat: number | null;
	lng: number | null;
}): CoordinateValues {
	return {
		lat: record.lat === null ? "" : String(record.lat),
		lng: record.lng === null ? "" : String(record.lng),
	};
}

export function CoordinateFields({
	values,
	onChange,
	disabled,
	helperText,
}: {
	values: CoordinateValues;
	onChange: (values: CoordinateValues) => void;
	disabled?: boolean;
	helperText?: string;
}) {
	return (
		<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
			<TextField
				label="Latitud (valfritt)"
				value={values.lat}
				onChange={(e) => onChange({ ...values, lat: e.target.value })}
				disabled={disabled}
				fullWidth
				placeholder="57.7089"
				helperText={helperText}
				slotProps={{ inputLabel: { shrink: true } }}
			/>
			<TextField
				label="Longitud (valfritt)"
				value={values.lng}
				onChange={(e) => onChange({ ...values, lng: e.target.value })}
				disabled={disabled}
				fullWidth
				placeholder="11.9746"
				slotProps={{ inputLabel: { shrink: true } }}
			/>
		</Stack>
	);
}
