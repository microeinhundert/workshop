# FLUX Person Compose Studio

FLUX Person Compose Studio composes a person into a scene with BFL's FLUX 3 Image model, driven conversationally from ChatGPT. It consists of two deliverables that are released separately:

| Directory            | Deliverable           | What it is                                                                                                                                                                     |
| -------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`site/`](site/)     | ChatGPT Site (Studio) | A Cloudflare Worker hosted by ChatGPT Sites: the private web pages (connection, gallery, groups, results), the BFL integration, R2 storage, and the MCP server at `POST /mcp`. |
| [`plugin/`](plugin/) | ChatGPT plugin        | The app-backed plugin that ChatGPT uses in conversation: a manifest, the reference to the Site's app, and the `flux-person-compose-studio` skill that guides the workflow.     |

A third directory holds development tooling that is never published: [`browser-tests/`](browser-tests/), a CLI that runs the Site locally against a fake BFL (see its [README](browser-tests/README.md)).

## How the two parts fit together

- The Site declares the `mcp` capability in [`site/.openai/hosting.json`](site/.openai/hosting.json). When the Site is published, ChatGPT Sites creates a private **app** for its MCP server (`asdk_app_sites_b692168177b881918f6176d47a06e9e5`) and a canonical private **plugin** for its owner, and refreshes the plugin's tools from `/mcp` on every publish.
- The plugin is app-backed: its tools, app identity and connection come from the Site. The plugin's own authored content is its skill ([`plugin/skills/flux-person-compose-studio/`](plugin/skills/flux-person-compose-studio/)), which tells ChatGPT how to run a composition with the `compose_*` tools. [`plugin/.app.json`](plugin/.app.json) binds the plugin to the Site's app.
- Behavior changes to tools, pages or storage belong in `site/`. Changes to conversational guidance belong in `plugin/`.

Development rules for the Site are in [`site/AGENTS.md`](site/AGENTS.md), [`site/CONVENTIONS.md`](site/CONVENTIONS.md) and [`site/ARCHITECTURE.md`](site/ARCHITECTURE.md); local development is described in [`site/README.md`](site/README.md).

## Development

The repository is one npm workspace (root [`package.json`](package.json), one `package-lock.json`, Node.js pinned by [`.node-version`](.node-version), Node.js 26 and npm 11 enforced by `devEngines`) with two packages, `site/` and `browser-tests/`. [Turborepo](https://turborepo.dev) runs their tasks in dependency order, in parallel, and caches every result:

```sh
npm ci                # install both packages; patches TypeScript for Effect and generates the CSS-module typings
npm run check         # format check, lint and type check, build, every test suite, plugin validation, then package boundaries
npm run build         # build the Site into site/dist
npm run watch         # rerun format check, lint and tests for the files you change
npm run dev           # the Site's dev server
npm run fmt           # format both packages
```

[`turbo.json`](turbo.json) defines the tasks; [`site/turbo.json`](site/turbo.json) and [`browser-tests/turbo.json`](browser-tests/turbo.json) add each package's own. In short:

- **Caching.** A task whose inputs, dependencies and environment did not change replays its logs and restores its outputs (`site/dist/`, the CSS-module typings) from `.turbo/cache`; `inputs` leave out Markdown, agent files and, for the build, the tests, so editing them reruns nothing that does not read them. Entries unused for 14 days, or beyond 2 GB, are evicted. Git worktrees of this repository share the main checkout's cache. Environment variables are filtered strictly: a task sees only those `turbo.json` lists.
- **Task graph.** The Site's `lint`, `build` and `test` run after its `css:types`; `test` after `build`. The browser tests package depends on the Site, so its `lint` and `test` wait for the Site's `css:types` and rerun when any Site file changes (the `transit` task). The plugin's validation is the root task `//#plugin:validate`.
- **Boundaries.** `turbo boundaries` fails when a package imports a file outside itself or an undeclared package; the browser tests package reaches the Site through the Site's `exports`. The Site carries the tag `app`, the browser tests package `tooling`, and an `app` package may not depend on a `tooling` one.
- **Single packages.** Inside `site/` or `browser-tests/`, `npm run check` and `npx turbo run <task>` run only that package's tasks (and what they depend on). `npx turbo run <tasks> --affected` runs only the tasks whose inputs differ from `main`; `--dry` and `--summarize` show what would run and why a task missed the cache.

## Installing into ChatGPT

Requirements: a ChatGPT plan with Sites enabled (on Enterprise, an admin must enable Sites and plugins), and the Sites and Plugin Creator plugins available in ChatGPT or Codex. A BFL API key is needed to generate images.

### 1. Publish the Site

1. Open this repository in Codex or ChatGPT and ask: _"Publish the Site in `site/` with Sites."_ The Sites workflow builds `site/` with its `build` script, packages `dist/`, saves a version and deploys it.
   - `site/.openai/hosting.json` links the existing Site through `project_id`. To install a separate copy, remove `project_id` first; Sites then registers a new private Site and writes its new ID.
   - Sites keeps its own source repository for each Site. When publishing manually, give the Sites workflow the `site/` subtree as the project root, for example via `git subtree split --prefix=site -b site-release` and a checkout of that branch.
   - The workspace's lockfile lives in the repository root, so the `site/` subtree has none. Generate it in the checkout of the subtree before publishing, with `npm install --package-lock-only --ignore-scripts`: the Site pins every direct dependency exactly, and transitive dependencies resolve to their newest matching releases. Do not commit that lockfile back into `site/`.
2. In the Site's **Settings**, add the hosted secret `CREDENTIAL_ENCRYPTION_KEY`: 32 hexadecimal characters (AES-128) or 64 hexadecimal characters (AES-256), for example generated with `openssl rand -hex 32`. Never commit it or put it into `hosting.json`.
3. Open the published Site's `/connect` page and enter your BFL API key. The key is verified with BFL and stored encrypted per user; it is never typed into chat.

### 2. Install the plugin

1. Publishing the Site with the `mcp` capability creates the plugin automatically. In ChatGPT open **Plugins → Personal → Created by you**, select **FLUX Person Compose Studio** and choose **Install** or **Connect**. The tools may already be connected; start a new chat if they do not appear yet.
2. Add the skill from `plugin/`: ask Plugin Creator, _"Update my FLUX Person Compose Studio plugin with the skills in `plugin/`."_ Plugin Creator updates the existing app-backed plugin in place: it keeps the plugin and app IDs, the connection and the presentation, replaces the skill files, and bumps the version in `plugin/plugin.json` and `plugin/.codex-plugin/plugin.json`. Do not create a second plugin for the Site.
3. Verify in a new chat, for example: _"Start a new person composition with FLUX Person Compose Studio."_ ChatGPT should call `compose_status` and guide you through uploading a scene and a person photo.

To install the plugin for a separate copy of the Site, publish that Site first, then update the plugin Sites created for it in the same way; replace the app ID in `plugin/.app.json` and the plugin `name` with the values Plugin Creator reports for the new plugin.

## Updating

| Change                          | Where                                       | Release                                                       |
| ------------------------------- | ------------------------------------------- | ------------------------------------------------------------- |
| Pages, tools, storage, BFL flow | `site/`                                     | Publish the Site; Sites refreshes the plugin's tool list.     |
| Conversational workflow         | `plugin/skills/flux-person-compose-studio/` | Update the plugin through Plugin Creator; bump its version.   |
| Plugin name, icon, description  | Owned by the Site's app                     | Not editable in the app-backed plugin; change the Site's app. |

## CI/CD

GitHub Actions workflows live in [`.github/workflows/`](.github/workflows/):

| Workflow                                    | Trigger                                  | What it does                                                                                                                                                                              |
| ------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`ci.yml`](.github/workflows/ci.yml)        | Pull requests, pushes to `main`, merge queue | Tasks: `npm ci`, then Turborepo runs the format check, lint and type check, build and the plugin validation, then every test suite one package at a time (two suites beside lint exhaust the runner's memory), then `turbo boundaries`; uploads the built Site and Turborepo's run summary. Pull requests run only the tasks their changes affect (`--affected`). Turborepo's cache travels between runs through the Actions cache (saved even when a task fails), so unchanged tasks replay instead of running. Workflows: `actionlint`. The `CI` job aggregates them; make it the required status check. |
| [`release.yml`](.github/workflows/release.yml) | Tags like `v1.2.0`                       | Runs CI, requires the tag to be on `main`, restores that run's Turborepo cache to build the Site, then publishes a GitHub release with the built Site Worker, the plugin zip and `SHA256SUMS`.                                                   |
| [`audit.yml`](.github/workflows/audit.yml)  | Mondays, manually                        | `npm audit` of the Site's production dependencies, failing on high severity.                                                                                                              |
| [`browser-tests.yml`](.github/workflows/browser-tests.yml) | The `browser-test` label on a pull request that touches `site/`, new pushes while it is set, manually | Claude plans test cases for the pull request, the CLI in [`browser-tests/`](browser-tests/) runs them in a recorded browser against the Site with a fake BFL, and one comment on the pull request reports the results. Advisory: failed cases leave the check green. Needs the `ANTHROPIC_API_KEY` secret and the `browser-test` label. |

Dependabot ([`dependabot.yml`](.github/dependabot.yml)) proposes weekly grouped updates for the npm workspace (the Site, the browser tests package and Turborepo), and for the workflows' actions, which are pinned by commit SHA. Publishing to ChatGPT Sites and updating the plugin through Plugin Creator remain manual (see [Installing into ChatGPT](#installing-into-chatgpt)); a release only produces the verified artifacts to publish from.
