# Studio architecture

The composition domain and application use cases are independent of HTTP, MCP,
BFL and Cloudflare. The composition root wires adapters into explicit ports.

## Effect runtime

The runtime uses Effect 4.1.4 and strict TypeScript 7. Application services are
`Context.Service` values constructed with `Layer.effect`; `studioLayer` checks the
complete per-user dependency graph at compile time. Ports return typed Effects,
and use cases use `Effect.fn` and `Effect.gen`. Pure fallible domain operations
return `Result`, lifted with `Effect.fromResult` at the application boundary.
Expected errors are tagged unions; defects remain distinct from typed failures.

First-party `effect/http` provides MCP/JSON/file routing, Fetch clients, response streams and
Schema body decoding. `Schema` owns MCP input contracts, persisted record decoding
and shared browser response models. `Result` represents pure validation and
recoverable per-item polling outcomes. No asynchronous legacy application is
wrapped behind a Promise facade.

Effects run only at the native Worker/DOM entry points. The foreign image codec
requires Promise callbacks, so that adapter has an explicit bridge. Its
per-isolate `Semaphore` owns codec concurrency until work finishes. A request's
claim and finalization are masked against interruption. The provider operation
is interruptible and bounded to 30 seconds, including response decoding. Timeout
or interruption persists `Unknown` before cancellation is honored; paid requests
are never retried. Submission metadata is patched against the latest draft using
ETag-conditional writes, preserving concurrent prompt/reference/resolution edits.

Remix owns page routing, server rendering, component lifetimes and native forms.
Hydrated components use closure state and `handle.update()`. Component abort signals
own Effect polling fibers; Remix owns frame requests. Pagehide disposes the runtime
and back/forward cache restoration performs a safe fresh GET. Bounded HTTP
response streams release on success, failure, timeout and interruption. Native R2
result streams remain usable by the HTTP response and original download route.

## Dependency boundaries

- Domain imports Effect, domain modules and platform-neutral shared utilities.
- Application imports Effect, domain types and application contracts, never adapters.
- Inbound adapters own HTTP/MCP parsing, authorization, CSRF and serialization.
- Outbound adapters own R2 paths, encryption, external requests and provider limits.
- Browser modules import browser modules under `worker/ui/` and platform-neutral shared utilities.

`tests/architecture.test.mjs` checks the actual bundled dependency graph, including
browser entry points and nested adapter modules. It rejects direct infrastructure access in inner layers, dependencies between inbound and outbound adapters, and circular production imports.

## Source map

| Area                 | Source                                                                      | Responsibility                                                                 |
| -------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Composition root     | `worker/core.ts`                                                            | Dependency injection and Worker entry point                                    |
| Domain               | `worker/domain/`                                                            | Draft and generation state, reference ordering, image invariants, layout rules |
| Application facade   | `application/composition-service.ts`                                        | Stable entry point for the existing tool operations                            |
| Draft use cases      | `application/draft-service.ts`                                              | Draft revisions, reference uploads and follow-up branching                     |
| Generation use cases | `application/generation-service.ts`                                         | Submission, history, deletion and status checks                                |
| Result use cases     | `application/result-service.ts`                                             | Original downloads, chunk recovery and URL recovery                            |
| Preview use cases    | `application/preview-service.ts`                                            | Derived-image policy, caching and deletion-race cleanup                        |
| Record access        | `application/record-access.ts`                                              | Shared draft ownership and visible-generation read guards                      |
| Connection use cases | `application/connection-service.ts`                                         | Credential validation, verification, saving and removal                        |
| Polling              | `application/generation-polling.ts`, `polling-policy.ts`                    | Bounded wait coordination and shared timing limits                             |
| Ports                | `application/ports.ts`                                                      | Repository, asset, credential, generator and clock contracts                   |
| HTTP                 | `adapters/inbound/http.ts`, `responses.ts`, `frontend.tsx`                  | Routing, response policy and page presentation                                 |
| MCP                  | `adapters/inbound/mcp.ts`, `mcp-responses.ts`                               | Protocol dispatch, native result blocks and safe diagnostics                   |
| Tools                | `adapters/inbound/tool-contracts.ts`, `tool-router.ts`, `tool-presenter.ts` | Schemas, application dispatch and wire DTOs                                    |
| Storage              | `adapters/outbound/r2-storage.ts`, `adapters/outbound/r2/`                  | User-scoped repositories and existing storage layouts                          |
| Credentials          | `adapters/outbound/credential-vault.ts`                                     | Compatible per-user encrypted API keys                                         |
| Providers            | `adapters/outbound/bfl-generator.ts`, `chat-image-source.ts`                | BFL access and bounded native attachment downloads                             |
| Browser              | `worker/ui/*.tsx`, `worker/ui/routes.ts`                                    | Remix components, typed URLs and styles                                        |
| Build                | `scripts/build.mjs`, `scripts/lib/compile-frontend.mjs`                     | Self-contained pages and Worker deployment bundle                              |

Application and adapter paths in the table are relative to `worker/`.

## State ownership and validation

`Composition` owns role attachment, revisions and follow-up branching. `Generation`
owns lifecycle transitions, input snapshots and history/gallery summaries. Their
records are private, deeply frozen snapshots. Commands replace the owned snapshot; all revision fields must validate before committing any change. Persistence and public summaries receive defensive copies, including nested history boxes and ancestry. Gallery summaries
read only the required primitive fields instead of copying full input snapshots.
`shared/snapshot.ts` centralizes defensive cloning/freezing for JSON-like records; binary streams and uploaded bytes stay at their resource/transport boundaries rather than passing through this helper.
`GenerationRef` groups validated draft/request IDs; `ReferenceImages` is an immutable collection that fixes scene
and person ordering; `ImageUpload` owns upload bytes and dimensions. Replacement
regions own the measured box instructions appended to a caption.

Named guard helpers live with their layer. Custom application-owned errors extend
`Data.TaggedError`; attachment errors retain their diagnostic codes, stage, HTTP status
and retry guidance. Remix actions render typed failures in private HTML. The browser
Effect boundary uses `ViewRequestError` for safe frame/network failures.

## Generation, deletion and recovery

Submission claims a request ID before calling BFL. Repeated requests reuse that job,
including after an uncertain outcome. Provider requests retain the saved resolution (2k by default) and automatic aspect ratio and
`grounding:false`. Status polling never enters the paid submission path.

The polling coordinator receives a status-check callback and clock/sleep port. It
recomputes the remaining budget after each timer and uses integer provider timeouts.
Waits are awaited and bounded; they are not detached background work. Pending
responses stay compact, and completion returns the existing stored-result DTO.

Gallery listing reads user-scoped job pages directly, independent of the limited
draft listing. Deletion writes a minimal tombstone before removing result bytes,
purges prompt/provider metadata and reserves the paid request ID. Conditional ETag
writes prevent an in-flight poll from replacing a tombstone; late downloads are
purged. A failed purge can be retried. Legacy request-only files are retained only
when another live generation still references them. Drafts, uploaded references and
existing follow-up drafts remain independent of the deleted result.

Result access checks ownership before returning private streamed bytes or viewer
HTML. Existing R2 paths, encrypted keys and legacy result fallback remain supported.
Large files use private links or bounded chunk recovery. Follow-up drafts copy the selected version’s saved prompt, choices and layout,
retaining the original uploaded scene, identity and optional reference snapshots. The generated output
is never used as an input. Submission requires a saved complete revised prompt;
historical generated-base ancestry is resolved back to its original references.

## Browser build and response policy

Remix 3.2.0 components under `worker/ui/` replace HTML templates and imperative
controllers. The shared route map names page, action and asset URLs. The inbound
frontend controller loads saved data through the per-user Effect layer, then
streams component SSR with `renderToStream` and first-party `createHtmlResponse`.
The latter ensures standards-mode DOCTYPE while retaining streaming.

Server rendering supplies the gallery page, connection status, result prompt and
group progress before hydration. Native actions perform authorized connection and
deletion work and redirect to a safe GET. Cursor pagination uses normal URLs;
Remix navigation revalidates server-owned state. The group component polls through
its POST action and `handle.frame.reload`, never through a submission operation.

`clientEntry` marks interactive components. Separate minified ESM boot and component
entries share content-hashed runtime chunks. The boot module dynamically imports
the exact same-origin component URL requested by Remix, including its version,
and validates the requested export. Components have no bootstrap side effects.
All modules are served by the same Worker at versioned/content-hashed URLs; no Node filesystem compiler runs in
production. Source styles are selected per page and emitted with the same fresh
nonce as the boot script and generated hydration resources. CSP authorizes only
same-origin assets, connections, forms and nonce-bearing script/style elements.
Nonce headers are retained through frame responses. Component text serialization
escapes prompts and hydration props; only trusted build-time CSS uses `unsafeHTML`.

`on`/`ref` mixins own browser behavior and dialog focus. Signal-bound Effects adapt
foreign frame/update promises and polling timers. Runtime disposal on pagehide
cancels frame work and component fibers; BFcache restoration starts from a fresh
GET. Original downloads and optimized previews remain on their existing private
routes. The browser bundle never imports application services or storage adapters.

## Verification

`npm test` builds first, then runs domain/application, HTTP/MCP, provider, storage,
browser-client, dependency-boundary and deployment-artifact checks. Tests use
isolated mocked providers and real image fixtures without buying generations.
`npm run typecheck` checks strict contracts and unused declarations.
`npm run test:effects` uses first-party `@effect/vitest` and `TestClock` to verify
interruption, deadlines, transport cleanup and paid-submission persistence.
`npm run format:check` checks source formatting. Browser checks exercise the compiled
pages; editing a browser module requires rebuilding before preview. Never hand-edit
`worker/index.js` or deployed build output.

Optional named references live in the composition and generation input snapshots.
The reference collection defines deterministic provider ordering and a public
reference_map. Scene/identity remain first; additional images use saved insertion
order. Domain guards validate keys, purposes, capacity, aggregate bytes and prompt
reference tags; layout validation accepts only attached image sources. The draft
use case authorizes before downloading and validates the reference budget before
storage writes. Generation resolves all stored assets before its idempotency claim,
so missing or excessive inputs cannot reserve or submit a paid job. Provider image
encoding is sequential, using the same ordered collection as prompt assembly.

`PreviewService` owns private preview selection and variant caching, separately
from original download delivery. The outbound image-preview renderer adapts a
bounded range-readable source to the pure-JavaScript codec library. It inspects
orientation-aware dimensions, crops/resizes without enlargement and emits small
JPEG or alpha-preserving PNG variants. Policy/URL helpers are shared by HTTP
views and the browser gallery so the same allowlisted widths drive srcset.
Private R2 variants are scoped by user, draft and generation; all versions are
purged on deletion, including cache writes that finish after a deletion marker.
The HTTP adapter revalidates authorization before conditional preview responses.
Original files are never overwritten or re-encoded for downloads.

R2 adapters each own one repository/store concern. `UserStorage` alone accesses the raw bucket and user-key prefix; repositories use scoped blob/metadata/JSON operations and prefix removal instead of reaching through to a bucket. Existing object keys, legacy fallback, conditional claims and deletion tombstones stay compatible. No new persistence schema or migration is introduced.

## Bulk generations

`BulkGeneration` owns immutable group membership and a complete frozen draft snapshot. `BulkService` coordinates up to three new child submissions or existing-job status checks per call. Each child uses the same existing conditional claim, provider adapter, result storage and deletion protection as single generation. A group request requires a user-supplied count from 1 to 50. Repeating its ID resumes only unclaimed slots; changing its count is rejected. Uncertain/failed children are never resubmitted automatically.

Group records use the existing user/draft `jobs/` namespace with `kind: bulk`. Members retain `batch_id` and `batch_index`; repository pages filter members and project the group as one library/history entry. The group caches only its latest progress projection for listings, avoiding a fan-out over every member of every group. Detail/status reads compute current member state. Sparse pages preserve cursors. Existing single records and result paths stay compatible.

`compose_generate_bulk` submits bounded work and returns `submission_remaining`. Only repeating that paid operation with the same IDs and count starts the remaining slots. `compose_bulk_status` reads saved state; `compose_poll_bulk` polls existing jobs using a rotating cursor and never starts queued items. The group page uses these read/poll operations for automatic progress updates, with optimized responsive previews and individual original downloads. Leaving the page disposes Remix, interrupting polling and frame requests; browser back/forward restoration requests fresh saved state. No hidden server background process or automatic re-submission is implied.

Group deletion first tombstones the group, then deletes/tombstones every member, including unsubmitted slots. The retained group marker contains membership IDs for purge retries but no saved prompt or references. Individual member deletion preserves the group and updates its progress/cover. Conditional writes prevent late polling/preview work from resurrecting deleted data. Shared deletion-dialog markup/controller serves both library and group pages.

## Boundary validation and diagnostics

Uploads retain their original bytes. Bounded JPEG/PNG decoders validate metadata
and consume every pixel block before storage; a shared per-isolate permit bounds
concurrent codec work. Truncated, corrupt, animated or oversized images fail before
attachment. Header dimensions alone never establish decodability.

HTTP errors are exhaustively matched by tag: authentication 401, ownership/resource
lookup 404, conflict/state/connection 409, validation 400, upstream 502, unavailable
storage/previews 503 and credential configuration 500. Native form error pages
preserve the same classification. MCP retains its protocol-level failure format.
Defects log a generated request ID, fixed route category, cause kind, allowlisted
error class and sanitized application source coordinates. Raw messages, stacks,
URLs, payloads and credentials are excluded. The safe 500 includes the correlation
ID. Pure interruption is propagated rather than reported as a defect.
