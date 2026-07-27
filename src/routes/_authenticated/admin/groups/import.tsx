import { Box, Stack, Typography } from "@mui/material";
import { createFileRoute } from "@tanstack/react-router";
import { AccessDenied } from "#/components/access-denied";
import { CsvImportForm } from "#/components/csv-import-form";
import { ButtonLink } from "#/components/router-link";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import {
	commitGroupImport,
	type LookupImportPreview,
	previewGroupImport,
} from "#/server/lookups";
import { LookupPreviewTable } from "./-preview-table";

export const Route = createFileRoute("/_authenticated/admin/groups/import")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	component: ImportGroupsPage,
});

const EXAMPLE = `groupId;name;lat;lng
1234;Bromma Scoutkår;57,7089;11,9746
5678;Lund Scoutkår;;`;

const EXAMPLE_FILE = "/_services/tags/exempel-karer.csv";

function ImportGroupsPage() {
	useAppBarTitle("Importera kårer");
	const { canManage } = Route.useRouteContext();

	if (!canManage) return <AccessDenied />;

	return (
		<Stack spacing={3}>
			<Box>
				<Typography variant="h5" component="h1" gutterBottom>
					Importera kårer
				</Typography>
				<Stack direction="row" spacing={1}>
					<ButtonLink
						to="/admin/groups"
						search={{ q: "", page: 1 }}
						variant="text"
					>
						Tillbaka
					</ButtonLink>
				</Stack>
			</Box>

			<CsvImportForm<LookupImportPreview>
				help={
					<>
						Kolumnerna <code>groupId</code> och <code>name</code> krävs;{" "}
						<code>lat</code> och <code>lng</code> är valfria. Positionen är
						kårens lägerplats och används för alla taggar i kåren.
					</>
				}
				example={EXAMPLE}
				exampleFileUrl={EXAMPLE_FILE}
				onPreview={(csv, mode) => previewGroupImport({ data: { csv, mode } })}
				onCommit={(csv, mode) => commitGroupImport({ data: { csv, mode } })}
				renderPreview={(preview) => (
					<LookupPreviewTable preview={preview} keyLabel="Kårnummer" showName />
				)}
			/>
		</Stack>
	);
}
