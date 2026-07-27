import { Autocomplete, Stack, TextField } from "@mui/material";

export interface GroupOption {
	groupNo: string;
	name: string;
}

export interface TagFormValues {
	groupNo: string;
	memberNo: string;
}

export const emptyTagFormValues: TagFormValues = { groupNo: "", memberNo: "" };

export function tagFormValuesToInput(values: TagFormValues): {
	groupNo: string | null;
	memberNo: string | null;
} {
	return {
		groupNo: values.groupNo.trim() === "" ? null : values.groupNo.trim(),
		memberNo: values.memberNo.trim() === "" ? null : values.memberNo.trim(),
	};
}

/** Returns a Swedish error message, or null when the values are acceptable. */
export function validateTagFormValues(values: TagFormValues): string | null {
	const { groupNo, memberNo } = tagFormValuesToInput(values);
	if (!groupNo && !memberNo) {
		return "Ange kårnummer eller medlemsnummer.";
	}
	return null;
}

/**
 * A tag carries only references. The group name and the coordinates belong to the
 * group and member records, so they are edited there — not here.
 */
export function TagFormFields({
	values,
	onChange,
	groupOptions,
	disabled,
}: {
	values: TagFormValues;
	onChange: (values: TagFormValues) => void;
	groupOptions: GroupOption[];
	disabled?: boolean;
}) {
	const selected =
		groupOptions.find((g) => g.groupNo === values.groupNo) ?? null;

	return (
		<Stack spacing={3}>
			<Autocomplete
				freeSolo
				options={groupOptions}
				value={selected ?? values.groupNo}
				disabled={disabled}
				getOptionLabel={(option) =>
					typeof option === "string"
						? option
						: `${option.groupNo} — ${option.name}`
				}
				isOptionEqualToValue={(option, value) =>
					typeof value === "string"
						? option.groupNo === value
						: option.groupNo === value.groupNo
				}
				onInputChange={(_, input, reason) => {
					// Selecting an option fires with the formatted label; keep just the
					// number, which is what the tag stores.
					if (reason === "reset") return;
					onChange({ ...values, groupNo: input });
				}}
				onChange={(_, option) => {
					const groupNo =
						typeof option === "string" ? option : (option?.groupNo ?? "");
					onChange({ ...values, groupNo });
				}}
				renderInput={(params) => (
					<TextField
						{...params}
						label="Kårnummer"
						fullWidth
						helperText="Numret behöver inte finnas i kårregistret ännu."
					/>
				)}
			/>
			<TextField
				label="Medlemsnummer"
				value={values.memberNo}
				onChange={(e) => onChange({ ...values, memberNo: e.target.value })}
				disabled={disabled}
				fullWidth
				helperText="Ange kårnummer, medlemsnummer eller båda."
			/>
		</Stack>
	);
}
