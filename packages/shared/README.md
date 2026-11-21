# @studio/shared

The Studio code that the UI kit ([`@studio/ui`](../ui/README.md)) shares with the Site, as its own package so the UI kit can import it without importing the Site. It sits below every layer of the Site's architecture and is bundled into the Worker and the browser bundle. The package carries the Turborepo tag `library`.

Modules are imported by path with their extension: `@studio/shared/<folder>/<module>.ts`.

| Folder    | Role         | What it holds                                                                                                                                                                                                                           |
| --------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model/`  | domain       | The failure catalog (`studio-failures.ts`, `failure-fields.ts`, `attachment-errors.ts`, `bfl-errors.ts`), how a page shows a failed call (`call-failure.ts`, `page-notice.ts`) and the progress of a mutation (`mutation-progress.ts`). |
| `lib/`    | kernel       | Preview image URLs (`preview-images.ts`).                                                                                                                                                                                               |
| `routes/` | presentation | `studioRoutes`, the typed route map of every Site URL.                                                                                                                                                                                  |

Everything else the Site's slices share, such as identity, image and asset schemas, the storage and HTTP adapters, the domain event bus and call metrics, lives in the Site's `src/shared/`. A module belongs here only when `@studio/ui` imports it.

`src/` targets the Workers runtime like the Site's `src/` (`tsconfig.app.json` extends `@studio/typescript-config/worker.json`); `tests/` and `tooling/` run in Node (`tsconfig.node.json`).

## Architecture

`tooling/architecture.ts` declares the package's architecture (`SHARED_ARCHITECTURE`): the layers `src/model` → `src/lib`, and `src/routes` on its own, with the role rules above. Its rule `shared/hexagonal-architecture` (`tooling/lint/shared-plugin.ts`, built with [`@studio/architecture-lint`](../architecture-lint/README.md)) enforces it. The Site gives this package's modules their roles in its own architecture (`PACKAGE_ROLES` in `apps/site/tooling/architecture.ts`).

## Development

The package follows the Site's code rules (`apps/site/AGENTS.md`, `apps/site/CONVENTIONS.md`). Tests mirror `src/` in `tests/`, which the Site's `tests/tooling/test-layout.test.ts` checks.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the architecture rule, the Effect language service and the type check
npm test             # every suite
```
