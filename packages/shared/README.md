# @studio/shared

What no single slice of the Site owns, as its own package: the lowest layer of the Site's architecture, bundled into the Worker. The package carries the Turborepo tag `library`.

Modules are imported by path with their extension: `@studio/shared/<folder>/<module>.ts`.

| Folder     | Role         | What it holds                                                                                                                                                                                                                        |
| ---------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `model/`   | domain       | Identity (`identifiers.ts`), the failure catalog (`studio-failures.ts`, `failure-fields.ts`, `attachment-errors.ts`, `bfl-errors.ts`), call failures, the domain event bus contract, the result store port, image and asset schemas. |
| `lib/`     | kernel       | Small Effect helpers every layer may use: `domain`, `io`, the domain event bus, call metrics, preview image URLs, the credential encryption key.                                                                                     |
| `api/`     | outbound     | The storage and HTTP adapters every slice builds on: the `ObjectBucket` port and `UserStorage` over R2, bounded downloads, byte streams, the outbound HTTP client, the codec permit.                                                 |
| `routes/`  | presentation | `studioRoutes`, the typed route map of every Site URL.                                                                                                                                                                               |
| `testing/` | test support | The R2 bucket doubles other packages' tests use: `MemoryBucket` (`memory-bucket.ts`), `scriptedBucket` (`scripted-bucket.ts`), stored-object readers (`bucket.ts`) and write hooks (`put-hooks.ts`).                                 |

`src/` targets the Workers runtime like the Site's `src/` (`tsconfig.app.json` extends `@studio/typescript-config/worker.json`); `src/testing/`, `tests/` and `tooling/` run in Node (`tsconfig.node.json`).

## Architecture

`tooling/architecture.ts` declares the package's architecture (`SHARED_ARCHITECTURE`): the layers `src/model` → `src/lib` → `src/api`, and `src/routes` on its own, with the role rules above. Its rule `shared/hexagonal-architecture` (`tooling/lint/shared-plugin.ts`, built with [`@studio/architecture-lint`](../architecture-lint/README.md)) enforces it; `testing/` is outside it. The Site gives this package's modules their roles in its own architecture (`PACKAGE_ROLES` in `apps/site/tooling/architecture.ts`).

## Development

The package follows the Site's code rules (`apps/site/AGENTS.md`, `apps/site/CONVENTIONS.md`). Tests mirror `src/` in `tests/`, which the Site's `tests/tooling/test-layout.test.ts` checks; the lint preset treats `src/testing/` as test code.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the architecture rule, the Effect language service and the type check
npm test             # every suite
```
