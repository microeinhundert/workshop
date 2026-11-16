# Hexagonal architecture

The composition domain and application use cases run independently of HTTP,
MCP, BFL and Cloudflare. The composition root wires concrete adapters into
explicit outbound port contracts.

## Dependency rules

- Domain modules import only domain modules or platform-neutral shared utilities.
- Application modules import domain types and application contracts, never adapters.
- Inbound adapters translate HTTP/MCP requests into application calls and serialize
  results. Authorization, CSRF, base64 encoding and download URLs stay here.
- Outbound adapters implement storage, credential encryption and BFL access.
  R2 paths, legacy storage lookup, HTTP redirects and provider timeouts stay here.
- `worker/core.js` composes the application. Tests can inject deterministic IDs,
  a clock or an alternative generator without modifying use cases.

`tests/architecture.test.mjs` checks actual bundled module dependencies and
rejects outward imports and direct infrastructure access in the inner layers.

## Source map

| Layer            | Files                                           | Responsibility                                                              |
| ---------------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| Composition root | `worker/core.js`                                | Dependency injection and Worker entrypoint                                  |
| Domain           | `worker/domain/composition.js`                  | Composition state, reference roles, revisions and follow-up branching       |
| Domain           | `worker/domain/generation.js`                   | Generation lifecycle, input snapshots and history summaries                 |
| Domain           | `worker/domain/identity.js`                     | Valid identifiers and immutable `GenerationRef`                             |
| Domain           | `worker/domain/layout.js`                       | Replacement layout validation and affirmative prompt construction           |
| Domain           | `worker/domain/image.js`                        | Upload invariants, dimensions and image reference metadata                  |
| Application      | `worker/application/composition-service.js`     | Orchestration of composition, generation, recovery and credential use cases |
| Ports            | `worker/application/ports.js`                   | Repository, asset, credential, generator, clock and identifier contracts    |
| Inbound          | `worker/adapters/inbound/http.js`               | HTTP routing, authenticated user scope, CSRF and streamed downloads         |
| Inbound          | `worker/adapters/inbound/mcp.js`                | MCP protocol and bounded tool response presentation                         |
| Inbound          | `worker/adapters/inbound/tool-router.js`        | Wire arguments, application dispatch and binary serialization               |
| Inbound          | `worker/adapters/inbound/tool-contracts.js`     | Public tool schemas                                                         |
| Outbound         | `worker/adapters/outbound/r2-storage.js`        | Scoped repositories and asset storage, including existing storage layouts   |
| Outbound         | `worker/adapters/outbound/credential-vault.js`  | Per-user encrypted API keys, compatible with existing saved credentials     |
| Outbound         | `worker/adapters/outbound/bfl-generator.js`     | BFL submission, polling, verification and image download                    |
| Outbound         | `worker/adapters/outbound/chat-image-source.js` | Bounded download of native ChatGPT image attachments                        |

## Ownership and recurring data

`Composition` owns changes to a draft rather than letting transports edit its
record. `Generation` owns lifecycle transitions, reference snapshots and history
presentation. Their records are private; persistence gets defensive snapshots.
`ReplacementLayout` and its regions own prompt instructions for the changed
regions. No preservation boxes or preservation paragraphs are added.

`GenerationRef` groups draft/request identifiers throughout application and storage
operations. `ReferenceImages` groups the scene/person pair and fixes role ordering.
`ImageUpload` groups bytes, MIME, dimensions and reference creation. The scoped
storage adapter owns user-specific paths; user IDs and path prefixes are not
passed repeatedly through the application.

Boundary adapters necessarily inspect external DTOs, schemas, provider responses
and storage metadata. Business decisions and record mutations do not live there.

## Compatibility and verification

Existing tool names and argument schemas, encrypted keys, user scoping, R2 paths,
legacy result fallback, fixed 2k/auto output, idempotent submission and generation
lineage are retained. Polling remains small; large files use private streamed
links or bounded recovery chunks. A follow-up branches from the selected output.

Run `npm test` for the architectural dependency check, infrastructure-independent
application tests and HTTP/MCP/BFL/storage regression suite. `npm run build` bundles
the source using esbuild without minification. Production needs no Node packages;
Prettier and esbuild are development dependencies only.

Validation checks live in named guard helpers within their owning layer. Domain guards enforce identifiers, image rules, layouts, and composition state; application guards enforce resource availability and connection prerequisites; adapter guards enforce authentication, request origin, and provider/file-download boundaries. Custom errors extend `StudioError`, with separate validation, reference, generation-state, lookup, connection, result, provider, credential, attachment, and transport failures. Error messages and HTTP/MCP response contracts remain stable; attachment errors retain their diagnostic codes, stages, and retry guidance. The setup page uses its own `ConnectionError` and response guard.

Generation listing reads user-scoped job records directly, rather than joining the
limited draft listing. Deletion writes a minimal tombstone before removing stored
result bytes. R2 job saves use ETag conditional writes and refuse to replace a
Deleted record with a live job. If an in-flight poll loses this race, the application
purges its late result download. Tombstones are omitted from history and gallery
pages but still reserve paid request IDs. Drafts and their reference assets remain
independent of generation-result deletion.

Bounded completion polling is an application use case with an injected clock/sleep
port. The hosted adapter provides awaited timers; tests provide a deterministic
clock. Existing single-check calls remain compatible. The use case returns only
compact state and continuation hints while pending, then the existing stored
result descriptor at completion. It never reaches the paid submission path.

`application/generation-polling.js` coordinates bounded polling independently of
composition, submission and storage. `application/polling-policy.js` supplies the
shared timing limits used by both validation and the MCP schema. Polling recomputes
its remaining budget after each awaited timer and rounds provider timeouts to valid
integer milliseconds.

The HTTP adapter delegates JSON/HTML/image response headers and error mapping to
`adapters/inbound/responses.js`, and page template presentation to `views.js`.
Generation records expose a lightweight gallery summary without copying their full
input snapshots; the R2 repository shares one pagination/filtering path for gallery
and per-draft history.
