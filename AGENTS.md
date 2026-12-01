# Agent instructions

This repository is a Turborepo monorepo: the deliverables and the browser-testing CLI in `apps/`, the workspace packages in `packages/`, each described by its `package.json` and README. Work inside `apps/site/` follows `apps/site/AGENTS.md`, and so does work on `packages/ui/`; `apps/browser-tests/` and the other TypeScript packages follow the same code rules (`apps/site/CONVENTIONS.md`), with the differences their `README.md` lists.

Follow the majority convention in all code: before writing, find how the codebase already does the same thing (CodeGraph, `git grep`) and write it the way most occurrences do. Then challenge that convention. When it holds, bring every outlier in line in the same change. When the challenge yields a better convention, adopt it in a sweep: convert every occurrence across the workspace until `git grep` finds none of the old form, enforce it with a house rule wherever the syntax tree shows it (`apps/site/AGENTS.md`, "Catch antipatterns mechanically"), and record it in `apps/site/CONVENTIONS.md` (or the Effect playbook when it is about Effect) only when no rule can check it.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `microeinhundert/flux-person-compose-studio`, managed with `gh api` on the REST endpoints (the GraphQL `gh issue` commands fail in cloud sessions). See `docs/agents/issue-tracker.md`.

### Work tracking

Every change to the repository runs through issues and ends in a pull request; the issues are the live status of the work, readable by anyone at any time.

1. **Before the first edit**, find the issue that covers the work or file one (one issue per independently shippable piece, with acceptance criteria as task-list boxes, labelled with its triage role). Done when every piece of the planned work has an open issue.
2. **While working**, keep each issue current: tick an acceptance box once a passing test or check proves it; comment when the plan, scope or approach changes; file a new issue for work found along the way and link it as a sub-issue or blocker, papercuts included (below); add a blocker the moment one appears.
3. **When the work is done** (committed on its own branch off `main`, the gates of the changed files passing, as `apps/site/AGENTS.md` scopes them, with `npm run check` left to CI, `effect-auditor` findings fixed), push the branch and open the pull request without waiting to be asked. Its body ends with `Closes #<n>` for every issue it completes (the PR body follows the `pr` skill where the session has it). Comment on each touched issue with what was built, the tests that cover it and a link to the pull request. Done when the pull request is open and every issue links to it.
4. **Before finishing**, sweep the open issues: an issue whose work is finished closes with its pull request; one that is superseded, duplicated or abandoned closes now with a comment saying why (`wontfix` when it will not be done); every remaining open issue's labels, boxes, blockers and latest comment match the work as it stands. Done when no open issue describes work that is finished, abandoned or out of date.

### Papercuts

A papercut is any small flaw met along the way that is not the task itself but costs the next person time: a flaky or slow check, a misleading message, name or doc, a rough edge in the tooling, the UI, the agent harness or these instructions.

- **File it the moment you notice it**, before going on: one issue each, after checking for a duplicate, labelled with its triage role and linked as a sub-issue of the issue being worked on (or as its blocker when it blocks). Do not fix one silently inside unrelated work, and do not leave one only in a report, a comment or a commit message.
- **A subagent that cannot file issues** lists its papercuts in its report, each with where it is and why it hurts; the session that spawned it files them.
- **Once the planned work is done**, take the papercuts up in the same session, on the same branch and pull request unless one is large enough to ship on its own. One that will not be fixed closes as `wontfix` with the reason in the final sweep (step 4). Done when every papercut found is fixed or closed with a reason.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repository root, created when the first term or decision is recorded. See `docs/agents/domain.md`.

## Agent resources

The agent harness lives here, at the repository root, for agents started anywhere in the repository; a package keeps only its own `AGENTS.md` (with a `CLAUDE.md` symlink to it), such as [`apps/site/AGENTS.md`](apps/site/AGENTS.md). The repository follows the open Agents conventions read by ChatGPT and Codex; Claude Code reads the same files through symlinks (`CLAUDE.md` → `AGENTS.md`, `.claude/skills` → `.agents/skills`, `.claude/agents` → `.agents/agents`). Edit only the canonical files.

- **Skills** in `.agents/skills/`, each described by the front matter of its `SKILL.md`.

  Third-party skills are installed from skills.sh with the skills CLI (`npx skills add`, run from the repository root), never copied in by hand; [`skills-lock.json`](skills-lock.json) pins them and [`.agents/VENDORED.md`](.agents/VENDORED.md) lists their sources, licenses and the install, pin and update commands. Do not edit them; reinstall or update them through the CLI. `effect` and `effect-ui` are the Studio's own playbooks. The ChatGPT Sites skill comes with the Sites plugin in ChatGPT and Codex and is not installed here.

- **Rules**: the vendored Cloudflare Workers rule [`.agents/rules/cloudflare-workers.md`](.agents/rules/cloudflare-workers.md), pinned in `.agents/VENDORED.md`, and the Studio's own [`.agents/rules/effect-ui.md`](.agents/rules/effect-ui.md): read it before building a notification, menu, popover, picker, tabs, accordion, switch, form validation or motion, to build on the `@effect/ui-kit` component or `@studio/ui` primitive it names.

- **Agents** in `.agents/agents/`, one Markdown file each (name, description, tools, model and effort in its front matter, its instructions below). Every change that writes or changes Effect code, in any package and whoever wrote it (the main session, `worker` or a person), is reviewed by [`effect-auditor`](.agents/agents/effect-auditor.md) scoped to that change before it is committed; its findings that do not hold or hold partially are fixed in the same change. Also run it before relying on the playbook for a new pattern.

- **MCP servers**, configured in [`.codex/config.toml`](.codex/config.toml) (Codex and ChatGPT agents) and [`.mcp.json`](.mcp.json) (Claude Code); keep both in sync, since the formats differ and cannot be symlinked: `openai-docs` (ChatGPT Sites, plugins, Codex), `cloudflare-docs` (Workers, R2, Wrangler) and `effect-docs` (Effect) for current documentation, `codegraph` for the code itself, and `effect-ui-devtools` for the running Site's Effect UI messages and state, served while `npm run dev` runs in `apps/site/`.

- **CodeGraph** ([`@colbymchenry/codegraph`](https://github.com/colbymchenry/codegraph), a pinned root devDependency) indexes every package's symbols, calls and imports into `.codegraph/`, which stays local and updates itself on every file change while its MCP server runs. A `SessionStart` hook in `.claude/settings.json` syncs the index at every session start and tells the agent to ask CodeGraph first; a CLI query without the MCP server reads the index as it is, so sync with `npx codegraph sync` after editing files. Build it once per checkout with `npx codegraph init --yes` from the repository root. For structural questions (how something works, what calls a function, what a change would break), ask CodeGraph before grepping and reading files: the `codegraph_explore` MCP tool, or `npx codegraph explore "<question>"` where the MCP tool is not available. `npx codegraph callers`, `impact` and `affected` answer narrower questions; `npx codegraph help` lists them all.

- **everystate** ([`everystate`](https://github.com/mattzcarey/everystate), a pinned root devDependency) is a TLA+ model checker with TLC's command line, output and exit codes, and needs no Java. Use it through the `formal-verification` skill to model-check a design (races, retries, leases, queues, state machines) before or alongside its code: `npx everystate Spec.tla` reads `Spec.cfg` next to the spec, and `-json` prints one result object for scripts.

- **Claude Code** settings are in [`.claude/settings.json`](.claude/settings.json). Its hooks run [`@studio/harness-kit`](packages/harness-kit/README.md) with the Policies of [`harness.config.ts`](harness.config.ts) (the session-start checks, the verifier's command allow-list and the kit's own guards); the kit's `self-protection` refuses an agent's writes to both files, so a person changes the configuration, runs `npx harness-kit settings sync` and commits both, since CI runs `settings check`. The root `prepare` script builds the kit on every `npm ci`. Project hooks fire inside subagents too, and a Policy with `agentTypes` runs only for those agents, so an agent file declares no hooks of its own. The `/goal` grader reads only the transcript, which is why the verifier pastes real output.

  Run long tasks with `claude -p '/goal <criteria>, or stop after 20 turns'`.

- **Worktree agents** run git as `git -C <worktree> <command>` and one plain command per Bash call. A package's script runs as `npm run -s <script> --prefix <worktree>/<package dir>`, since `cd` into the package is the compound the guard refuses. The guard applies only to an agent the harness itself started in a worktree (worktree isolation, its working directory inside the worktree it was given): there it may refuse, with a vague "too complex" error and without running any part of the call, a `cd` combined with anything, any compound command (`&&`, `;`, pipes) and any heredoc (`python3 - <<EOF`), and it does not refuse every such call, so one that ran is no sign the next will. An agent of an ordinary session that works in a worktree it was pointed at by path (its working directory the main checkout, as every harness-kit batch agent was) is not confined: there `cd`, compound commands and heredocs run (#775). Since an agent cannot always tell which it is, the safe form holds for both: write a multi-step script or a commit message to a file in the scratchpad subdirectory and run it with one plain command (`python3 <file>`, `git -C <worktree> commit -F <file>`). The repository holds no hook for the guard, so it cannot be relaxed here. Run `npm ci` in the worktree rather than symlinking `node_modules` to the main checkout: a symlink makes lint and tests load the main checkout's copy of every workspace package, so an edited lint rule is not the one that runs; the session-start hook warns about it. A worktree also starts without the generated `*.module.css.d.ts` typings, which lint and the type check need: run `npx turbo run css:types` in it once (about 4 s), or the gates bury real reports under TS2307 errors. Write only inside the worktree: an absolute `cd` into the main checkout edits files the session and other agents are working on. Agents share one scratchpad, so keep scratch files in a subdirectory named after the worktree's branch. Check the base before `npm ci`: a worktree can start far behind the session's branch, and the session-start hook warns when its HEAD is neither the main checkout's HEAD nor a descendant of it; bring it up with `git -C <worktree> merge --ff-only <sha>` (`reset --hard` may be refused, and the branch cannot be checked out while the main checkout holds it). Each worktree's `node_modules` takes about 1.8 GB and finished worktrees are never pruned, so the same hook reports the free disk space and each registered worktree's install size below 10 GiB free: once a worktree's commits are on the session branch, remove the worktree (`git worktree remove --force <worktree>`, then `git worktree prune`), or at least its `node_modules` (`rm -rf <worktree>/node_modules`).

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
