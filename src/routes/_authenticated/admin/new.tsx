import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AccessDenied } from "#/components/access-denied";
import { NfcScanButton } from "#/components/nfc-scan-button";
import {
	emptyTagFormValues,
	TagFormFields,
	type TagFormValues,
	tagFormValuesToInput,
	validateTagFormValues,
} from "#/components/tag-form-fields";
import { manageGuard } from "#/lib/route-guards";
import { isValidTagId, normalizeTagId } from "#/lib/tag-id";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import { createTag, listGroupOptions } from "#/server/tags";

export const Route = createFileRoute("/_authenticated/admin/new")({
	// The lookup page links here with a prefilled id after a failed lookup.
	validateSearch: (search: Record<string, unknown>): { tagId: string } => ({
		tagId: typeof search.tagId === "string" ? search.tagId : "",
	}),
	beforeLoad: ({ context }) => manageGuard(context.user),
	loader: ({ context }) => (context.canManage ? listGroupOptions() : null),
	component: NewTagPage,
});

function NewTagPage() {
	useAppBarTitle("Ny tagg");
	const groups = Route.useLoaderData();
	const { tagId: initialTagId } = Route.useSearch();
	const navigate = useNavigate();

	const [tagId, setTagId] = useState(normalizeTagId(initialTagId));
	const [values, setValues] = useState<TagFormValues>(emptyTagFormValues);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!groups) return <AccessDenied />;

	const normalizedTagId = normalizeTagId(tagId);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();

		if (!isValidTagId(normalizedTagId)) {
			setError("Ogiltigt tagg-ID.");
			return;
		}
		const validationError = validateTagFormValues(values);
		if (validationError) {
			setError(validationError);
			return;
		}

		setSubmitting(true);
		setError(null);
		try {
			await createTag({
				data: { tagId: normalizedTagId, ...tagFormValuesToInput(values) },
			});
			await navigate({
				to: "/admin",
				search: { q: "", groupNo: "", page: 1 },
			});
		} catch (err) {
			setError(
				err instanceof Response && err.status === 409
					? `Taggen ${normalizedTagId} finns redan.`
					: "Kunde inte spara taggen. Försök igen.",
			);
			setSubmitting(false);
		}
	}

	return (
		<Box maxWidth={600}>
			<Typography variant="h5" component="h1" gutterBottom>
				Ny tagg
			</Typography>
			<form onSubmit={handleSubmit}>
				<Stack spacing={3} mt={2}>
					<Stack direction="row" spacing={2} alignItems="flex-start">
						<TextField
							label="Tagg-ID"
							value={tagId}
							onChange={(e) => setTagId(e.target.value)}
							required
							fullWidth
							autoComplete="off"
							disabled={submitting}
							helperText={
								normalizedTagId && normalizedTagId !== tagId
									? `Sparas som ${normalizedTagId}`
									: "Skiljetecken och versaler normaliseras automatiskt."
							}
						/>
						<Box pt={1}>
							<NfcScanButton onScan={setTagId} />
						</Box>
					</Stack>

					<TagFormFields
						values={values}
						onChange={setValues}
						groupOptions={groups}
						disabled={submitting}
					/>

					{error && <Typography color="error">{error}</Typography>}

					<Stack direction="row" spacing={2}>
						<Button type="submit" variant="contained" disabled={submitting}>
							{submitting ? "Sparar…" : "Skapa tagg"}
						</Button>
						<Button
							variant="outlined"
							disabled={submitting}
							onClick={() =>
								void navigate({
									to: "/admin",
									search: { q: "", groupNo: "", page: 1 },
								})
							}
						>
							Avbryt
						</Button>
					</Stack>
				</Stack>
			</form>
		</Box>
	);
}
