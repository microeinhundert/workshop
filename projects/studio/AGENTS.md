# Studio: agent instructions

FLUX Person Compose Studio composes a person into a scene with FLUX and keeps the user's generations in a private library: a ChatGPT Site deployed as a Cloudflare Worker, and the ChatGPT plugin that drives it ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Where the rules are

- **The Site** ([`apps/site/`](apps/site/)) and the UI kit ([`packages/ui/`](packages/ui/)) follow [`apps/site/AGENTS.md`](apps/site/AGENTS.md): its workflow, gates and house-rule exemptions. The Site's conventions are [`apps/site/CONVENTIONS.md`](apps/site/CONVENTIONS.md), on top of the repository's [`docs/conventions.md`](../../docs/conventions.md), and its architecture is [`apps/site/ARCHITECTURE.md`](apps/site/ARCHITECTURE.md).
- **The other workspaces** (the plugin, the browser-tests CLI and the packages in [`packages/`](packages/)) follow the repository's conventions, with the differences their `AGENTS.md` lists.
- **The Studio's own lint rules** are `studio/…`, in [`packages/lint-rules/`](packages/lint-rules/) (`@microeinhundert/studio-lint-rules`); the Site enables them.
- **Its own skills and rules** sit in [`.agents/`](.agents/) of this folder (with `.claude/skills` → `.agents/skills`), beside the repository's playbooks of the stack (`effect`, `effect-ui`): [`studio-effect`](.agents/skills/studio-effect/SKILL.md) and [`studio-effect-ui`](.agents/skills/studio-effect-ui/SKILL.md) hold the Site's exemplars for each rule of those playbooks, and [`.agents/rules/effect-ui.md`](.agents/rules/effect-ui.md) maps each `@effect/ui-kit` component to the `@microeinhundert/studio-ui` primitive to build on.

## Domain

- The Studio's terms are in [`GLOSSARY.md`](GLOSSARY.md); use them in code, tests, issues and pull requests.
- Its decisions are [`docs/adr/`](docs/adr/) (0001 to 0007); the deployment runbook is [`docs/sites-deployment.md`](docs/sites-deployment.md); the state of the project at its last hand-over, with what only a person can do and its competitive position, is [`docs/handoff.md`](docs/handoff.md).

## Running it

- `npm run dev` at the repository root serves the Site; while it runs, the `effect-ui-devtools` MCP server reads its Effect UI messages and state.
- The Site's browser checks are `npm run browser-tests -- <command>` ([`apps/browser-tests/README.md`](apps/browser-tests/README.md)); CI runs them in the Studio's own workflow, [`.github/workflows/studio.yml`](../../.github/workflows/studio.yml), beside the Sites checkout build. The browser-tests workflow ([`.github/workflows/studio-browser-tests.yml`](../../.github/workflows/studio-browser-tests.yml)) needs the `ANTHROPIC_API_KEY` secret and runs only when started by hand, for a pull request or a branch other than the default one.
- The Studio's releases are `studio@x.y.z` tags on `main`, released by [`.github/workflows/studio-release.yml`](../../.github/workflows/studio-release.yml); publishing the Site to ChatGPT Sites and updating the plugin stay manual ([`README.md`](README.md)).
