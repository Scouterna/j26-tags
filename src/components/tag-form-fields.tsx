import { Autocomplete, Stack, TextField } from "@mui/material";

export interface TagFormValues {
	group: string;
	groupId: string;
	lat: string;
	lng: string;
}

export const emptyTagFormValues: TagFormValues = {
	group: "",
	groupId: "",
	lat: "",
	lng: "",
};

/**
 * Coordinates and group id stay strings in form state so a half-typed "57." or
 * "-" doesn't get coerced to NaN mid-keystroke. Converted on submit.
 */
export function tagFormValuesToInput(values: TagFormValues): {
	group: string;
	groupId: string | null;
	lat: number | null;
	lng: number | null;
} {
	const parse = (raw: string): number | null => {
		const trimmed = raw.trim().replace(",", ".");
		return trimmed === "" ? null : Number(trimmed);
	};

	return {
		group: values.group.trim(),
		groupId: values.groupId.trim() === "" ? null : values.groupId.trim(),
		lat: parse(values.lat),
		lng: parse(values.lng),
	};
}

/** Returns a Swedish error message, or null when the values are acceptable. */
export function validateTagFormValues(values: TagFormValues): string | null {
	if (values.group.trim() === "") return "Grupp måste anges.";

	const { lat, lng } = tagFormValuesToInput(values);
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

export function TagFormFields({
	values,
	onChange,
	groupOptions,
	disabled,
}: {
	values: TagFormValues;
	onChange: (values: TagFormValues) => void;
	groupOptions: string[];
	disabled?: boolean;
}) {
	const set = <K extends keyof TagFormValues>(
		key: K,
		value: TagFormValues[K],
	) => onChange({ ...values, [key]: value });

	return (
		<Stack spacing={3}>
			<Autocomplete
				freeSolo
				options={groupOptions}
				value={values.group}
				disabled={disabled}
				onInputChange={(_, value) => set("group", value)}
				renderInput={(params) => (
					<TextField
						{...params}
						label="Grupp"
						required
						fullWidth
						helperText='Kårens namn, eller "Funktionär" för funktionärer.'
					/>
				)}
			/>
			<TextField
				label="Grupp-ID (valfritt)"
				value={values.groupId}
				onChange={(e) => set("groupId", e.target.value)}
				disabled={disabled}
				fullWidth
				helperText="Lämna tomt för funktionärer och grupper utan ID."
			/>
			<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
				<TextField
					label="Latitud (valfritt)"
					value={values.lat}
					onChange={(e) => set("lat", e.target.value)}
					disabled={disabled}
					fullWidth
					placeholder="57.7089"
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					label="Longitud (valfritt)"
					value={values.lng}
					onChange={(e) => set("lng", e.target.value)}
					disabled={disabled}
					fullWidth
					placeholder="11.9746"
					slotProps={{ inputLabel: { shrink: true } }}
				/>
			</Stack>
		</Stack>
	);
}
