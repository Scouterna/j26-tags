import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
	Box,
	Chip,
	Paper,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Tooltip,
	Typography,
} from "@mui/material";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AccessDenied } from "#/components/access-denied";
import { CsvErrorList, CsvImportForm } from "#/components/csv-import-form";
import { ButtonLink } from "#/components/router-link";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import { commitImport, type ImportPreview, previewImport } from "#/server/tags";

export const Route = createFileRoute("/_authenticated/admin/import")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	component: ImportPage,
});

const EXAMPLE = `tagId;groupNo;memberNo
04:A2:1B;1234;555001
CAFE0001;1234;
DEADBEEF;;901234`;

const EXAMPLE_FILE = "/_services/tags/exempel-taggar.csv";

function ImportPage() {
	useAppBarTitle("Importera taggar");
	const { canManage } = Route.useRouteContext();
	const navigate = useNavigate();

	if (!canManage) return <AccessDenied />;

	return (
		<Stack spacing={3}>
			<Box>
				<Typography variant="h5" component="h1" gutterBottom>
					Importera taggar
				</Typography>
				<Stack direction="row" spacing={1}>
					<ButtonLink
						to="/admin"
						search={{ q: "", groupNo: "", page: 1 }}
						variant="text"
					>
						Tillbaka
					</ButtonLink>
					<ButtonLink to="/admin/groups/import" variant="text">
						Importera kårer
					</ButtonLink>
					<ButtonLink to="/admin/members/import" variant="text">
						Importera medlemmar
					</ButtonLink>
				</Stack>
			</Box>

			<CsvImportForm<ImportPreview>
				help={
					<>
						Kolumnen <code>tagId</code> krävs, och varje rad måste ha{" "}
						<code>groupNo</code>, <code>memberNo</code> eller båda. Kårnamn och
						position hämtas från kår- och medlemsregistret — de anges inte här.
						Både <code>,</code> och <code>;</code> som avgränsare fungerar.
					</>
				}
				example={EXAMPLE}
				exampleFileUrl={EXAMPLE_FILE}
				onPreview={(csv, mode) => previewImport({ data: { csv, mode } })}
				onCommit={(csv, mode) => commitImport({ data: { csv, mode } })}
				onDone={() => void navigate({ to: "/admin/import" })}
				renderPreview={(preview) => <PreviewSection preview={preview} />}
			/>
		</Stack>
	);
}

function PreviewSection({ preview }: { preview: ImportPreview }) {
	const statusLabel = {
		new: "Ny",
		update: "Uppdateras",
		skip: "Hoppas över",
	} as const;
	const statusColor = {
		new: "success",
		update: "info",
		skip: "default",
	} as const;

	return (
		<Stack spacing={2}>
			<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
				<Chip label={`${preview.counts.new} nya`} color="success" />
				<Chip label={`${preview.counts.update} uppdateras`} color="info" />
				<Chip
					label={`${preview.counts.errors} fel`}
					color={preview.counts.errors > 0 ? "error" : "default"}
				/>
				{preview.counts.unresolved > 0 && (
					<Chip
						label={`${preview.counts.unresolved} okända referenser`}
						color="warning"
					/>
				)}
			</Stack>

			<CsvErrorList errors={preview.errors} />

			{preview.counts.unresolved > 0 && (
				<Typography variant="body2" color="text.secondary">
					Rader med okända referenser importeras ändå — kåren eller medlemmen
					kan importeras senare, och taggen kopplas då automatiskt.
				</Typography>
			)}

			<TableContainer component={Paper} variant="outlined">
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Rad</TableCell>
							<TableCell>Status</TableCell>
							<TableCell>Tagg-ID</TableCell>
							<TableCell>Kår</TableCell>
							<TableCell>Medlemsnr</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{preview.rows.map((row) => (
							<TableRow key={row.tagId}>
								<TableCell>{row.rowNumber}</TableCell>
								<TableCell>
									<Chip
										size="small"
										label={statusLabel[row.status]}
										color={statusColor[row.status]}
									/>
								</TableCell>
								<TableCell sx={{ fontFamily: "monospace" }}>
									{row.tagId}
								</TableCell>
								<TableCell>
									{row.groupNo ? (
										<Stack direction="row" spacing={0.5} alignItems="center">
											<span>
												{row.groupName
													? `${row.groupNo} — ${row.groupName}`
													: row.groupNo}
											</span>
											{row.hasUnresolvedRefs && !row.groupName && (
												<Tooltip title="Kåren finns inte i kårregistret ännu">
													<WarningAmberIcon
														fontSize="inherit"
														color="warning"
													/>
												</Tooltip>
											)}
										</Stack>
									) : (
										"—"
									)}
								</TableCell>
								<TableCell>{row.memberNo ?? "—"}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</TableContainer>
		</Stack>
	);
}
