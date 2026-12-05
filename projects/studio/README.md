# FLUX Person Compose Studio

FLUX Person Compose Studio composes a person into a scene with BFL's FLUX 3.1 Image model, driven conversationally from ChatGPT. It consists of two deliverables that are released separately:

| Directory                                      | Deliverable           | What it is                                                                                                                                                                                          |
| ---------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`projects/studio/apps/site/`](apps/site/)     | ChatGPT Site (Studio) | A Cloudflare Worker hosted by ChatGPT Sites: the private web pages (connection, library, groups, results), the BFL integration, D1 records and R2 image storage, and the MCP server at `POST /mcp`. |
| [`projects/studio/apps/plugin/`](apps/plugin/) | ChatGPT plugin        | The app-backed plugin that ChatGPT uses in conversation: a manifest, the reference to the Site's app, and the `flux-person-compose-studio` skill that guides the workflow.                          |

The rest of the project is development tooling that is never published: [`apps/browser-tests/`](apps/browser-tests/), a CLI that runs the Site locally against a fake BFL (see its [README](apps/browser-tests/README.md)), and the Studio's packages in [`packages/`](packages/), each `@microeinhundert/studio-<name>` and described by its `package.json` and README. One of those, `@microeinhundert/studio-ui`, the design system and kit of Effect UI primitives the Site's pages are built on, which depends on nothing but Effect, Effect UI and its kit, reaches users bundled into the Site's Worker.

## Workspaces

- [`apps/site`](apps/site/README.md): the Site, `@microeinhundert/studio-site`.
- [`apps/plugin`](apps/plugin/): the ChatGPT plugin, `@microeinhundert/studio-plugin`.
- [`apps/browser-tests`](apps/browser-tests/README.md): the CLI that runs the Site against a fake BFL, `@microeinhundert/studio-browser-tests`.
- [`packages/`](packages/): `ui`, `icons`, `image-search`, `vite-plugins`, `sites-vite-plugin`, `sites-checkout`, `plugin-cli` and `lint-rules`.

The agent instructions are [`AGENTS.md`](AGENTS.md), the terms [`GLOSSARY.md`](GLOSSARY.md), the decisions [`docs/adr/`](docs/adr/).

## How the two parts fit together

- The Site declares the `mcp` capability in [`projects/studio/apps/site/.openai/hosting.json`](apps/site/.openai/hosting.json). When the Site is published, ChatGPT Sites creates a private **app** for its MCP server (`asdk_app_sites_da90856a4abc8191b548c9aedf569f40`) and a canonical private **plugin** for its owner, and refreshes the plugin's tools from `/mcp` on every publish.
- The plugin is app-backed: its tools, app identity and connection come from the Site. The plugin's own authored content is its skill ([`projects/studio/apps/plugin/skills/flux-person-compose-studio/`](apps/plugin/skills/flux-person-compose-studio/)), which tells ChatGPT how to run a composition with the `compose_*` tools. [`projects/studio/apps/plugin/.app.json`](apps/plugin/.app.json) binds the plugin to the Site's app.
- Behavior changes to tools, pages or storage belong in `projects/studio/apps/site/`. Changes to conversational guidance belong in `projects/studio/apps/plugin/`.

Development rules for the Site are in [`projects/studio/apps/site/AGENTS.md`](apps/site/AGENTS.md), [`projects/studio/apps/site/CONVENTIONS.md`](apps/site/CONVENTIONS.md) (on top of the repository's [`docs/conventions.md`](../../docs/conventions.md)) and [`projects/studio/apps/site/ARCHITECTURE.md`](apps/site/ARCHITECTURE.md); local development is described in [`projects/studio/apps/site/README.md`](apps/site/README.md).

## Development

From the repository root: `npm run dev` serves the Site, `npm run build` builds every workspace (the Site into `projects/studio/apps/site/dist`), and `npx turbo run <task> --filter=@microeinhundert/studio-site` selects the Site. Inside a workspace folder, `npx turbo run <task>` runs only its tasks, as does `npm run check` in `apps/site/` and `apps/browser-tests/`.

## Installing into ChatGPT

Requirements: a ChatGPT plan with Sites enabled (on Enterprise, an admin must enable Sites and plugins), and the Sites and Plugin Creator plugins available in ChatGPT or Codex. A BFL API key is needed to generate images.

### 1. Publish the Site

1. Open this repository in Codex or ChatGPT and ask: _"Publish the Site in `projects/studio/apps/site/` with Sites."_ The Sites workflow builds `projects/studio/apps/site/` with its `build` script, packages `dist/`, saves a version and deploys it.
   - `projects/studio/apps/site/.openai/hosting.json` links the existing Site through `project_id`. The current Site is [FLUX Person Compose Studio](https://flux-compose-studio.freecoast8.chatgpt.site). If lookup fails, verify the account and resolve the existing Site through its plugin connection before changing the manifest. To install a separate copy, remove `project_id` first; Sites then registers a new private Site and writes its new ID.
   - Sites keeps its own source repository for each Site. Open that repository with the Sites source helper, then update its checkout from the `projects/studio/apps/site/` subtree while preserving the Site identity and Git history. Run every Sites helper from that checkout, not the monorepo root. See [the deployment runbook](docs/sites-deployment.md) for preparation, validation and recovery steps.
   - The `projects/studio/apps/site/` subtree depends on the Studio's workspace packages in `projects/studio/packages/`, the shared ones in the root `packages/` and the root lockfile, which Sites cannot see. Before publishing, install the workspace with `npm ci` and run `node projects/studio/packages/sites-checkout/src/app/cli.ts <checkout of the subtree>` ([`@microeinhundert/studio-sites-checkout`](packages/sites-checkout/README.md)). Do not commit these changes back into `projects/studio/apps/site/`.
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

CI ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)) runs the gates of every workspace, the Studio's included. The Studio's own workflow ([`.github/workflows/studio.yml`](../../.github/workflows/studio.yml)) runs on every push to `main`: the Site in a real browser, and its subtree built as ChatGPT Sites builds it. The Studio's release ([`.github/workflows/studio-release.yml`](../../.github/workflows/studio-release.yml)) runs both for a `studio@x.y.z` tag on `main` (the releases before were tagged `v*`) and publishes the Site's built Worker and the plugin as a GitHub release. The browser-tests workflow ([`.github/workflows/studio-browser-tests.yml`](../../.github/workflows/studio-browser-tests.yml)) needs the `ANTHROPIC_API_KEY` secret and runs only when started by hand, for a pull request or a branch other than the default one. Publishing to ChatGPT Sites and updating the plugin through Plugin Creator remain manual (see [Installing into ChatGPT](#installing-into-chatgpt)); a release only produces the verified artifacts to publish from.
