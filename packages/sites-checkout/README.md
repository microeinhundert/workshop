# @studio/sites-checkout

Prepares a checkout of the `apps/site/` subtree for ChatGPT Sites, written with Effect. ChatGPT Sites builds the subtree on its own, without the workspace packages in `packages/` or the root lockfile; the command copies what the Site needs into the checkout so `npm ci && npm run build` works there. It is one `effect/cli` command (`src/app/cli.ts`), run from the repository with its dependencies installed (Node.js 26 runs the TypeScript directly):

```sh
node packages/sites-checkout/src/app/cli.ts <checkout of the apps/site/ subtree>
```

The package carries the Turborepo tag `tooling`.

## What it does

1. Refuses a directory without `.openai/hosting.json`, which every checkout of the subtree carries.
2. Plans the vendored packages: the Site's own `@studio/*` dependencies and devDependencies, then the `@studio/*` runtime dependencies those bring along, breadth first. A vendored package keeps only its runtime dependencies, so only those are followed. A `@studio/*` dependency that is no package in `packages/` fails the preparation.
3. Copies each planned package's tracked and untracked, not ignored files (`git ls-files --cached --others --exclude-standard`, minus tracked files deleted from the working tree) into the checkout's `vendor/<directory>` (`vendor/ui`, `vendor/oxlint-config`, …), drops the copy's `devDependencies` and `scripts`, and points its `@studio/*` dependencies at `file:../<directory>`.
4. Points the Site's `@studio/*` dependencies at `file:vendor/<directory>` and writes `package-lock.json` with `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`.

Manifests keep every other field, their key order and npm's two-space indentation. Do not commit the prepared checkout back into `apps/site/`.

## Modules

- `src/app/cli/prepare-sites-checkout-command.ts`: `prepareSitesCheckoutCommand`, the `prepare-sites-checkout <checkout>` command, which locates the repository from its own module path.
- `src/features/checkout/lib/sites-checkout-preparation.ts`: `prepareSitesCheckout(repository, checkout)`, the steps above, printing one line per vendored package and one when done.
- `src/features/vendoring/model/vendoring-plan.ts`: the pure part: `planVendoring` (a `Result` of the `VendoredPackage`s or a `PreparationFailed`), `preparedSiteManifest` and `vendoredManifest`.
- `src/features/checkout/api/workspace-packages.ts`: `readWorkspacePackages(repository)`, every package in `packages/` by name.
- `src/features/checkout/api/package-copy.ts`: `copyPackage(source, target)`; `src/shared/api/package-manifest.ts`: `readManifest` and `writeManifest`, a manifest as its JSON and the fields the plan reads.
- `src/shared/api/tool-run.ts`: `runTool`, which runs `git` or `npm` to its end and fails with what it printed; `src/shared/model/preparation-failed.ts`: `PreparationFailed`, which exposes its message as `[CliError.userMessage]`, so `Command.run` prints it once to standard error.

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`, and its `tests/` mirror its `src/`, which the Site's `tests/tooling/test-layout.test.ts` checks. `src/app/cli.ts` is the only entry point; it starts the runtime and has no tests of its own. `tests/helpers/fake-workspace.ts` builds a temporary Git repository with three packages and a temporary checkout; the preparation suite runs `npm` on it, which needs no network since every dependency is a local file.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm run typecheck    # the Effect-patched tsc on every tsconfig*.json project
npm test             # every suite
```
