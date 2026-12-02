# FLUX Person Compose Studio

FLUX Person Compose Studio composes a person into a scene with BFL's FLUX 3 Image model, driven conversationally from ChatGPT. It consists of two deliverables that are released separately:

| Directory                                                      | Deliverable           | What it is                                                                                                                                                                                          |
| -------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`projects/studio/apps/site/`](projects/studio/apps/site/)     | ChatGPT Site (Studio) | A Cloudflare Worker hosted by ChatGPT Sites: the private web pages (connection, library, groups, results), the BFL integration, D1 records and R2 image storage, and the MCP server at `POST /mcp`. |
| [`projects/studio/apps/plugin/`](projects/studio/apps/plugin/) | ChatGPT plugin        | The app-backed plugin that ChatGPT uses in conversation: a manifest, the reference to the Site's app, and the `flux-person-compose-studio` skill that guides the workflow.                          |

One workspace package is published on its own: harness-kit ([`packages/harness-kit/`](packages/harness-kit/)), the Claude Code harness kit this repository's own hooks run on, released to GitHub Packages as `@microeinhundert/harness-kit` by `harness-kit@x.y.z` tags ([ADR 0013](docs/adr/0013-harness-kit-is-published-from-the-monorepo.md)), apart from the Site's `v*` releases. Its documentation is a static site built from [`projects/harness-kit/apps/docs/`](projects/harness-kit/apps/docs/README.md) with the docs shell ([`apps/docs/`](apps/docs/README.md)) and served by GitHub Pages at <https://microeinhundert.github.io/flux-person-compose-studio/harness-kit/>.

The rest of the repository is development tooling that is never published: [`projects/studio/apps/browser-tests/`](projects/studio/apps/browser-tests/), a CLI that runs the Site locally against a fake BFL (see its [README](projects/studio/apps/browser-tests/README.md)), and the workspace packages in [`packages/`](packages/), each described by its `package.json` and README. One of those, `@microeinhundert/studio-ui`, the design system and kit of Effect UI primitives the Site's pages are built on, which depends on nothing but Effect, Effect UI and its kit, reaches users bundled into the Site's Worker.

## How the two parts fit together

- The Site declares the `mcp` capability in [`projects/studio/apps/site/.openai/hosting.json`](projects/studio/apps/site/.openai/hosting.json). When the Site is published, ChatGPT Sites creates a private **app** for its MCP server (`asdk_app_sites_da90856a4abc8191b548c9aedf569f40`) and a canonical private **plugin** for its owner, and refreshes the plugin's tools from `/mcp` on every publish.
- The plugin is app-backed: its tools, app identity and connection come from the Site. The plugin's own authored content is its skill ([`projects/studio/apps/plugin/skills/flux-person-compose-studio/`](projects/studio/apps/plugin/skills/flux-person-compose-studio/)), which tells ChatGPT how to run a composition with the `compose_*` tools. [`projects/studio/apps/plugin/.app.json`](projects/studio/apps/plugin/.app.json) binds the plugin to the Site's app.
- Behavior changes to tools, pages or storage belong in `projects/studio/apps/site/`. Changes to conversational guidance belong in `projects/studio/apps/plugin/`.

Development rules for the Site are in [`projects/studio/apps/site/AGENTS.md`](projects/studio/apps/site/AGENTS.md), [`projects/studio/apps/site/CONVENTIONS.md`](projects/studio/apps/site/CONVENTIONS.md) (on top of the repository's [`docs/conventions.md`](docs/conventions.md)) and [`projects/studio/apps/site/ARCHITECTURE.md`](projects/studio/apps/site/ARCHITECTURE.md); local development is described in [`projects/studio/apps/site/README.md`](projects/studio/apps/site/README.md).

## Development

The repository is one npm workspace with the packages in `apps/` and `packages/`, which [#1007](https://github.com/microeinhundert/flux-person-compose-studio/issues/1007) restructures into one folder per project under `projects/`; [`@microeinhundert/workspace-checks`](packages/workspace-checks/README.md) checks that structure, against a record of what is still to move; [Turborepo](https://turborepo.dev) runs their tasks ([`turbo.json`](turbo.json) and each package's `turbo.json`):

```sh
npm ci                # install every package; patches TypeScript for Effect and generates the CSS-module typings
npm run check         # format check, lint and type check (the plugin's lint validates it), every test suite (the Site's after its build), then package boundaries
npm run build         # build the Site into projects/studio/apps/site/dist
npm run watch         # rerun format check, lint and tests for the files you change
npm run test:coverage # every package's tests with coverage, failing below 90% of the lines, branches or functions of its source
npm run dev           # the Site's dev server
npm run fmt           # format every package and the files the root owns
```

- Git worktrees of this repository share the main checkout's Turborepo cache.
- A git worktree needs its own `npm ci`: without its own `node_modules`, Node resolves every `@microeinhundert/*` package to the main checkout's, so the worktree's apps run the main checkout's packages. The `workspace-links` Policy of `harness.config.ts` warns about it at session start.
- There is no root `tsconfig.json`. Packages import their own modules through Node subpath imports (such as `#src/*` and `#tests/*`) instead of `paths`, so a package's imports resolve the same wherever another package type-checks them.
- Inside a package's directory, `npx turbo run <task>` runs only that package's tasks (and what they depend on), as does `npm run check` in `projects/studio/apps/site/` and `projects/studio/apps/browser-tests/`; from the root, `--filter=<package name>` (for example `--filter=@microeinhundert/studio-site`) selects packages. `npx turbo run <tasks> --affected` runs only the tasks whose inputs differ from `main`; `--dry` and `--summarize` show what would run and why a task missed the cache.

## Installing into ChatGPT

Requirements: a ChatGPT plan with Sites enabled (on Enterprise, an admin must enable Sites and plugins), and the Sites and Plugin Creator plugins available in ChatGPT or Codex. A BFL API key is needed to generate images.

### 1. Publish the Site

1. Open this repository in Codex or ChatGPT and ask: _"Publish the Site in `projects/studio/apps/site/` with Sites."_ The Sites workflow builds `projects/studio/apps/site/` with its `build` script, packages `dist/`, saves a version and deploys it.
   - `projects/studio/apps/site/.openai/hosting.json` links the existing Site through `project_id`. The current Site is [FLUX Person Compose Studio](https://flux-compose-studio.freecoast8.chatgpt.site). If lookup fails, verify the account and resolve the existing Site through its plugin connection before changing the manifest. To install a separate copy, remove `project_id` first; Sites then registers a new private Site and writes its new ID.
   - Sites keeps its own source repository for each Site. Open that repository with the Sites source helper, then update its checkout from the `projects/studio/apps/site/` subtree while preserving the Site identity and Git history. Run every Sites helper from that checkout, not the monorepo root. See [the deployment runbook](docs/sites-deployment.md) for preparation, validation and recovery steps.
   - The `projects/studio/apps/site/` subtree depends on the workspace packages in `packages/` and the root lockfile, which Sites cannot see. Before publishing, install the workspace with `npm ci` and run `node projects/studio/packages/sites-checkout/src/app/cli.ts <checkout of the subtree>` ([`@microeinhundert/studio-sites-checkout`](projects/studio/packages/sites-checkout/README.md)). Do not commit these changes back into `projects/studio/apps/site/`.
2. In the Site's **Settings**, add the hosted secret `CREDENTIAL_ENCRYPTION_KEY`: 32 hexadecimal characters (AES-128) or 64 hexadecimal characters (AES-256), for example generated with `openssl rand -hex 32`. Never commit it or put it into `hosting.json`.
3. Open the published Site's `/connect` page and enter your BFL API key. The key is verified with BFL and stored encrypted per user; it is never typed into chat.

### 2. Install the plugin

1. Publishing the Site with the `mcp` capability creates the plugin automatically. In ChatGPT open **Plugins → Personal → Created by you**, select **FLUX Person Compose Studio** and choose **Install** or **Connect**. The tools may already be connected; start a new chat if they do not appear yet.
2. Add the skill from `projects/studio/apps/plugin/`: ask Plugin Creator, _"Update my FLUX Person Compose Studio plugin with the skills in `projects/studio/apps/plugin/`."_ Plugin Creator updates the existing app-backed plugin in place: it keeps the plugin and app IDs, the connection and the presentation, replaces the skill files, and bumps the version in `projects/studio/apps/plugin/plugin.json` and `projects/studio/apps/plugin/.codex-plugin/plugin.json`. Do not create a second plugin for the Site.
3. Verify in a new chat, for example: _"Start a new person composition with FLUX Person Compose Studio."_ ChatGPT should call `compose_status` and guide you through uploading a scene and a person photo.

To install the plugin for a separate copy of the Site, publish that Site first, then update the plugin Sites created for it in the same way; replace the app ID in `projects/studio/apps/plugin/.app.json` and the plugin `name` with the values Plugin Creator reports for the new plugin.

## Updating

| Change                          | Where                                                            | Release                                                       |
| ------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------- |
| Pages, tools, storage, BFL flow | `projects/studio/apps/site/`                                     | Publish the Site; Sites refreshes the plugin's tool list.     |
| Conversational workflow         | `projects/studio/apps/plugin/skills/flux-person-compose-studio/` | Update the plugin through Plugin Creator; bump its version.   |
| Plugin name, icon, description  | Owned by the Site's app                                          | Not editable in the app-backed plugin; change the Site's app. |

## CI/CD

The GitHub Actions workflows in [`.github/workflows/`](.github/workflows/) explain themselves in their comments. Workflows run only for `main`: CI on every push to it, the audit on its weekly schedule and releases for tags on it; pull requests and other branches run nothing automatically. The browser-tests workflow needs the `ANTHROPIC_API_KEY` secret and runs only when started by hand, for a pull request or a branch other than the default one. Publishing to ChatGPT Sites and updating the plugin through Plugin Creator remain manual (see [Installing into ChatGPT](#installing-into-chatgpt)); a release only produces the verified artifacts to publish from.
