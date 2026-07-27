# j26-tags

RFID tag registry for Jamboree26. Stores which group a physical tag belongs to,
so lost tags can be traced back to their owner and other J26 services can
resolve a tag id programmatically.

Runs as a micro-frontend in an iframe inside the **j26-app** shell, mounted at
`/_services/tags`.

## What it does

- **Lookup page** (`/`) — type or NFC-scan a tag id, see which group it belongs
  to. For lost-and-found staff.
- **Admin UI** (`/admin`) — CRUD over tags, search/filter, and CSV bulk import.
- **Machine API** (`/api/tags`) — read-only, authenticated with a single static
  API key. For hardware readers and other services.

## Local development

Requires Docker (for PostgreSQL) and the `j26` CLI for the shared-origin proxy.

```bash
cp .env.local.template .env.local     # then fill in the values
docker compose up -d                  # PostgreSQL on :5432
pnpm install
pnpm db:migrate                       # apply migrations
pnpm dev                              # http://0.0.0.0:3002
```

Because the app must be served under its base path with the shell's auth cookie
on the same origin, use the CLI rather than hitting :3002 directly. Add a local
service entry to your `.j26.local.yaml`:

```yaml
localServices:
  tags:
    name: tags
    path: /_services/tags
    port: 3002
    rewritePath: false
```

then `j26 up` and open <https://local.j26.se/_services/tags>.

## Commands

```bash
pnpm dev            # Dev server (port 3002, host 0.0.0.0)
pnpm build          # Production build (Nitro bundle in .output/)
pnpm test           # Vitest
pnpm check          # Biome lint + format
pnpm typecheck      # tsc --noEmit

pnpm db:generate    # Regenerate the Prisma client after schema changes
pnpm db:migrate     # Create + apply a migration
pnpm db:studio      # Prisma Studio
pnpm db:reset       # Drop and re-migrate
```

## Environment

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `KEYCLOAK_DISCOVERY_URL` | OIDC discovery document; supplies the issuer and JWKS URL used to verify JWTs |
| `TAGS_API_KEY` | Single static key for the read-only machine API |

## Machine API

Read-only. Authenticate with either header:

```
Authorization: Bearer <TAGS_API_KEY>
X-API-Key: <TAGS_API_KEY>
```

`GET /_services/tags/api/tags`

```json
{ "tags": [ { "tagId": "04A21B", "group": "Bromma Scoutkår", "groupId": "1234", "lat": 57.7089, "lng": 11.9746, "updatedAt": "2026-07-27T09:00:00.000Z" } ] }
```

`GET /_services/tags/api/tags/:tagId` → the same object, or `404 {"error":"not_found"}`.

Tag ids are normalised (uppercased, separators stripped), so `04:a2:1b`,
`04-A2-1B` and `04a21b` all resolve to the same tag.

The Keycloak cookie does **not** open these endpoints, and the API key does not
open the UI or `/api/me`.

## Roles

Declared as code in [j26-keycloak](https://github.com/Scouterna/j26-keycloak)
under the `j26-tags` client, and read from `resource_access["j26-tags"].roles`.

| Role | Grants |
|---|---|
| `admin` | Everything |
| `tags:write` | Create/edit/delete tags and run imports. Implies lookup. |
| `tags:read` | Look up and search tags only |

A user with none of these gets 401 from `/api/app-config`, which hides the tool
from the shell navigation entirely.

## CSV import format

Header row required. `tagId` and `group` are mandatory columns; `groupId`, `lat`
and `lng` are optional. Column order is free. Both `,` and `;` work as the
delimiter, and `,` is accepted as a decimal separator.

```csv
tagId;group;groupId;lat;lng
04:A2:1B;Bromma Scoutkår;1234;57,7089;11,9746
DEADBEEF;Funktionär;;;
```

A ready-made sample lives at [`public/exempel-taggar.csv`](public/exempel-taggar.csv)
and is linked for download from the import page.

Imports are previewed first and committed as a single transaction — if any row
is invalid, nothing is written.
