import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
	Box,
	IconButton,
	MenuItem,
	Paper,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TablePagination,
	TableRow,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	createFileRoute,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AccessDenied } from "#/components/access-denied";
import { ButtonLink, IconButtonLink } from "#/components/router-link";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import { deleteTag, listGroups, listTags } from "#/server/tags";

const PAGE_SIZE = 50;

interface AdminSearch {
	q: string;
	group: string;
	page: number;
}

export const Route = createFileRoute("/_authenticated/admin/")({
	validateSearch: (search: Record<string, unknown>): AdminSearch => ({
		q: typeof search.q === "string" ? search.q : "",
		group: typeof search.group === "string" ? search.group : "",
		page: Math.max(1, Number(search.page) || 1),
	}),
	beforeLoad: ({ context }) => manageGuard(context.user),
	loaderDeps: ({ search }) => search,
	loader: async ({ context, deps }) => {
		if (!context.canManage) return null;

		const [result, groups] = await Promise.all([
			listTags({
				data: {
					query: deps.q || undefined,
					group: deps.group || undefined,
					page: deps.page,
					pageSize: PAGE_SIZE,
				},
			}),
			listGroups(),
		]);
		return { result, groups };
	},
	component: AdminListPage,
});

function AdminListPage() {
	useAppBarTitle("Hantera taggar");
	const data = Route.useLoaderData();
	const search = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const router = useRouter();

	// Local mirror of the query so typing feels immediate; pushed to the URL
	// after a pause so every keystroke doesn't hit the database.
	const [queryInput, setQueryInput] = useState(search.q);
	const [deleting, setDeleting] = useState<string | null>(null);

	useEffect(() => {
		setQueryInput(search.q);
	}, [search.q]);

	useEffect(() => {
		if (queryInput === search.q) return;
		const timer = setTimeout(() => {
			void navigate({ search: { ...search, q: queryInput, page: 1 } });
		}, 300);
		return () => clearTimeout(timer);
	}, [queryInput, search, navigate]);

	if (!data) return <AccessDenied />;
	const { result, groups } = data;

	async function handleDelete(tagId: string) {
		if (!window.confirm(`Ta bort taggen ${tagId}?`)) return;
		setDeleting(tagId);
		try {
			await deleteTag({ data: { tagId } });
			await router.invalidate();
		} catch {
			window.alert("Kunde inte ta bort taggen. Försök igen.");
		} finally {
			setDeleting(null);
		}
	}

	return (
		<Stack spacing={3}>
			<Stack
				direction={{ xs: "column", sm: "row" }}
				spacing={2}
				justifyContent="space-between"
				alignItems={{ sm: "center" }}
			>
				<Typography variant="h5" component="h1">
					Hantera taggar
				</Typography>
				<Stack direction="row" spacing={1}>
					<ButtonLink to="/" variant="text">
						Slå upp
					</ButtonLink>
					<ButtonLink
						to="/admin/new"
						search={{ tagId: "" }}
						variant="contained"
						startIcon={<AddIcon />}
					>
						Ny tagg
					</ButtonLink>
					<ButtonLink
						to="/admin/import"
						variant="outlined"
						startIcon={<UploadFileIcon />}
					>
						Importera
					</ButtonLink>
				</Stack>
			</Stack>

			<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
				<TextField
					label="Sök"
					value={queryInput}
					onChange={(e) => setQueryInput(e.target.value)}
					fullWidth
					autoComplete="off"
					placeholder="Tagg-ID, grupp eller grupp-ID"
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					select
					label="Grupp"
					value={search.group}
					onChange={(e) =>
						void navigate({
							search: { ...search, group: e.target.value, page: 1 },
						})
					}
					sx={{ minWidth: 220 }}
				>
					<MenuItem value="">Alla grupper</MenuItem>
					{groups.map((group) => (
						<MenuItem key={group} value={group}>
							{group}
						</MenuItem>
					))}
				</TextField>
			</Stack>

			<TableContainer component={Paper} variant="outlined">
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Tagg-ID</TableCell>
							<TableCell>Grupp</TableCell>
							<TableCell>Grupp-ID</TableCell>
							<TableCell>Position</TableCell>
							<TableCell>Uppdaterad</TableCell>
							<TableCell align="right">Åtgärder</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{result.tags.length === 0 && (
							<TableRow>
								<TableCell colSpan={6}>
									<Box py={3} textAlign="center">
										<Typography variant="body2" color="text.secondary">
											Inga taggar matchar sökningen.
										</Typography>
									</Box>
								</TableCell>
							</TableRow>
						)}
						{result.tags.map((tag) => (
							<TableRow key={tag.id} hover>
								<TableCell sx={{ fontFamily: "monospace" }}>{tag.id}</TableCell>
								<TableCell>{tag.group}</TableCell>
								<TableCell>{tag.groupId ?? "—"}</TableCell>
								<TableCell>
									{tag.lat !== null && tag.lng !== null
										? `${tag.lat}, ${tag.lng}`
										: "—"}
								</TableCell>
								<TableCell>
									{new Date(tag.updatedAt).toLocaleDateString("sv-SE")}
									{tag.updatedByName ? ` · ${tag.updatedByName}` : ""}
								</TableCell>
								<TableCell align="right">
									<Tooltip title="Redigera">
										<IconButtonLink
											to="/admin/$tagId/edit"
											params={{ tagId: tag.id }}
											size="small"
										>
											<EditIcon fontSize="small" />
										</IconButtonLink>
									</Tooltip>
									<Tooltip title="Ta bort">
										<IconButton
											size="small"
											onClick={() => void handleDelete(tag.id)}
											disabled={deleting === tag.id}
										>
											<DeleteIcon fontSize="small" />
										</IconButton>
									</Tooltip>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
				<TablePagination
					component="div"
					count={result.total}
					page={result.page - 1}
					onPageChange={(_, page) =>
						void navigate({ search: { ...search, page: page + 1 } })
					}
					rowsPerPage={result.pageSize}
					rowsPerPageOptions={[result.pageSize]}
					labelDisplayedRows={({ from, to, count }) =>
						`${from}–${to} av ${count}`
					}
					labelRowsPerPage="Rader per sida"
				/>
			</TableContainer>
		</Stack>
	);
}
