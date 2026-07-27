# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**j26-tags** is the RFID tag registry for Jamboree26 (Swedish Scout event). It
maps a physical tag's UID to the group that holds it, so lost tags can be traced
and other services can resolve tag ids over an API. Built with TanStack Start
(React 19 + Nitro SSR), Material-UI v7, and PostgreSQL via Prisma 7 — matching
`j26-platsbank`.

It runs in an iframe inside the j26-app shell, mounted at `/_services/tags`.

## Build / Lint / Test Commands

```bash
pnpm dev            # Dev server (port 3002, host 0.0.0.0)
pnpm build          # Production build
pnpm test           # Run all tests (Vitest)
pnpm test src/lib/csv.test.ts   # Run a single test file
pnpm check          # Biome check (lint + format)
pnpm typecheck      # tsc --noEmit
```

Database commands (all use `dotenv -e .env.local`):

```bash
pnpm db:generate    # Regenerate Prisma client after schema changes
pnpm db:migrate     # Run migrations
pnpm db:studio      # Open Prisma Studio
pnpm db:reset       # Reset DB and re-run migrations
```

After modifying `prisma/schema.prisma`, always run `pnpm db:generate`.

## Code Style

Biome, not ESLint/Prettier: **tabs**, double quotes, semicolons, trailing
commas. Biome organizes imports — do not sort them manually.

- Use the `#/` path alias for intra-project imports (`import { prisma } from "#/db"`)
- `verbatimModuleSyntax` is on — `import type` is required for type-only imports
- `strict`, `noUnusedLocals`, `noUnusedParameters` are on
- Files kebab-case; components PascalCase; server functions verb-first camelCase
- **All user-facing text is Swedish.** Code and comments are English. This app
  does not use Tolgee — strings are inline.

## Architecture

```
src/
  db.ts                  # Prisma client singleton (always import prisma from here)
  router.tsx             # TanStack Router setup (basepath /_services/tags)
  theme.ts               # MUI theme (primary green #41a62a)
  env.d.ts               # Vite env types + Web NFC (NDEFReader) shim
  generated/prisma/      # Auto-generated Prisma client (never edit)
  lib/
    auth.ts              # JWT verification with jose + JWKS discovery
    permissions.ts       # Role constants + getCapabilities() — single source of truth
    route-guards.ts      # manageGuard/lookupGuard for beforeLoad
    api-key.ts           # Static-key auth for the machine API
    tag-id.ts            # normalizeTagId / isValidTagId
    tag-input.ts         # Pure validators shared by the API and the forms
    resolve-tag.ts       # Tag + Group + Member → resolved name/coordinates
    csv.ts               # Pure CSV parsers for tags, groups and members
    decode-csv.ts        # Byte-level encoding sniffing for uploads
    tag-dto.ts           # Machine-API response shape
    user-context.ts      # React context for the authenticated user
    use-app-bar-title.ts # Sets the shell app bar title via postMessage
  server/                # Server functions (createServerFn)
    auth.ts              # getUser, getUserStatus, requireUser
    tags.ts              # Tag CRUD, search and import
    lookups.ts           # Group and Member CRUD and imports
    utils.ts             # withLogging helper
  components/            # Shared UI (forms, NFC button, router-aware MUI links)
  routes/
    __root.tsx           # HTML shell, MUI ThemeProvider, CssBaseline
    _authenticated.tsx   # Auth layout — verifies the JWT, provides UserContext
    _authenticated/      # Protected pages
    api/                 # HTTP endpoints (server.handlers on file routes)
  routeTree.gen.ts       # AUTO-GENERATED — never edit
prisma/
  schema.prisma          # Tag model
  migrations/
```

### Authentication

- Cookie `j26-auth_access-token` (set by the j26-auth service on the shared
  origin) holds a Keycloak access token. HttpOnly — only the server can read it.
- `src/lib/auth.ts`: `verifyAndGetUser(token)` verifies against JWKS from
  `KEYCLOAK_DISCOVERY_URL`, returns `AppUser | null`
- `src/server/auth.ts`: `requireUser()` — throws `Response(401)`/`Response(403)`
- Roles come from `resource_access["j26-tags"].roles`

### Authorization

`src/lib/permissions.ts` is the only place role strings appear. Roles: `admin`,
`tags:write`, `tags:read` → capabilities `{ isAdmin, canManage, canLookup }`.
`getCapabilities()` is pure and is called on both server and client; the UI
gating is a convenience and the server always re-checks.

The machine API key is orthogonal: a JWT never opens `/api/tags`, and the API key
never opens the UI or `/api/me`. The key grants both reads and tag registration
(`POST /api/tags`) — it is not read-only — but not edits or deletes.

### API route conventions

Endpoints under `src/routes/api/` return a stable `error` code, never a Swedish
message: machine clients match on the code. Validation of tag fields lives in
`src/lib/tag-input.ts` and is shared with the server functions, which surface its
Swedish `message` instead — so the two paths can't drift apart.

Always declare handlers for the methods a route does *not* support, returning 405
with an `Allow` header. An undeclared method falls through to the SSR router and
answers 200 with the app's HTML shell, which reads as success to an API client.

### Server Functions Pattern

```ts
export const myFunction = createServerFn({ method: "POST" })
  .inputValidator((input: MyInput) => input)
  .handler(({ data }) => withLogging("myFunction", async () => {
    const user = await requireManage();   // or requireLookup()
    // ... business logic
  }));
```

- GET for reads, POST for mutations
- Wrap handler bodies in `withLogging(name, fn)` from `#/server/utils`
- Auth/validation errors are thrown as `new Response(message, { status })` —
  these are intentional and `withLogging` deliberately does not log them
- Validation error messages are Swedish; they surface directly in the UI

### Tag ids

Always run user or reader input through `normalizeTagId()` before touching the
database — the stored id is uppercase with separators stripped, and that is also
the machine-API lookup key. This is why the tag id is immutable in the edit form:
it identifies a physical chip.

### Data model: references, not values

A `Tag` stores only `groupId` and `memberNo`. The group name and the coordinates
live in `Group`/`Member` and are combined at read time by `resolveTag()` /
`resolveTags()` in `#/lib/resolve-tag`. Never denormalise them back onto Tag —
one Group edit is supposed to fix every tag pointing at it.

- **At least one reference** is required; enforced in `parseTagRefs()`, not by a DB
  constraint (Prisma can't express a CHECK, and both write paths validate).
- **No foreign keys, deliberately.** A tag may be registered before its group or
  member is imported. Such a tag resolves with `resolved: false` and `unresolved`
  listing which side is missing; the UI shows the bare number with a warning.
  Deleting a group/member orphans tags rather than cascading — the delete handlers
  return an `orphaned` count so the UI can warn.
- **Coordinates prefer the group**, falling back to the member. `coordinateSource`
  records which was used. Note the check is on the *coordinates*, not the record:
  a group with a name but no lat/lng still falls through to the member.
- Reads that return more than one tag must batch-load references
  (`loadReferences()` in `#/server/tags`) rather than querying per tag.
- Searching tags by group *name* has to resolve names to numbers first — the name
  is not on Tag any more.

### CSV encoding

Never read an uploaded file with `File.text()` — it assumes UTF-8 and silently
turns å ä ö into U+FFFD for the Windows-1252 files desktop Excel writes. Use
`decodeCsvBytes()` from `#/lib/decode-csv` on the `ArrayBuffer` instead: BOM →
strict UTF-8 → Windows-1252 fallback.

Anything written to `public/*.csv` must start with a UTF-8 BOM, or Excel opens it
in the system codepage and mangles the Swedish characters. `example-files.test.ts`
enforces this.

### Linking from MUI components

`<Button component={Link}>` loses TanStack Router's typed `to`/`params`/`search`.
Use `ButtonLink` / `IconButtonLink` from `#/components/router-link` instead —
they are built with the router's `createLink`.

### Database

- Prisma 7 with PostgreSQL via `@prisma/adapter-pg`
- Client singleton in `src/db.ts`; cached on `globalThis.__prisma` in dev
- Three models: `Tag`, `Group`, `Member` (see "Data model" above)
- The Keycloak `sub` is stored as a plain string with the display name
  denormalized alongside (`updatedBy` / `updatedByName`) — there is no local User
  table. Machine-API writes leave `updatedBy` null and set `updatedByName` to
  `API_ACTOR_NAME`.
- **Never edit an applied migration.** Rewriting one breaks Prisma's recorded
  checksum and strands every database that already ran it — the app then fails with
  "column does not exist" against a client generated from the new schema. Add a new
  migration instead, and guard DDL with `IF EXISTS` so replaying the chain is safe.
- `prisma migrate diff --from-empty` emits a `CREATE SCHEMA IF NOT EXISTS "public"`
  line that fails with `permission denied for database` under a non-owner role.
  Strip it from any hand-generated migration.
- Migrations can be exercised without Docker using PGlite (a WASM Postgres):
  install `@electric-sql/pglite` in a scratch dir and `exec` each
  `migration.sql` in order. Worth doing for anything hand-written.

## Environment

- Package manager: **pnpm**
- `.env.local` holds `DATABASE_URL`, `KEYCLOAK_DISCOVERY_URL`, `TAGS_API_KEY` —
  never commit it
- Local dev requires Docker for PostgreSQL: `docker compose up -d`
- Base path `/_services/tags` is set in **both** `vite.config.ts` and
  `src/router.tsx` — change them together

## Deployment

Image is built by `.github/workflows/build-image.yml` to
`ghcr.io/scouterna/j26-tags`. Kubernetes manifests, the ArgoCD Application and
the image-updater entry live in the **j26-infra** repo (use its `new-app` skill);
`prisma migrate deploy` runs as an initContainer from the same image. Keycloak
roles live in the **j26-keycloak** repo.
