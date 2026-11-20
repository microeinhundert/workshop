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

## Installing into ChatGPT

Requirements: a ChatGPT plan with Sites enabled (on Enterprise, an admin must enable Sites and plugins), and the Sites and Plugin Creator plugins available in ChatGPT or Codex. A BFL API key is needed to generate images.

### 1. Publish the Site

1. Open this repository in Codex or ChatGPT and ask: _"Publish the Site in `site/` with Sites."_ The Sites workflow builds `site/` with its `build` script, packages `dist/`, saves a version and deploys it.
   - `site/.openai/hosting.json` links the existing Site through `project_id`. To install a separate copy, remove `project_id` first; Sites then registers a new private Site and writes its new ID.
   - Sites keeps its own source repository for each Site. When publishing manually, give the Sites workflow the `site/` subtree as the project root, for example via `git subtree split --prefix=site -b site-release` and a checkout of that branch.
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
| [`ci.yml`](.github/workflows/ci.yml)        | Pull requests, pushes to `main`, merge queue | Site: `npm ci`, formatting, `npm run check` (typecheck, house lint rules, build and every test suite). Browser tests package: `npm ci`, formatting, `npm run check` (house lint rules, typecheck and its tests). Plugin: manifests, versions, app binding and skills. Workflows: `actionlint`. The `CI` job aggregates them; make it the required status check. |
| [`release.yml`](.github/workflows/release.yml) | Tags like `v1.2.0`                       | Runs CI, requires the tag to be on `main`, then publishes a GitHub release with the built Site Worker, the plugin zip and `SHA256SUMS`.                                                   |
| [`audit.yml`](.github/workflows/audit.yml)  | Mondays, manually                        | `npm audit` of the Site's production dependencies, failing on high severity.                                                                                                              |
| [`browser-tests.yml`](.github/workflows/browser-tests.yml) | The `browser-test` label on a pull request that touches `site/`, new pushes while it is set, manually | Claude plans test cases for the pull request, the CLI in [`browser-tests/`](browser-tests/) runs them in a recorded browser against the Site with a fake BFL, and one comment on the pull request reports the results. Advisory: failed cases leave the check green. Needs the `ANTHROPIC_API_KEY` secret and the `browser-test` label. |

Dependabot ([`dependabot.yml`](.github/dependabot.yml)) proposes weekly grouped updates for the npm dependencies of the Site and of the browser tests package, and for the workflows' actions, which are pinned by commit SHA. Publishing to ChatGPT Sites and updating the plugin through Plugin Creator remain manual (see [Installing into ChatGPT](#installing-into-chatgpt)); a release only produces the verified artifacts to publish from.
