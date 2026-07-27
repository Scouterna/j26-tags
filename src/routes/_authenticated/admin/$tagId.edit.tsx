import { Box, Button, Stack, TextField, Typography } from "@mui/material";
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
import { deleteTag, getTag, listGroups, updateTag } from "#/server/tags";

export const Route = createFileRoute("/_authenticated/admin/$tagId/edit")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	loader: async ({ context, params }) => {
		if (!context.canManage) return null;

		const [tag, groups] = await Promise.all([
			getTag({ data: { tagId: params.tagId } }),
			listGroups(),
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
		group: data?.tag.group ?? "",
		groupId: data?.tag.groupId ?? "",
		lat: data?.tag.lat == null ? "" : String(data.tag.lat),
		lng: data?.tag.lng == null ? "" : String(data.tag.lng),
	});
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!data) return <AccessDenied />;
	const { tag, groups } = data;

	const backToList = () =>
		navigate({ to: "/admin", search: { q: "", group: "", page: 1 } });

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
				data: { tagId: tag.id, ...tagFormValuesToInput(values) },
			});
			await backToList();
		} catch {
			setError("Kunde inte spara ändringarna. Försök igen.");
			setSubmitting(false);
		}
	}

	async function handleDelete() {
		if (!window.confirm(`Ta bort taggen ${tag.id}?`)) return;
		setSubmitting(true);
		try {
			await deleteTag({ data: { tagId: tag.id } });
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
					{/* The id is the physical chip's UID — to move metadata to another
					    chip, delete this tag and create a new one. */}
					<TextField
						label="Tagg-ID"
						value={tag.id}
						fullWidth
						disabled
						helperText="Tagg-ID kan inte ändras. Ta bort taggen och skapa en ny i stället."
					/>

					<TagFormFields
						values={values}
						onChange={setValues}
						groupOptions={groups}
						disabled={submitting}
					/>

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
