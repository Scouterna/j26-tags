import {
	Alert,
	Box,
	Button,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AccessDenied } from "#/components/access-denied";
import {
	TagFormFields,
	type TagFormValues,
	tagFormValuesToInput,
	validateTagFormValues,
} from "#/components/tag-form-fields";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import { deleteTag, getTag, listGroupOptions, updateTag } from "#/server/tags";

export const Route = createFileRoute("/_authenticated/admin/$tagId/edit")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	loader: async ({ context, params }) => {
		if (!context.canManage) return null;

		const [tag, groups] = await Promise.all([
			getTag({ data: { tagId: params.tagId } }),
			listGroupOptions(),
		]);
		return { tag, groups };
	},
	component: EditTagPage,
});

function EditTagPage() {
	useAppBarTitle("Redigera tagg");
	const data = Route.useLoaderData();
	const navigate = useNavigate();

	const [values, setValues] = useState<TagFormValues>({
		groupId: data?.tag.groupId ?? "",
		memberNo: data?.tag.memberNo ?? "",
	});
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!data) return <AccessDenied />;
	const { tag, groups } = data;

	const backToList = () =>
		navigate({ to: "/admin", search: { q: "", groupId: "", page: 1 } });

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();

		const validationError = validateTagFormValues(values);
		if (validationError) {
			setError(validationError);
			return;
		}

		setSubmitting(true);
		setError(null);
		try {
			await updateTag({
				data: { tagId: tag.tagId, ...tagFormValuesToInput(values) },
			});
			await backToList();
		} catch {
			setError("Kunde inte spara ändringarna. Försök igen.");
			setSubmitting(false);
		}
	}

	async function handleDelete() {
		if (!window.confirm(`Ta bort taggen ${tag.tagId}?`)) return;
		setSubmitting(true);
		try {
			await deleteTag({ data: { tagId: tag.tagId } });
			await backToList();
		} catch {
			setError("Kunde inte ta bort taggen. Försök igen.");
			setSubmitting(false);
		}
	}

	return (
		<Box maxWidth={600}>
			<Typography variant="h5" component="h1" gutterBottom>
				Redigera tagg
			</Typography>
			<form onSubmit={handleSubmit}>
				<Stack spacing={3} mt={2}>
					{/* The id is the physical chip's UID — to move references to another
					    chip, delete this tag and create a new one. */}
					<TextField
						label="Tagg-ID"
						value={tag.tagId}
						fullWidth
						disabled
						helperText="Tagg-ID kan inte ändras. Ta bort taggen och skapa en ny i stället."
					/>

					{tag.unresolved.length > 0 && (
						<Alert severity="warning">
							{tag.unresolved.includes("group") && "Kårnumret"}
							{tag.unresolved.length === 2 && " och "}
							{tag.unresolved.includes("member") && "Medlemsnumret"} finns inte
							i registret. Taggen fungerar, men namn och position visas inte
							förrän posten importerats.
						</Alert>
					)}

					<TagFormFields
						values={values}
						onChange={setValues}
						groupOptions={groups}
						disabled={submitting}
					/>

					{/* Coordinates and the group name belong to the group/member records,
					    so they are read-only here — editing one place fixes every tag. */}
					<Alert severity="info">
						Kårnamn och position redigeras på kåren respektive medlemmen, inte
						på taggen.
						{tag.group ? ` Nuvarande kår: ${tag.group}.` : ""}
						{tag.lat !== null && tag.lng !== null
							? ` Position: ${tag.lat}, ${tag.lng} (${
									tag.coordinateSource === "group" ? "kåren" : "medlemmen"
								}).`
							: " Ingen position registrerad."}
					</Alert>

					{error && <Typography color="error">{error}</Typography>}

					<Stack direction="row" spacing={2}>
						<Button type="submit" variant="contained" disabled={submitting}>
							{submitting ? "Sparar…" : "Spara"}
						</Button>
						<Button
							variant="outlined"
							disabled={submitting}
							onClick={() => void backToList()}
						>
							Avbryt
						</Button>
						<Box flexGrow={1} />
						<Button
							color="error"
							disabled={submitting}
							onClick={() => void handleDelete()}
						>
							Ta bort
						</Button>
					</Stack>
				</Stack>
			</form>
		</Box>
	);
}
