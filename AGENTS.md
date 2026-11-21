# Agent instructions

This repository is a Turborepo monorepo. `apps/` holds the Studio Site (`apps/site/`), its ChatGPT plugin (`apps/plugin/`) and the browser-testing CLI (`apps/browser-tests/`); `packages/` holds the Site's UI kit (`packages/ui/`) and the code it shares with the Site (`packages/shared/`), the test support every package uses (`packages/test-kit/`), the Studio's Vite plugins (`packages/vite-plugins/`, and the ChatGPT Sites plugin `packages/sites-vite-plugin/`), the architecture lint rule (`packages/architecture-lint/`), the shared TypeScript configurations (`packages/typescript-config/`) and the Studio's Oxlint configuration with its house rules (`packages/oxlint-config/`). Work inside `apps/site/` follows `apps/site/AGENTS.md`, and so does work on `packages/shared/` and `packages/ui/`, which are the Site's code; `apps/browser-tests/` and the other TypeScript packages follow the same code rules (`apps/site/CONVENTIONS.md`), with the differences their `README.md` lists.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `microeinhundert/flux-person-compose-studio`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repository root, created when the first term or decision is recorded. See `docs/agents/domain.md`.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
