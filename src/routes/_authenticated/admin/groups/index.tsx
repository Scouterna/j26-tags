import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
	Box,
	IconButton,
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
import { deleteGroup, listGroups } from "#/server/lookups";

const PAGE_SIZE = 50;

interface GroupSearch {
	q: string;
	page: number;
}

export const Route = createFileRoute("/_authenticated/admin/groups/")({
	validateSearch: (search: Record<string, unknown>): GroupSearch => ({
		q: typeof search.q === "string" ? search.q : "",
		page: Math.max(1, Number(search.page) || 1),
	}),
	beforeLoad: ({ context }) => manageGuard(context.user),
	loaderDeps: ({ search }) => search,
	loader: ({ context, deps }) =>
		context.canManage
			? listGroups({
					data: {
						query: deps.q || undefined,
						page: deps.page,
						pageSize: PAGE_SIZE,
					},
				})
			: null,
	component: GroupListPage,
});

function GroupListPage() {
	useAppBarTitle("Kårer");
	const data = Route.useLoaderData();
	const search = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const router = useRouter();

	const [queryInput, setQueryInput] = useState(search.q);
	const [deleting, setDeleting] = useState<string | null>(null);

	useEffect(() => {
		setQueryInput(search.q);
	}, [search.q]);

	useEffect(() => {
		if (queryInput === search.q) return;
		const timer = setTimeout(() => {
			void navigate({ search: { q: queryInput, page: 1 } });
		}, 300);
		return () => clearTimeout(timer);
	}, [queryInput, search.q, navigate]);

	if (!data) return <AccessDenied />;

	async function handleDelete(groupNo: string, name: string) {
		if (!window.confirm(`Ta bort kåren ${groupNo} — ${name}?`)) return;
		setDeleting(groupNo);
		try {
			// Tags keep the number and become unresolved; warn with the count so the
			// operator knows the blast radius after the fact.
			const { orphaned } = await deleteGroup({ data: { groupNo } });
			if (orphaned > 0) {
				window.alert(
					`Kåren togs bort. ${orphaned} tagg(ar) pekar nu på ett okänt kårnummer.`,
				);
			}
			await router.invalidate();
		} catch {
			window.alert("Kunde inte ta bort kåren. Försök igen.");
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
					Kårer
				</Typography>
				<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
					<ButtonLink
						to="/admin"
						search={{ q: "", groupNo: "", page: 1 }}
						variant="text"
					>
						Taggar
					</ButtonLink>
					<ButtonLink
						to="/admin/groups/new"
						variant="contained"
						startIcon={<AddIcon />}
					>
						Ny kår
					</ButtonLink>
					<ButtonLink
						to="/admin/groups/import"
						variant="outlined"
						startIcon={<UploadFileIcon />}
					>
						Importera
					</ButtonLink>
				</Stack>
			</Stack>

			<TextField
				label="Sök"
				value={queryInput}
				onChange={(e) => setQueryInput(e.target.value)}
				fullWidth
				autoComplete="off"
				placeholder="Kårnummer eller kårnamn"
				slotProps={{ inputLabel: { shrink: true } }}
			/>

			<TableContainer component={Paper} variant="outlined">
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Kårnummer</TableCell>
							<TableCell>Namn</TableCell>
							<TableCell>Position</TableCell>
							<TableCell>Uppdaterad</TableCell>
							<TableCell align="right">Åtgärder</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{data.groups.length === 0 && (
							<TableRow>
								<TableCell colSpan={5}>
									<Box py={3} textAlign="center">
										<Typography variant="body2" color="text.secondary">
											Inga kårer ännu. Importera en fil för att komma igång.
										</Typography>
									</Box>
								</TableCell>
							</TableRow>
						)}
						{data.groups.map((group) => (
							<TableRow key={group.groupNo} hover>
								<TableCell sx={{ fontFamily: "monospace" }}>
									{group.groupNo}
								</TableCell>
								<TableCell>{group.name}</TableCell>
								<TableCell>
									{group.lat !== null && group.lng !== null
										? `${group.lat}, ${group.lng}`
										: "—"}
								</TableCell>
								<TableCell>
									{new Date(group.updatedAt).toLocaleDateString("sv-SE")}
								</TableCell>
								<TableCell align="right">
									<Tooltip title="Redigera">
										<IconButtonLink
											to="/admin/groups/$groupNo/edit"
											params={{ groupNo: group.groupNo }}
											size="small"
										>
											<EditIcon fontSize="small" />
										</IconButtonLink>
									</Tooltip>
									<Tooltip title="Ta bort">
										<IconButton
											size="small"
											onClick={() =>
												void handleDelete(group.groupNo, group.name)
											}
											disabled={deleting === group.groupNo}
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
					count={data.total}
					page={data.page - 1}
					onPageChange={(_, page) =>
						void navigate({ search: { ...search, page: page + 1 } })
					}
					rowsPerPage={data.pageSize}
					rowsPerPageOptions={[data.pageSize]}
					labelDisplayedRows={({ from, to, count }) =>
						`${from}–${to} av ${count}`
					}
					labelRowsPerPage="Rader per sida"
				/>
			</TableContainer>
		</Stack>
	);
}
