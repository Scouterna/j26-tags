import { Box, Stack, Typography } from "@mui/material";
import { createFileRoute } from "@tanstack/react-router";
import { AccessDenied } from "#/components/access-denied";
import { CsvImportForm } from "#/components/csv-import-form";
import { ButtonLink } from "#/components/router-link";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import {
	commitMemberImport,
	type LookupImportPreview,
	previewMemberImport,
} from "#/server/lookups";
import { LookupPreviewTable } from "../groups/-preview-table";

export const Route = createFileRoute("/_authenticated/admin/members/import")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	component: ImportMembersPage,
});

const EXAMPLE = `memberNo;lat;lng
555001;55,7047;13,1910
901234;;`;

const EXAMPLE_FILE = "/_services/tags/exempel-medlemmar.csv";

function ImportMembersPage() {
	useAppBarTitle("Importera medlemmar");
	const { canManage } = Route.useRouteContext();

	if (!canManage) return <AccessDenied />;

	return (
		<Stack spacing={3}>
			<Box>
				<Typography variant="h5" component="h1" gutterBottom>
					Importera medlemmar
				</Typography>
				<Stack direction="row" spacing={1}>
					<ButtonLink
						to="/admin/members"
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
						Kolumnen <code>memberNo</code> krävs; <code>lat</code> och{" "}
						<code>lng</code> är valfria. Medlemmens position används bara när
						kåren saknar position.
					</>
				}
				example={EXAMPLE}
				exampleFileUrl={EXAMPLE_FILE}
				onPreview={(csv, mode) => previewMemberImport({ data: { csv, mode } })}
				onCommit={(csv, mode) => commitMemberImport({ data: { csv, mode } })}
				renderPreview={(preview) => (
					<LookupPreviewTable preview={preview} keyLabel="Medlemsnummer" />
				)}
			/>
		</Stack>
	);
}
