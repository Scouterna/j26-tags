import { Autocomplete, Stack, TextField } from "@mui/material";

export interface GroupOption {
	groupId: string;
	name: string;
}

export interface TagFormValues {
	groupId: string;
	memberNo: string;
}

export const emptyTagFormValues: TagFormValues = { groupId: "", memberNo: "" };

export function tagFormValuesToInput(values: TagFormValues): {
	groupId: string | null;
	memberNo: string | null;
} {
	return {
		groupId: values.groupId.trim() === "" ? null : values.groupId.trim(),
		memberNo: values.memberNo.trim() === "" ? null : values.memberNo.trim(),
	};
}

/** Returns a Swedish error message, or null when the values are acceptable. */
export function validateTagFormValues(values: TagFormValues): string | null {
	const { groupId, memberNo } = tagFormValuesToInput(values);
	if (!groupId && !memberNo) {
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
		groupOptions.find((g) => g.groupId === values.groupId) ?? null;

	return (
		<Stack spacing={3}>
			<Autocomplete
				freeSolo
				options={groupOptions}
				value={selected ?? values.groupId}
				disabled={disabled}
				getOptionLabel={(option) =>
					typeof option === "string"
						? option
						: `${option.groupId} — ${option.name}`
				}
				isOptionEqualToValue={(option, value) =>
					typeof value === "string"
						? option.groupId === value
						: option.groupId === value.groupId
				}
				onInputChange={(_, input, reason) => {
					// Selecting an option fires with the formatted label; keep just the
					// number, which is what the tag stores.
					if (reason === "reset") return;
					onChange({ ...values, groupId: input });
				}}
				onChange={(_, option) => {
					const groupId =
						typeof option === "string" ? option : (option?.groupId ?? "");
					onChange({ ...values, groupId });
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
