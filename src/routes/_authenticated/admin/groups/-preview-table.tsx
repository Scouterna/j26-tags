import {
	Chip,
	Paper,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
} from "@mui/material";
import { CsvErrorList } from "#/components/csv-import-form";
import type { LookupImportPreview } from "#/server/lookups";

/**
 * Import preview table for the two lookup tables. The `-` filename prefix keeps
 * this out of the generated route tree — it is a component, not a route.
 */
export function LookupPreviewTable({
	preview,
	keyLabel,
	showName,
}: {
	preview: LookupImportPreview;
	keyLabel: string;
	showName?: boolean;
}) {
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
			</Stack>

			<CsvErrorList errors={preview.errors} />

			<TableContainer component={Paper} variant="outlined">
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Rad</TableCell>
							<TableCell>Status</TableCell>
							<TableCell>{keyLabel}</TableCell>
							{showName && <TableCell>Namn</TableCell>}
							<TableCell>Position</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{preview.rows.map((row) => (
							<TableRow key={row.key}>
								<TableCell>{row.rowNumber}</TableCell>
								<TableCell>
									<Chip
										size="small"
										label={statusLabel[row.status]}
										color={statusColor[row.status]}
									/>
								</TableCell>
								<TableCell sx={{ fontFamily: "monospace" }}>
									{row.key}
								</TableCell>
								{showName && <TableCell>{row.name ?? "—"}</TableCell>}
								<TableCell>
									{row.lat !== null && row.lng !== null
										? `${row.lat}, ${row.lng}`
										: "—"}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</TableContainer>
		</Stack>
	);
}
