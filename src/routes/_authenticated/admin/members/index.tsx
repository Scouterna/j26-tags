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
import { deleteMember, listMembers } from "#/server/lookups";

const PAGE_SIZE = 50;

interface MemberSearch {
	q: string;
	page: number;
}

export const Route = createFileRoute("/_authenticated/admin/members/")({
	validateSearch: (search: Record<string, unknown>): MemberSearch => ({
		q: typeof search.q === "string" ? search.q : "",
		page: Math.max(1, Number(search.page) || 1),
	}),
	beforeLoad: ({ context }) => manageGuard(context.user),
	loaderDeps: ({ search }) => search,
	loader: ({ context, deps }) =>
		context.canManage
			? listMembers({
					data: {
						query: deps.q || undefined,
						page: deps.page,
						pageSize: PAGE_SIZE,
					},
				})
			: null,
	component: MemberListPage,
});

function MemberListPage() {
	useAppBarTitle("Medlemmar");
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

	async function handleDelete(memberNo: string) {
		if (!window.confirm(`Ta bort medlemmen ${memberNo}?`)) return;
		setDeleting(memberNo);
		try {
			const { orphaned } = await deleteMember({ data: { memberNo } });
			if (orphaned > 0) {
				window.alert(
					`Medlemmen togs bort. ${orphaned} tagg(ar) pekar nu på ett okänt medlemsnummer.`,
				);
			}
			await router.invalidate();
		} catch {
			window.alert("Kunde inte ta bort medlemmen. Försök igen.");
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
					Medlemmar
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
						to="/admin/members/new"
						variant="contained"
						startIcon={<AddIcon />}
					>
						Ny medlem
					</ButtonLink>
					<ButtonLink
						to="/admin/members/import"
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
				placeholder="Medlemsnummer"
				slotProps={{ inputLabel: { shrink: true } }}
			/>

			<TableContainer component={Paper} variant="outlined">
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Medlemsnummer</TableCell>
							<TableCell>Position</TableCell>
							<TableCell>Uppdaterad</TableCell>
							<TableCell align="right">Åtgärder</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{data.members.length === 0 && (
							<TableRow>
								<TableCell colSpan={4}>
									<Box py={3} textAlign="center">
										<Typography variant="body2" color="text.secondary">
											Inga medlemmar ännu. Importera en fil för att komma igång.
										</Typography>
									</Box>
								</TableCell>
							</TableRow>
						)}
						{data.members.map((member) => (
							<TableRow key={member.memberNo} hover>
								<TableCell sx={{ fontFamily: "monospace" }}>
									{member.memberNo}
								</TableCell>
								<TableCell>
									{member.lat !== null && member.lng !== null
										? `${member.lat}, ${member.lng}`
										: "—"}
								</TableCell>
								<TableCell>
									{new Date(member.updatedAt).toLocaleDateString("sv-SE")}
								</TableCell>
								<TableCell align="right">
									<Tooltip title="Redigera">
										<IconButtonLink
											to="/admin/members/$memberNo/edit"
											params={{ memberNo: member.memberNo }}
											size="small"
										>
											<EditIcon fontSize="small" />
										</IconButtonLink>
									</Tooltip>
									<Tooltip title="Ta bort">
										<IconButton
											size="small"
											onClick={() => void handleDelete(member.memberNo)}
											disabled={deleting === member.memberNo}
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
