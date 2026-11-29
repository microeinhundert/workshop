# Agent instructions

This repository is a Turborepo monorepo. `apps/` holds the Studio Site (`apps/site/`), its ChatGPT plugin (`apps/plugin/`) and the browser-testing CLI (`apps/browser-tests/`); `packages/` holds the UI kit, the design system and Effect UI primitives the Site builds on (`packages/ui/`), the Site's icons (`packages/icons/`), the test support every package uses (`packages/test-kit/`), the Studio's Vite plugins (`packages/vite-plugins/`, and the ChatGPT Sites plugin `packages/sites-vite-plugin/`), the architecture lint rule (`packages/architecture-lint/`), the Claude Code hooks (`packages/claude-hooks/`), plugin/skill validation (`packages/plugin-cli/`), the preparation of a Sites checkout (`packages/sites-checkout/`), the shared TypeScript configurations (`packages/typescript-config/`) and the Studio's Oxlint configuration with its house rules (`packages/oxlint-config/`). Work inside `apps/site/` follows `apps/site/AGENTS.md`, and so does work on `packages/ui/`; `apps/browser-tests/` and the other TypeScript packages follow the same code rules (`apps/site/CONVENTIONS.md`), with the differences their `README.md` lists.

Follow the majority convention in all code: before writing, find how the codebase already does the same thing (CodeGraph, `git grep`) and write it the way most occurrences do. Then challenge that convention. When it holds, bring every outlier in line in the same change. When the challenge yields a better convention, adopt it in a sweep: convert every occurrence across the workspace until `git grep` finds none of the old form, enforce it with a house rule wherever the syntax tree shows it (`apps/site/AGENTS.md`, "Catch antipatterns mechanically"), and record it in `apps/site/CONVENTIONS.md` (or the Effect playbook when it is about Effect) only when no rule can check it.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `microeinhundert/flux-person-compose-studio`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Work tracking

Every change to the repository runs through issues and ends in a pull request; the issues are the live status of the work, readable by anyone at any time.

1. **Before the first edit**, find the issue that covers the work or file one (one issue per independently shippable piece, with acceptance criteria as task-list boxes, labelled with its triage role). Done when every piece of the planned work has an open issue.
2. **While working**, keep each issue current: tick an acceptance box once a passing test or check proves it; comment when the plan, scope or approach changes; file a new issue for work found along the way, every papercut included (a flaky check, a misleading message, a rough edge in the tooling or the UI), and link it as a sub-issue or blocker, then take the papercuts up once the planned work is done; add a blocker the moment one appears.
3. **When the work is done** (committed on its own branch off `main`, the gates of the changed files passing, as `apps/site/AGENTS.md` scopes them, with `npm run check` left to CI, `effect-auditor` findings fixed), push the branch and open the pull request without waiting to be asked. Its body ends with `Closes #<n>` for every issue it completes (the PR body follows the `pr` skill where the session has it). Comment on each touched issue with what was built, the tests that cover it and a link to the pull request. Done when the pull request is open and every issue links to it.
4. **Before finishing**, sweep the open issues: an issue whose work is finished closes with its pull request; one that is superseded, duplicated or abandoned closes now with a comment saying why (`wontfix` when it will not be done); every remaining open issue's labels, boxes, blockers and latest comment match the work as it stands. Done when no open issue describes work that is finished, abandoned or out of date.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repository root, created when the first term or decision is recorded. See `docs/agents/domain.md`.

## Agent resources

The agent harness lives here, at the repository root, for agents started anywhere in the repository; a package keeps only its own `AGENTS.md` (with a `CLAUDE.md` symlink to it), such as [`apps/site/AGENTS.md`](apps/site/AGENTS.md). The repository follows the open Agents conventions read by ChatGPT and Codex; Claude Code reads the same files through symlinks (`CLAUDE.md` → `AGENTS.md`, `.claude/skills` → `.agents/skills`, `.claude/agents` → `.agents/agents`). Edit only the canonical files.

- **Skills** in `.agents/skills/`:

  | Skill                                                                      | Use for                                                                     |
  | -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
  | [`effect`](.agents/skills/effect/SKILL.md)                                 | Studio's Effect playbook (official docs and community)                      |
  | [`effect-ts`](.agents/skills/effect-ts/SKILL.md)                           | Official Effect setup guidance                                              |
  | [`effect-ui`](.agents/skills/effect-ui/SKILL.md)                           | Studio's Effect UI playbook (components, queries, SSR, loading, testing)    |
  | [`cloudflare`](.agents/skills/cloudflare/SKILL.md)                         | Official Cloudflare platform reference (R2, bindings, ...)                  |
  | [`workers-best-practices`](.agents/skills/workers-best-practices/SKILL.md) | Official Workers code review and production patterns                        |
  | [`workers-development`](.agents/skills/workers-development/SKILL.md)       | Official Workers development workflow                                       |
  | [`wrangler`](.agents/skills/wrangler/SKILL.md)                             | Official Wrangler and local Workers runtime configuration                   |
  | [`grilling`](.agents/skills/grilling/SKILL.md)                             | Stress-testing a plan or design through a relentless interview              |
  | [`implement`](.agents/skills/implement/SKILL.md)                           | Implementing a spec or tickets test-first, then reviewing and committing    |
  | [`tdd`](.agents/skills/tdd/SKILL.md)                                       | Red-green-refactor at agreed seams (used by `implement`)                    |
  | [`dont-repeat-yourself`](.agents/skills/dont-repeat-yourself/SKILL.md)     | Giving every concept implemented more than once one tested implementation   |
  | [`refactor-tests`](.agents/skills/refactor-tests/SKILL.md)                 | Bringing a file, class or branch's tests up to the rules for each test type |
  | [`codebase-design`](.agents/skills/codebase-design/SKILL.md)               | Deep-module vocabulary: modules, interfaces, seams (used by `tdd`)          |
  | [`architecture-hardening`](.agents/skills/architecture-hardening/SKILL.md) | Hardening the branch or codebase in verified waves (state, races, proofs)   |

  Third-party skills are installed from skills.sh with the skills CLI (`npx skills add`, run from the repository root), never copied in by hand; [`skills-lock.json`](skills-lock.json) pins them and [`.agents/VENDORED.md`](.agents/VENDORED.md) lists their sources, licenses and the install, pin and update commands. Do not edit them; reinstall or update them through the CLI. `effect` and `effect-ui` are the Studio's own playbooks. The ChatGPT Sites skill comes with the Sites plugin in ChatGPT and Codex and is not installed here.

- **Rules**: the vendored Cloudflare Workers rule [`.agents/rules/cloudflare-workers.md`](.agents/rules/cloudflare-workers.md), pinned in `.agents/VENDORED.md`, and the Studio's own [`.agents/rules/effect-ui.md`](.agents/rules/effect-ui.md): read it before building a notification, menu, popover, picker, tabs, accordion, switch, form validation or motion, to build on the `@effect/ui-kit` component or `@studio/ui` primitive it names.

- **Agents** in `.agents/agents/`, one Markdown file each (name, description and tools in its front matter, its instructions below):
  - [`explorer`](.agents/agents/explorer.md) maps the files, symbols and call sites a task touches, read-only, CodeGraph first.
  - [`worker`](.agents/agents/worker.md) edits and patches code for a task the main session has scoped.
  - [`verifier`](.agents/agents/verifier.md) runs the checks, read-only, and pastes their real output into its report; its `PreToolUse` hook (`verifier-bash-guard` of `packages/claude-hooks/src/app/cli.ts`) blocks every other shell command.
  - [`effect-auditor`](.agents/agents/effect-auditor.md) audits Effect usage in any workspace package, read-only, against the documentation and source of the installed Effect version and reports what does not hold, what holds partially and where the Effect playbook has drifted. Every change that writes or changes Effect code, in any package and whoever wrote it (the main session, `worker` or a person), is reviewed by `effect-auditor` scoped to that change before it is committed; its findings that do not hold or hold partially are fixed in the same change. Also run it before relying on the playbook for a new pattern.

  `explorer`, `worker` and `verifier` run on Sonnet at medium effort (`model` and `effort` in their front matter, read by Claude Code).

- **MCP servers**, configured in [`.codex/config.toml`](.codex/config.toml) (Codex and ChatGPT agents) and [`.mcp.json`](.mcp.json) (Claude Code); keep both in sync, since the formats differ and cannot be symlinked: `openai-docs` (ChatGPT Sites, plugins, Codex), `cloudflare-docs` (Workers, R2, Wrangler) and `effect-docs` (Effect) for current documentation, `codegraph` for the code itself, and `effect-ui-devtools` for the running Site's Effect UI messages and state, served while `npm run dev` runs in `apps/site/`.

- **CodeGraph** ([`@colbymchenry/codegraph`](https://github.com/colbymchenry/codegraph), a pinned root devDependency) indexes every package's symbols, calls and imports into `.codegraph/`, which stays local and updates itself on every file change while its MCP server runs. A `SessionStart` hook in `.claude/settings.json` (`codegraph-session-start` of `packages/claude-hooks/src/app/cli.ts`) syncs the index at every session start and tells the agent to ask CodeGraph first; a CLI query without the MCP server reads the index as it is, so sync with `npx codegraph sync` after editing files. Build it once per checkout with `npx codegraph init --yes` from the repository root. For structural questions (how something works, what calls a function, what a change would break), ask CodeGraph before grepping and reading files: the `codegraph_explore` MCP tool, or `npx codegraph explore "<question>"` where the MCP tool is not available. `npx codegraph callers`, `impact` and `affected` answer narrower questions; `npx codegraph help` lists them all.

- **Claude Code** settings in [`.claude/settings.json`](.claude/settings.json): the main session runs Opus 5.5 at high effort, `/goal` is graded by Haiku 5.5, and the `SessionStart` hook syncs CodeGraph. The `/goal` grader reads only the transcript, which is why the verifier pastes real output.

  Run long tasks with `claude -p '/goal <criteria>, or stop after 20 turns'`.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
