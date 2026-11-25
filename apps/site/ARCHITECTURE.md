# Studio architecture

The rules every change to the Site follows. The composition domain and the application use cases are independent of HTTP, MCP, BFL and Cloudflare; the composition root wires adapters into explicit ports. What an individual module does is documented where it lives: its JSDoc, its tests and the package READMEs.

## Dependency boundaries

Source layers depend only downward: `src/shared` → `features/connections` → `features/drafts` → `features/generations` → `features/results` → `src/app`. Below every layer sit the workspace packages the Worker bundles, such as [`@studio/ui`](../../packages/ui/README.md), which imports nothing but Effect and Remix (with Remix's `@remix-run/ui` kit), and [`@studio/icons`](../../packages/icons/README.md), which imports nothing but Remix's JSX runtime. `src/shared` holds only what no single slice owns. Within a slice:

- `model/` holds domain types, invariants, the schemas of the slice's concepts and its ports, and imports only Effect, lower models and the shared kernel (`src/shared/lib/`). Pure functions (guards, `Result` validations, projections) are domain code and live here even when only `lib/` calls them. A port belongs to the lowest slice that uses it, so higher slices can import it.
- `lib/` holds Effect services and use cases; it depends on ports, never on adapters.
- `api/` holds outbound adapters and owns storage paths, encryption, external requests and provider limits.
- `ui/` holds Remix components and styles; browser modules never import server-only `api/`, HTTP or MCP modules.
- `src/app/http`, `src/app/mcp` and `src/app/rpc` are the inbound adapters and own inbound parsing, authorization, cross-origin protection and serialization; `src/app/views/` is the one path from a use case to the view they answer with; `src/app/worker.ts` is the composition root.
- The RPC contract (`src/shared/rpc/`) is the one role that may span layers: it sits in `src/shared` so every slice's components can call it, and names the views of every slice.

A use-case module exposes one service and keeps its steps private: nothing outside the module imports them. Lint enforces the layer order and the roles (`site/hexagonal-architecture`, configured by `SITE_ARCHITECTURE` in `tooling/architecture.ts` and built with [`@studio/architecture-lint`](../../packages/architecture-lint/README.md)) and the `#src/` subpath imports; `tests/tooling/architecture.test.ts` checks the bundled dependency graph, browser entry points included, and rejects circular production imports.

## Effect runtime

- Application services are `Context.Service` values built with layers; `studioLayer` checks the use-case graph at compile time. Ports return typed Effects, and use cases are written with `Effect.fn` and `Effect.gen`.
- Pure fallible domain operations return `Result`, lifted with `Effect.fromResult` at the application boundary. Expected failures are tagged unions in the error channel; defects stay distinct from typed failures.
- The Worker builds the application layer once per isolate (`app/worker.ts`, `app/application-layer.ts`, `app/platform-layer.ts`). Nothing request-bound lives in that graph: each request provides only its configuration and a `UserData` opener over its bindings, and use cases resolve request-scoped ports per call instead of capturing them when built. Per-user repositories are cheap and opened per request, never cached in isolate state.
- Time comes from `Clock`/`DateTime`, ids from `SecureRandom`, configuration from `Config` against the request's provider. Secrets stay `Redacted` until used, and a configuration failure names the setting, never its value.
- Effects run only at the native Worker and DOM entry points. A foreign Promise-based API is bridged on the calling fiber's services, never on a second runtime.
- A per-isolate codec permit bounds concurrent image work: an upload's header size check, decode and encode (`normalizeImage`) and a preview's decode and render run under it, uninterruptibly once started; only the wait for the permit is interruptible, and a request waits a bounded time for it and then fails with a typed failure. A preview render asks the preview cache once it holds the permit, so a request that waited while another rendered the same preview renders nothing. The browser tries a preview image that failed to load again after a growing pause (`useLoadFailure` of `@studio/ui`) before it shows the preview as unavailable.
- Provider calls are interruptible and time-bounded. A request's claim and finalization are masked against interruption, and an uncertain outcome is persisted before cancellation is honoured.

**Observability.** The runtime logs one JSON line per entry (`Logger.formatJson`), and the log is the only way measurements leave the Worker: the hosting platform exposes Worker logs only, so metrics write a log line when a call ends and tracing spans are not exported. Logs carry method, route, status, durations, outcomes and ids, never URLs, prompts, payloads or credentials. Domain events are a `Schema.TaggedUnion` per slice carrying ids, statuses and counts only; the bus logs each event as it is published, so no subscriber fiber lives between requests.

## Web layer

One Remix router (`app/http/studio-router.ts`) serves every request the Worker receives, and the typed route map `studioRoutes` (`src/shared/routes/studio-routes.ts`) names every path: links, forms and redirects build their URLs from it. Router middleware (`app/http/studio-middleware.ts`) logs each request without its URL, rejects unsafe cross-origin browser requests (`cop()`), sets the nonce-based page policy (`csp()`), resolves the ChatGPT identity (`auth()`) and streams component pages (`render()`). Every controller that serves user data requires a signed-in user.

Controller actions run their programs on the shared runtime through the request's `EffectBoundary` (`app/http/effect-boundary.ts`), as the request's `Viewer`. Typed failures map to responses in one exhaustive place, and anything else becomes the reported, correlated 500. Responses come from Remix helpers. Form and query bodies are decoded with their `Schema`. Native forms are progressive enhancement over the same RPCs the components call.

## RPC contract

`StudioRpcs` (`shared/rpc/studio-rpcs.ts`) is the `RpcGroup` the pages call. Its successes are the same view schemas the MCP tools present, and every call fails with `StudioFailureSchema`. The favorites calls (`Favorite`, `Unfavorite`, `ListFavorites`), the image and group listings (`ListImages`, `ListGroups`), `AddToGroup` and the `GenerationProgress` stream are site-only: no MCP tool answers with them, while `Repeat` has the MCP twin `compose_repeat`. Each request runs the RPC server in its own scope, so no fiber outlives the response. Handlers are one line each: the linked view of their query or command. Failures travel as their tagged errors without their `cause`, and a defect as its name and message only.

## MCP server

`app/mcp/mcp-server.ts` serves the stateless MCP protocol the platform speaks at `/mcp` with `effect/ai`. Each POST runs its own server in the request scope. Tools are `Tool.make` definitions whose Schemas publish their input and output contracts. Every tool answers through the same linked views as the RPC handlers and pages; MCP keeps only what is MCP-specific (definitions, content blocks, summaries, attachment diagnostics). Defects never reach `effect/ai`: they are reported, then answered as a typed failure naming only the request id.

## Linked views

`app/views/` is the one transport-neutral path from a Studio query or command to the view an inbound adapter answers with, shared by the MCP tools, the RPC handlers and the page programs. `Viewer` is the signed-in user and public origin every adapter provides. `LINKED_VIEWS` pairs each facade operation with the input schema of the contract it is called through (never restated), its use case and its presentation; the use case receives the decoded input unchanged as its one parameter. `view-links.ts` is the one place that builds absolute Studio links, so no component builds a Studio URL.

## Client data layer

- Components meet Effect only through the binding of [`@studio/ui`](../../packages/ui/README.md): component state lives in atoms of a per-page registry, handlers are Effect programs interrupted with the component, and the registry is disposed on `pagehide`.
- Remote data comes from `StudioClient`, an `AtomRpc` service over the RPC contract. Page queries are declared once each and seeded on the server from the same linked view their RPC answers with, so a page makes no request on load. Mutations invalidate reactivity keys instead of refetching by hand. An optimistic control keeps the user's choice in a component state atom and shows it while its mutation runs, and shows the saved state again when the mutation fails (`FavoriteToggle`, `shownFavorite`).
- A page that requests paid work names it with a request ID the component mints once per intent and reuses on every retry until the work is accepted (`useRequestIntent`), so a retry after a lost answer never pays twice; the Repeat action and the group page's addition submit only on an explicit press or confirmation.
- Display logic (labels, states, notices) lives in each slice's `model/`, not in components.
- Every component styles itself with a CSS module in its own directory, beside the component, that uses only the design tokens of `@studio/ui`. Class names are typed from generated typings, and one scoped-name scheme is shared by the Worker build, the browser build and Vitest, so server-rendered class names match the stylesheet.

## Wire shapes and state ownership

- A `Schema` owns every shape that crosses a boundary: tool inputs and outputs, RPC payloads and errors, HTTP form and query bodies, and persisted records. Use cases return domain values, and a schema in the owning slice's `model/` encodes them at the boundary.
- Records are immutable `Schema.Class` values. Commands return a new record and validate every field before committing any change. Absent optionals stay absent on the wire and in storage, never `null`.
- Each domain concept owns its schemas and rules in its own `model/` module. The reference collection alone numbers images and defines their prompt tags, so no caller counts images.
- The stage catalog (`STAGE_CATALOG` in `features/drafts/model/stage-catalog.ts`) alone orders the questionnaire and states when a stage applies. A draft stores its confirmed answers typed in its record (`answers`, `StageAnswersSchema`), accepts an answer only in catalog order (`requireStageAnswers`) and derives the stage it asks next (`Composition.nextStage`); no client sets the next stage. The MCP server publishes the catalog through `compose_stage_catalog`; clients write the option content, never the stages.
- Application-owned failures extend `Schema.TaggedError`.

## Paid work, results and deletion

- Submission resolves every input and claims a request ID before calling the provider, so missing or excessive inputs never reserve or submit a paid job. Repeating a request reuses its job, including after an uncertain outcome. Paid requests are never retried automatically, and polling never enters the paid submission path.
- Work that only improves a submission (the scene face blur) falls back to the input as stored on any failure or crash and never blocks the paid request; the reference budget is checked on the bytes actually sent.
- Waits are bounded and awaited, never detached background work. No hidden server process continues work after a response.
- Deletion writes a tombstone before removing bytes. A tombstone is never replaced by a live record: a save is one SQL upsert whose condition refuses that replacement, so the rule holds under concurrent writers and late polling or preview work. The same upsert clears the favorite of a generation it tombstones.
- A favorite lives only in the `favorited_at` column of its generation's row, never in the record's `body`: marking (`COALESCE`, so the first favorite time stays) and unmarking are each one `UPDATE` that refuses tombstones and group records, a save leaves the column as it is, and reads patch it into the record (`json_patch`, `Generation.favoritedAt`). So a concurrent save, such as a late poll, can neither drop nor resurrect a favorite.
- A group grows: each member names its group in the `group_id` column of its row (`docs/adr/0003-groups-grow-through-a-group-column.md`), owned like `favorited_at` (claimed with the record, kept by saves, patched into reads as `Generation.groupId`), and a member is never listed on its own in the generation listing (`compose_generations`) or a draft's history, only in the image listing. Members are read in the order they were created (`SqlGenerationGroups.members`). Starting a group for a standalone generation is the one multi-row write: `RecordDatabase.atomically` runs its conditional `UPDATE` and `INSERT … SELECT` as one atomic batch.
- Paid work a client may repeat is named by its request ID: a repeat is claimed under the caller's repeat request ID, and the images of a group request under IDs derived from the group and the request ID (`groupRequestMembers`), so repeating a call never pays twice.
- Every read of a stored result checks access first, and every live record save goes through one helper that respects tombstones. Original files are never overwritten or re-encoded for download.
- A generation's references are the images its saved `input` names by id. Uploads are written once under a fresh id and never replaced, so a generation points at its references instead of copying them, and they outlive edits to its draft. They are read only through the generation (`ReferenceService`), after the same access check as its result.
- Storage adapters each own one repository or store concern. Records live in D1 and image bytes in R2: the record adapters (`Sql*` in each slice's `api/`; the `generations` table has three, one per port: `SqlGenerations` for `Generations`, `SqlGenerationFavorites` for `Favorites` and `SqlGenerationGroups` for `GroupMemberships`) are built on one user's records (`UserDatabase`) and query only that user's rows, and only `UserStorage` touches the raw bucket and the user-key prefix.
- Listings read cards, not records: the generation listing, a draft's history, the favorites, the image listing (every live individual generation, group members included, never a group record) and the group listing (every listed group) decode only the card fields of each row's body (`ListedGenerationSchema`, `ListedGroupSchema`), page newest first by keyset on (time, draft id, request id) over an index, and continue after an opaque cursor (`listing-cursor.ts`); the browser shows a page in the order it arrives.

## Hosting platform: ChatGPT Sites

Studio is a server-backed ChatGPT Site:

- **Runtime:** a Cloudflare Worker. `src/` uses Web-standard and Workers APIs only; Node.js runs only local tooling.
- **Artifact:** the build produces `dist/server/index.js` (an ES module whose default export has `fetch`) and `dist/.openai/hosting.json`. Browser assets are embedded in the Worker and served from it at content-hashed URLs, so the deploy is that one module.
- **Manifest:** `.openai/hosting.json` holds the project id, the bindings (`"d1": "DB"`, `"r2": "BUCKET"`) and the capabilities. Secrets never go into it; local values live in an untracked `.env` documented by `.env.example`.
- **Database schema:** Studio migrates D1 itself (`docs/adr/0001-records-in-d1-with-a-studio-migrator.md` at the repository root). Migrations are Effect modules in `src/shared/api/database/migrations/` (`0001-records.ts`: the tables; `0002-favorites.ts`: `generations.favorited_at` and the partial index `generations_favorites`; `0003-groups.ts`: rebuilds `generations` with `created` and `group_id` and adds the partial index `generations_group_members`; `0004-r2-copy-progress.ts`: the `r2_copy_progress` table of the one-time R2 copy; `0005-drop-r2-copy-progress.ts`: drops it; `0006-newest-first-listings.ts`: replaces `generations_listed` with `generations_newest` and `generations_draft_newest`, the indexes the generation listing and a draft's history page through newest first; `0007-correction-attempts.ts`: the `correction_attempts` table and its index `correction_attempts_root`; `0008-image-and-group-listings.ts`: the partial indexes `generations_images` and `generations_groups`, which the image and group listings page through newest first), listed in `SCHEMA_MIGRATIONS`; `SqlSchemaMigrator` applies each one atomically with its ledger row. The operator endpoints `POST /admin/migrate` and `GET /admin/migrations` (`app/http/admin-controller.ts`, guarded by `MIGRATION_TOKEN`) run it, and the `studio-db` CLI (`scripts/studio-db.ts`) calls them. Until no migration is pending, the schema gate (`app/schema-gate.ts`) keeps user data closed: pages and RPCs answer 503 and MCP tools fail with `SchemaUpdatingError`.
- **Identity:** private Sites admit only signed-in callers, identified by `oai-authenticated-user-id`, the key for user-owned data. The platform owns the sign-in routes; Studio never implements them and authorizes every operation server-side.
- **Local development:** Vite+ with `@cloudflare/vite-plugin` (workerd with a local R2 bucket and D1 database) and `sites()` from [`@studio/sites-vite-plugin`](../../packages/sites-vite-plugin/README.md), which emulates ChatGPT sign-in; `npm run db -- migrate` migrates the local database. Unit tests run in Node with an in-memory bucket and an in-memory SQLite database.

## Browser response policy

The page CSP authorizes only same-origin assets, connections and forms, and nonce-bearing scripts and stylesheets. Component text serialization escapes prompts and hydration props, and no component renders raw HTML. Interactive components are marked with `clientEntry` and have no bootstrap side effects. Back/forward cache restoration starts from a fresh GET. The browser bundle never imports application services or storage adapters.

## Boundary validation and diagnostics

- Images are decoded completely and strictly before storage, so header dimensions alone never establish decodability; truncated, corrupt, animated or oversized images fail before attachment. Every upload is stored as an upright JPEG that keeps its ICC profile and drops EXIF, XMP and IPTC.
- HTTP failures are matched exhaustively by tag: authentication 401, cross-origin unsafe request 403, lookup 404, conflict 409, validation 400, upstream 502, unavailable storage 503, credential configuration 500.
- Defects are reported through `ErrorReporter` with a generated request id, the route and method and the allowlisted error class. Raw messages, stacks, URLs, payloads and credentials are excluded, and the safe 500 carries only the correlation id. Pure interruption is propagated, not reported as a defect.

## Verification

Behaviour is tested at the level where it lives. Domain rules and use cases are tested through the application harness at the facade, over the real repositories on an in-memory bucket and a migrated in-memory SQLite database, so they exercise production claim, tombstone and listing rules; `tests/app/d1-database.test.ts` runs the migrator and a batch on D1 in workerd. The Worker suites keep only routing, ownership and wire-contract cases. Tests use mocked providers and real image fixtures and never buy generations; `@effect/vitest` and `TestClock` verify interruption, deadlines and cleanup. `npm run check` runs formatting, lint, the type check, the build and every suite through Turborepo. Never hand-edit the build output in `dist/`.
