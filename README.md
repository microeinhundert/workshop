# FLUX Person Compose Studio

FLUX Person Compose Studio composes a person into a scene with BFL's FLUX 3 Image model, driven conversationally from ChatGPT. It consists of two deliverables that are released separately:

| Directory                      | Deliverable           | What it is                                                                                                                                                                     |
| ------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`apps/site/`](apps/site/)     | ChatGPT Site (Studio) | A Cloudflare Worker hosted by ChatGPT Sites: the private web pages (connection, gallery, groups, results), the BFL integration, R2 storage, and the MCP server at `POST /mcp`. |
| [`apps/plugin/`](apps/plugin/) | ChatGPT plugin        | The app-backed plugin that ChatGPT uses in conversation: a manifest, the reference to the Site's app, and the `flux-person-compose-studio` skill that guides the workflow.     |

The rest of the repository is development tooling that is never published: [`apps/browser-tests/`](apps/browser-tests/), a CLI that runs the Site locally against a fake BFL (see its [README](apps/browser-tests/README.md)), and the workspace packages in [`packages/`](packages/) (see [Development](#development)). Two of those, `@studio/shared` and `@studio/ui`, are code of the Site that lives in its own package; they reach users only bundled into the Site's Worker.

## How the two parts fit together

- The Site declares the `mcp` capability in [`apps/site/.openai/hosting.json`](apps/site/.openai/hosting.json). When the Site is published, ChatGPT Sites creates a private **app** for its MCP server (`asdk_app_sites_b692168177b881918f6176d47a06e9e5`) and a canonical private **plugin** for its owner, and refreshes the plugin's tools from `/mcp` on every publish.
- The plugin is app-backed: its tools, app identity and connection come from the Site. The plugin's own authored content is its skill ([`apps/plugin/skills/flux-person-compose-studio/`](apps/plugin/skills/flux-person-compose-studio/)), which tells ChatGPT how to run a composition with the `compose_*` tools. [`apps/plugin/.app.json`](apps/plugin/.app.json) binds the plugin to the Site's app.
- Behavior changes to tools, pages or storage belong in `apps/site/`. Changes to conversational guidance belong in `apps/plugin/`.

Development rules for the Site are in [`apps/site/AGENTS.md`](apps/site/AGENTS.md), [`apps/site/CONVENTIONS.md`](apps/site/CONVENTIONS.md) and [`apps/site/ARCHITECTURE.md`](apps/site/ARCHITECTURE.md); local development is described in [`apps/site/README.md`](apps/site/README.md).

## Development

The repository is one npm workspace (root [`package.json`](package.json), one `package-lock.json`, Node.js pinned by [`.node-version`](.node-version), Node.js 26 and npm 11 enforced by `devEngines`) with the packages in `apps/` and `packages/`:

| Package                                                     | Name                        | Role                                                                                                                                                                          |
| ----------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`apps/site/`](apps/site/)                                  | `@studio/site`              | The Site.                                                                                                                                                                     |
| [`apps/plugin/`](apps/plugin/)                              | `@studio/plugin`            | The plugin. Its `lint` task is [`scripts/validate.sh`](apps/plugin/scripts/validate.sh); `package.json`, `turbo.json` and `scripts/` are workspace tooling, left out of the released plugin. |
| [`apps/browser-tests/`](apps/browser-tests/)                | `@studio/browser-tests`     | The browser-testing CLI.                                                                                                                                                      |
| [`packages/shared/`](packages/shared/)                      | `@studio/shared`            | What no single slice of the Site owns: identity, the failure catalog, image and asset schemas, storage and HTTP adapters, the domain event bus, call metrics and the route map; plus the R2 bucket doubles in `testing/` (see its [README](packages/shared/README.md)). |
| [`packages/ui/`](packages/ui/)                              | `@studio/ui`                | The Site's Effect binding for Remix components and its design system (see its [README](packages/ui/README.md)).                                                             |
| [`packages/test-kit/`](packages/test-kit/)                  | `@studio/test-kit`          | Test support that knows nothing of the Site: scripted operations, fetch and HTTP client stubs, console, metric and log helpers, PNG fixtures, component interaction (see its [README](packages/test-kit/README.md)). |
| [`packages/vite-plugins/`](packages/vite-plugins/)          | `@studio/vite-plugins`      | CSS module scoping and typings, and the browser bundle embedded into the Worker (see its [README](packages/vite-plugins/README.md)).                                          |
| [`packages/sites-vite-plugin/`](packages/sites-vite-plugin/) | `@studio/sites-vite-plugin` | The official ChatGPT Sites Vite plugin, vendored verbatim (see its [README](packages/sites-vite-plugin/README.md)).                                                          |
| [`packages/architecture-lint/`](packages/architecture-lint/) | `@studio/architecture-lint` | The hexagonal-architecture Oxlint rule each package applies to its own declared architecture (see its [README](packages/architecture-lint/README.md)).                        |
| [`packages/typescript-config/`](packages/typescript-config/) | `@studio/typescript-config` | The shared TypeScript configurations every TypeScript package extends.                                                                                                       |
| [`packages/oxlint-config/`](packages/oxlint-config/)        | `@studio/oxlint-config`     | The Studio's house lint rules (the `studio` Oxlint plugin) and the shared Oxlint preset every TypeScript package lints with (see its [README](packages/oxlint-config/README.md)). |

[Turborepo](https://turborepo.dev) runs their tasks in dependency order, in parallel, and caches every result:

```sh
npm ci                # install every package; patches TypeScript for Effect and generates the CSS-module typings
npm run check         # format check, lint and type check (the plugin's lint validates it), build, every test suite, then package boundaries
npm run build         # build the Site into apps/site/dist
npm run watch         # rerun format check, lint and tests for the files you change
npm run dev           # the Site's dev server
npm run fmt           # format every package
```

[`turbo.json`](turbo.json) defines the tasks; each package's `turbo.json` (for example [`apps/site/turbo.json`](apps/site/turbo.json)) adds its tag and its own tasks. In short:

- **Caching.** A task whose inputs, dependencies and environment did not change replays its logs and restores its outputs (`apps/site/dist/`, the CSS-module typings) from `.turbo/cache`; `inputs` leave out Markdown, agent files and, for the build, the tests, so editing them reruns nothing that does not read them. Entries unused for 14 days, or beyond 2 GB, are evicted. Git worktrees of this repository share the main checkout's cache. Environment variables are filtered strictly: a task sees only those `turbo.json` lists.
- **Task graph.** The Site's `lint`, `build` and `test` run after its `css:types`, and so do `@studio/ui`'s `lint` and `test`; every `css:types` runs after those of the package's workspace dependencies (`^css:types`), so the Site's type check sees the UI kit's typings. The Site's `test` runs after `build`. The browser tests package depends on the Site, so its `lint` and `test` wait for the Site's `css:types` and rerun when any Site file changes (the `transit` task); every TypeScript package's `lint` and `test` likewise rerun when `@studio/oxlint-config` or `@studio/typescript-config` changes. The plugin's validation is the `lint` task of `@studio/plugin`, cached like any other.
- **Boundaries.** `turbo boundaries` fails when a package imports a file outside itself or an undeclared package; the browser tests package reaches the Site through the Site's `exports`. The Site and the plugin carry the tag `app`, the browser tests package `tooling`; in `packages/`, the code the Site runs or tests with (`@studio/shared`, `@studio/ui`, `@studio/test-kit`) carries `library` and the build and lint configuration (the other packages) `config`. An `app` package may not depend on a `tooling` one, a `library` package on an `app` or `tooling` one, and a `config` package on any of the three.
- **TypeScript.** Each package has its own `tsconfig` files extending `@studio/typescript-config` (`base.json`, `worker.json` without Node types, `node.json` with them); there is no root `tsconfig.json`. Packages import their own modules through Node subpath imports (`#src/*`, `#tests/*`) instead of `paths`, so a package's imports resolve the same wherever another package type-checks them. A change to the shared configurations reruns every dependent `lint` and `build` (`^transit`).
- **Single packages.** Inside a package's directory, `npx turbo run <task>` runs only that package's tasks (and what they depend on), as does `npm run check` in `apps/site/` and `apps/browser-tests/`; from the root, `--filter=<package name>` (for example `--filter=@studio/site`) selects packages. `npx turbo run <tasks> --affected` runs only the tasks whose inputs differ from `main`; `--dry` and `--summarize` show what would run and why a task missed the cache.

## Installing into ChatGPT

Requirements: a ChatGPT plan with Sites enabled (on Enterprise, an admin must enable Sites and plugins), and the Sites and Plugin Creator plugins available in ChatGPT or Codex. A BFL API key is needed to generate images.

### 1. Publish the Site

1. Open this repository in Codex or ChatGPT and ask: _"Publish the Site in `apps/site/` with Sites."_ The Sites workflow builds `apps/site/` with its `build` script, packages `dist/`, saves a version and deploys it.
   - `apps/site/.openai/hosting.json` links the existing Site through `project_id`. To install a separate copy, remove `project_id` first; Sites then registers a new private Site and writes its new ID.
   - Sites keeps its own source repository for each Site. When publishing manually, give the Sites workflow the `apps/site/` subtree as the project root, for example via `git subtree split --prefix=apps/site -b site-release` and a checkout of that branch.
   - The `apps/site/` subtree depends on things the workspace keeps outside it: the workspace packages in `packages/` and the root lockfile. Before publishing, run [`scripts/prepare-sites-checkout.sh`](scripts/prepare-sites-checkout.sh) `<checkout of the subtree>`: it copies every `@studio/*` package the Site depends on, and every `@studio/*` runtime dependency of those (`@studio/ui` brings `@studio/shared`), into the checkout's `vendor/<directory>` (`vendor/shared`, `vendor/ui`, `vendor/oxlint-config`, …), removes the copies' `devDependencies` and `scripts`, points the Site's dependency at `file:vendor/<directory>` and a copy's `@studio/*` dependency at `file:../<directory>`, and writes `package-lock.json` (the Site pins every direct dependency exactly; transitive dependencies resolve to their newest matching releases). Do not commit these changes back into `apps/site/`. CI's `Sites checkout` job builds a checkout prepared this way on every change.
2. In the Site's **Settings**, add the hosted secret `CREDENTIAL_ENCRYPTION_KEY`: 32 hexadecimal characters (AES-128) or 64 hexadecimal characters (AES-256), for example generated with `openssl rand -hex 32`. Never commit it or put it into `hosting.json`.
3. Open the published Site's `/connect` page and enter your BFL API key. The key is verified with BFL and stored encrypted per user; it is never typed into chat.

### 2. Install the plugin

1. Publishing the Site with the `mcp` capability creates the plugin automatically. In ChatGPT open **Plugins → Personal → Created by you**, select **FLUX Person Compose Studio** and choose **Install** or **Connect**. The tools may already be connected; start a new chat if they do not appear yet.
2. Add the skill from `apps/plugin/`: ask Plugin Creator, _"Update my FLUX Person Compose Studio plugin with the skills in `apps/plugin/`."_ Plugin Creator updates the existing app-backed plugin in place: it keeps the plugin and app IDs, the connection and the presentation, replaces the skill files, and bumps the version in `apps/plugin/plugin.json` and `apps/plugin/.codex-plugin/plugin.json`. Do not create a second plugin for the Site.
3. Verify in a new chat, for example: _"Start a new person composition with FLUX Person Compose Studio."_ ChatGPT should call `compose_status` and guide you through uploading a scene and a person photo.

To install the plugin for a separate copy of the Site, publish that Site first, then update the plugin Sites created for it in the same way; replace the app ID in `apps/plugin/.app.json` and the plugin `name` with the values Plugin Creator reports for the new plugin.

## Updating

| Change                          | Where                                       | Release                                                       |
| ------------------------------- | ------------------------------------------- | ------------------------------------------------------------- |
| Pages, tools, storage, BFL flow | `apps/site/`                                     | Publish the Site; Sites refreshes the plugin's tool list.     |
| Conversational workflow         | `apps/plugin/skills/flux-person-compose-studio/` | Update the plugin through Plugin Creator; bump its version.   |
| Plugin name, icon, description  | Owned by the Site's app                     | Not editable in the app-backed plugin; change the Site's app. |

## CI/CD

GitHub Actions workflows live in [`.github/workflows/`](.github/workflows/):

| Workflow                                    | Trigger                                  | What it does                                                                                                                                                                              |
| ------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`ci.yml`](.github/workflows/ci.yml)        | Pull requests, pushes to `main`, merge queue | Tasks: `npm ci`, then Turborepo runs the format check, lint and type check (including the plugin validation) and build of every package, then every test suite one package at a time (`--concurrency=1`; the Site's suites and the browser tests together exhaust the runner's memory), then the Site's build (`--filter=@studio/site`) and `turbo boundaries`; uploads the built Site and Turborepo's run summary. Pull requests run only the tasks their changes affect (`--affected`). Turborepo's cache travels between runs through the Actions cache (saved even when a task fails), so unchanged tasks replay instead of running. Sites checkout: exports `apps/site/` (`git archive HEAD:apps/site`), prepares it with `scripts/prepare-sites-checkout.sh` and builds it on its own with `npm ci` and `npm run build`, as ChatGPT Sites does. Workflows: `actionlint`. The `CI` job aggregates them; make it the required status check. |
| [`release.yml`](.github/workflows/release.yml) | Tags like `v1.2.0`                       | Runs CI, requires the tag to be on `main`, restores that run's Turborepo cache to build the Site, then publishes a GitHub release with the built Site Worker, the plugin zip (`apps/plugin/` without its `package.json`, `turbo.json` and `scripts/`) and `SHA256SUMS`.                                                   |
| [`audit.yml`](.github/workflows/audit.yml)  | Mondays, manually                        | `npm audit --workspace @studio/site` of the Site's production dependencies, failing on high severity.                                                                                                              |
| [`browser-tests.yml`](.github/workflows/browser-tests.yml) | The `browser-test` label on a pull request that touches `apps/site/`, new pushes while it is set, manually | Claude plans test cases for the pull request, the CLI in [`apps/browser-tests/`](apps/browser-tests/) runs them in a recorded browser against the Site with a fake BFL, and one comment on the pull request reports the results. Advisory: failed cases leave the check green. Needs the `ANTHROPIC_API_KEY` secret and the `browser-test` label. |

Dependabot ([`dependabot.yml`](.github/dependabot.yml)) proposes weekly grouped updates for the npm workspace (every package and Turborepo), and for the workflows' actions, which are pinned by commit SHA. Publishing to ChatGPT Sites and updating the plugin through Plugin Creator remain manual (see [Installing into ChatGPT](#installing-into-chatgpt)); a release only produces the verified artifacts to publish from.
