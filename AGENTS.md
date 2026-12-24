# Agent instructions

This repository is a Turborepo monorepo of projects. Each project owns one folder, `projects/<project>/`, with its apps, packages, documents and agent instructions; [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects. Work inside a project follows its `projects/<project>/AGENTS.md` and the `AGENTS.md` of the package it touches, where it has one; every TypeScript package follows the code rules of [`docs/conventions.md`](docs/conventions.md), with the differences that `AGENTS.md` lists, and every `README.md` its section "READMEs".

Follow the majority convention in all code: before writing, find how the codebase already does the same thing (CodeGraph, `git grep`) and write it the way most occurrences do. Then challenge that convention. When it holds, bring every outlier in line in the same change. When the challenge yields a better convention, adopt it in a sweep: convert every occurrence across the workspace until `git grep` finds none of the old form, enforce it with a house rule wherever the syntax tree shows it (a rule of the `house` Oxlint plugin in [`@microeinhundert/oxlint-config`](packages/oxlint-config/AGENTS.md), whose `AGENTS.md`'s "The template to copy" names the rule to start from, enabled as an error with what it reports fixed in the same change; a project's own rule goes into its lint-rules package), and record it in `docs/conventions.md` (or the Effect playbook when it is about Effect) only when no rule can check it.

## Repository structure

- **Projects** live in `projects/<project>/` (short, kebab-case): `apps/` and `packages/` with the project's workspaces, `docs/` with its decisions (`docs/adr/`) and working documents, and its `AGENTS.md` (with a `CLAUDE.md` symlink), `GLOSSARY.md` and `README.md`; a project's own skills and rules sit in its `.agents/` (with `.claude/skills` → `.agents/skills`). `projects/` and a project folder are plain folders, never workspaces.
- **Shared packages** live in the root `packages/`, and the docs shell in `apps/docs/`: only what is stack-level or used by at least two projects. The workspace globs are `apps/*`, `packages/*`, `projects/*/apps/*` and `projects/*/packages/*`. After adding, moving or renaming a workspace, run `npm install --package-lock-only --ignore-scripts` before the next `npm ci`: the lockfile still records the old folder, and `npm ci` stops on it as out of sync. That links nothing: link the workspace into `node_modules` with `npm install --ignore-scripts --no-audit` at the root of its checkout, which changes only what differs from the lockfile and leaves the rest of `node_modules` in place, so other agents can keep reading it (`--dry-run` lists the changes first).
- **Names**: a shared package is `@microeinhundert/<name>`, a project's package `@microeinhundert/<project>-<name>` (its main package may be `@microeinhundert/<project>`). The shared lint rules are `house/…`; a project's own rules carry its name as their namespace.
- **The boundary rule**: a project reaches another only through a package dependency its manifest declares; a shared package depends on no project's private package, and on a project's published (non-`private`) package only through a dependency entry, as on any npm package.
  - Outside a project's folder, the project's name appears only at a **consumption point** (a dependency entry or the lockfile, an import specifier, a command in a script or generated settings file, a workflow named after the project, the glossary map), listed with its reason in the consumption points of [`workspace-checks.config.ts`](workspace-checks.config.ts).
  - The structure checks of [`@microeinhundert/workspace-checks`](projects/workspace-checks/packages/workspace-checks/README.md) fail on any other mention, on a retired name and on a workspace outside its place: project-specific text goes into the project's folder.
  - The decision is [ADR 0015](docs/adr/0015-one-monorepo-of-projects.md), with the published-package exception of [ADR 0031](docs/adr/0031-workspace-checks-is-published-and-shared-code-may-use-a-published-project-package.md).
- **A new project** starts as a folder under `projects/` with its `README.md` and `AGENTS.md`, its workspaces in `apps/` and `packages/`, its glossary listed in `GLOSSARY-MAP.md`, its docs (if any) as a docs contribution in `apps/docs/` of its folder, and its own CI, releases and deployments in workflows named after it (`.github/workflows/<project>*.yml`); the general CI workflow runs its gates without learning its name.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `microeinhundert/workshop`, managed with `gh api` on the REST endpoints (the GraphQL `gh issue` commands fail in cloud sessions). See `docs/agents/issue-tracker.md`.

### Work tracking

Every change to the repository runs through issues and ends in a pull request; the issues are the live status of the work, readable by anyone at any time.

The four steps are the session's, which for handed-off work is the orchestrator ([Agent resources](#agent-resources)). A subagent, which is any agent another session briefed, commits on the branch its brief names and reports: it leaves the issues, the push, the pull request and every merge to that session, and its papercuts go in its report.

1. **Before the first edit**, find the issue that covers the work or file one (one issue per independently shippable piece, with acceptance criteria as task-list boxes, labelled with its triage role and its project label, `docs/agents/triage-labels.md`). Done when every piece of the planned work has an open issue.
2. **While working**, keep each issue current: tick an acceptance box once a passing test or check proves it; comment when the plan, scope or approach changes; file a new issue for work found along the way and link it as a sub-issue or blocker, papercuts included (below); add a blocker the moment one appears.
3. **When the work is done**, push the branch and open the pull request without waiting to be asked. The work is done when:
   - It is committed on its own branch off `main`.
   - The gates of the changed files pass, as the package's `README.md` ("Development") or `AGENTS.md` scopes them, and `npm run -s test:coverage` passes in every package whose source or tests changed (it holds the 90% thresholds of CI's `Coverage` job, which `npm run check` does not apply).
   - A gate runs once per merge, or once after a major change: not after every commit, and not a second time on a commit a subagent already gated, whose output the session reads instead. A merge that brings more than the subagent gated (a conflict resolved, another branch merged since) is gated once on the merged tip, and several branches merged in a row are gated once together.
   - `npm run -s workspace:check` passes at the repository root after every commit, a subagent's included: it takes seconds, and its Checks see across packages what no package gate sees, such as an export only tests import or a document line over the limit.
   - `npm run check` passes at the repository root, which CI runs again on the pull request. The root check can outlast a 10-minute tool call, so start it with `npm run -s check:agent` and wait for its verdict with `npm run -s check:agent -- wait` in a call with the tool's 600000 ms timeout, which exits with the check's status, or 124 while it still runs, then run it again.
   - The `effect-auditor` findings are fixed, a subagent's Effect changes included ([Agent resources](#agent-resources) says who runs the audit).

   The pull request:
   - Its body ends with `Closes #<n>` for every issue it completes (the PR body follows the `pr` skill where the session has it).
   - Comment on each touched issue with what was built, the tests that cover it and a link to the pull request.
   - CI checks every pull request, and the `main` ruleset requires its `Tasks`, `Coverage` and `Workflows` jobs to pass and every change to `main` to arrive by a pull request.
   - The owner merges into `main`; an agent may merge a pull request into any other branch ([Commands and permissions](#commands-and-permissions)).
   - Done when the pull request is open and every issue links to it.

4. **Before finishing**, sweep the open issues: an issue whose work is finished closes with its pull request; one that is superseded, duplicated or abandoned closes now with a comment saying why (`wontfix` when it will not be done); every remaining open issue's labels, boxes, blockers and latest comment match the work as it stands. Once a pull request has merged, `sh scripts/pr-open-issues.sh <number>` lists the issues it names with a closing keyword that are still open, since GitHub may leave some of a long list open; close each with a comment linking the pull request. Done when no open issue describes work that is finished, abandoned or out of date.

### Papercuts

A papercut is any small flaw met along the way that is not the task itself but costs the next person time: a flaky or slow check, a misleading message, name or doc, a rough edge in the tooling, the UI, the agent harness or these instructions.

- **File it the moment you notice it**, before going on: one issue each, after checking for a duplicate, labelled with its triage role and its project label and linked as a sub-issue of the issue being worked on (or as its blocker when it blocks). Do not fix one silently inside unrelated work, and do not leave one only in a report, a comment or a commit message.
- **A subagent that cannot file issues** lists its papercuts in its report, each with where it is and why it hurts; the session that spawned it files them.
- **Once the planned work is done**, take the papercuts up in the same session, on the same branch and pull request unless one is large enough to ship on its own. One that will not be fixed closes as `wontfix` with the reason in the final sweep (step 4). Done when every papercut found is fixed or closed with a reason.

### Git workflow

A session branch whose pull request already merged continues without a force push (`git merge -s ours` of the old remote branch onto a restart from `main`): see `docs/agents/git-workflow.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Research sources

When a documentation host is unreachable from a cloud session, read its source repository instead: see `docs/agents/research-sources.md`.

### Domain docs

Multi-context: [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) at the root lists one context per project (`projects/<project>/GLOSSARY.md`, its decisions in `projects/<project>/docs/adr/`) beside the repository's own (`GLOSSARY.md`, `docs/adr/`). See `docs/agents/domain.md`.

## Commands and permissions

Claude Code screens every tool call with the permission rules of [`.claude/settings.json`](.claude/settings.json), which the harness kit's `settings sync` writes from [`harness.config.ts`](harness.config.ts) (Claude Code, below): they deny the git and GitHub commands that lose work, rewrite a pushed branch, skip the git hooks or merge a pull request by auto-merge or GraphQL, publishing a package, and editing the configuration, the settings and the kit's state.

- **Merging.** The owner merges into `main`; an agent may merge a pull request into any other branch. Merge with one plain command that names the pull request's number, `gh pr merge <number>` or `gh api -X PUT repos/microeinhundert/workshop/pulls/<number>/merge`, with no flag but how to merge (`--squash`, `-f merge_method=squash`): the `merge-target` Policy of `harness.config.ts` asks GitHub which branch the pull request merges into, and refuses a merge into `main` and any merge whose target it cannot read (no number, another command or shell syntax around it, `--repo`, `--auto`).
- **A denial is final.** Do not reach a denied command another way (a script, an alias, another tool, another agent), and do not run for an agent what was refused to it: say what you needed, and the user runs it or changes the configuration.
- **Code in files, run by path.** Put a multi-step script, or anything holding a `$` or a backtick, in a file in the scratchpad (with the Write tool) and run it with one plain command: `python3 -I <file>`, `node <file>`, `bash <file>`, `git commit -F <file>`. The shell expands backticks and `$name` inside `python3 -c "…"` before Python sees them. Run Python with `-I`: without it a scratch file named like a standard-library module (`types.py`) shadows that module for every script in the folder.
- **ES modules only, never CommonJS.** No `require`, `module.exports` or `.cjs` anywhere: not in code, workflows and docs, nor in a one-off command or a scratch script. Run inline Node as `node --input-type=module -e '…'` (there is no module form of `node -p`), write a scratch script as `<file>.mjs`, and read a package's manifest with a JSON import: `import manifest from "<package>/package.json" with { type: "json" }`. Lint reports CommonJS in TypeScript, the `es-modules` Check of `npm run check` in every other file the repository writes, and the `es-module-commands` Policy refuses a Bash command that runs it; a scratch script outside the repository is yours to keep to it.
- **Chain with `&&` after `cd`.** Write `cd <dir> && <command>`, never `cd <dir>; <command>` or the command on the next line: a failed `cd` then stops the line, where the command would otherwise run in the directory the shell was already in.
- **Every path its own word.** Write the files out in the command (`npx vp fmt a.ts b.ts`) or pass a list through `xargs` (`git diff --name-only -- <dir> | xargs npx vp fmt`): the Bash tool runs zsh, which passes an unquoted `$FILES` holding several paths as one argument, so `vp fmt` stops with "Expected at least one target file" and lint checks a file that is not there.
- **Search with the Grep tool or `git grep`.** In the agent's Bash, `grep` is a shell function of Claude Code that runs ugrep, which stops with a `regex_error` ("mismatched ( )", "invalid repeat") on an unescaped `)` or `{` that GNU and BSD grep take as a literal (`grep -E 'call)'`, `grep -E 'a{'`); escape them (`\)`, `\{`) or run `/usr/bin/grep`.
- **A long wait in the background.** The harness moves a foreground `sleep` of more than about 180 s to the background, and the call returns before what it waited for is done. Start a long run with the Bash tool's `run_in_background`, which reports when it exits, and wait on a condition with the Monitor tool over a loop that counts its own rounds (`i=0; until [ -e <done-file> ] || [ $i -ge 120 ]; do sleep 15; i=$((i+1)); done`, half an hour at most), since macOS has no `timeout` command; a foreground wait stays within the tool's `timeout` of at most 600000 ms, as `npm run -s check:agent -- wait` does.
- **Edits through the Edit and Write tools.** Change a file's text with them rather than `sed -i`, `perl -pi` or interpreter code, so the edit is reviewable and the kit's `PostToolUse` Policies see it.
- **A declined call.** A prompt's reason reaches you in a system reminder beside the call's result: when the user declined the call, rewrite the part the reason names and run it again, or ask the user what they want instead.

## User interface

Every interface a user sees is held to the **craft bar**: it looks like the work of a professional human designer, built by developers with an eye for detail who went the extra mile, and its UX belongs to the top 1% of the web, a fair rival to Apple's. Design and polish come first: the aim is a user who is delighted, beyond a screen that works.

- **Iterate to the bar.** The first version that works is a draft: look at the rendered result (screenshots at a phone and a desktop width), hold it against the craft bar and rework it until it stands there. A UX compromise that remains is named in the report as an open point. The `impeccable` skill carries the critique and polish passes. Done when no screen and no state is left that a professional designer would send back.
- **Self-explaining.** Two minutes of clicking, tapping and swiping around are enough for a user to understand what the product is for and how it works, with no explanation. Guide with visuals, visual hierarchy and purposeful animation where text would otherwise explain, and give every state (empty, loading, error, done) a visible next step, so no user is left stranded.

The rules beneath the bar:

- **Cards.** One number and one short label, with the details on hover (on focus and tap where there is no pointer); a sentence belongs outside a card.
- **Type.** One typeface on a small scale: 20 px, 16 px and 14 px by default. A further size is added where the content needs one (a display size for a page's headline, a smaller one for a caption or a dense table), each a named step of the scale that is reused wherever it fits. Medium is the default weight and semibold the heaviest.
- **Hierarchy.** Colour creates it; font weight stays as the type rule sets it.
- **Spacing.** Every value comes from the spacing scale.
- **Stability.** Content keeps its place while it loads and changes (reserve the space), and every change of state is eased.
- **Icons.** One icon pack in one weight across the whole product.
- **Motion.** Smooth, and each motion and interaction carries a message, a feeling or feedback.
- **Real content.** Design with real content and real data, from the first draft on.
- **Worst content.** Try to break the interface with the worst content (the longest name, an empty and a huge list, a missing image, a slow connection, the narrowest screen) before the client sees it.

## Agent resources

The agent harness lives here, at the repository root, for agents started anywhere in the repository; a project keeps its own `AGENTS.md`, skills and rules in its folder, and a package may keep its own `AGENTS.md`, each with a `CLAUDE.md` symlink to it. The repository follows the open Agents conventions read by ChatGPT and Codex; Claude Code reads the same files through symlinks (`CLAUDE.md` → `AGENTS.md`, `.claude/skills` → `.agents/skills`, `.claude/agents` → `.agents/agents`). Edit only the canonical files.

- **Skills** in `.agents/skills/`, each described by the front matter of its `SKILL.md`.

  Third-party skills are installed from skills.sh with the skills CLI (`npx skills add`, run from the repository root), never copied in by hand; [`skills-lock.json`](skills-lock.json) pins them and [`.agents/VENDORED.md`](.agents/VENDORED.md) lists their sources, licenses and the install, pin and update commands. Do not edit them; reinstall or update them through the CLI. `effect` and `effect-ui` are the repository's own playbooks of the stack; a project's skills add its exemplars. The ChatGPT Sites skill comes with the Sites plugin in ChatGPT and Codex and is not installed here.

  The `impeccable` skill's launcher (`.agents/skills/impeccable/scripts/impeccable`) runs a program the owner installed on the Mac, in `~/.impeccable`, with its usage reporting off. An agent may run it, naming the app it asks about (`context` answers `TARGET_SELECTION_REQUIRED` without one). An agent never signs it in, updates it or turns its reporting on (`login`, `update`, `health`, `telemetry on`), and where the program is missing, as in a cloud session, it reads the skill's files directly and fetches nothing, as the skill's own "Launcher unavailable" says.

- **Rules**: the vendored Cloudflare Workers rule [`.agents/rules/cloudflare-workers.md`](.agents/rules/cloudflare-workers.md), pinned in `.agents/VENDORED.md`, and the repository's own [`.agents/rules/effect-ui.md`](.agents/rules/effect-ui.md): read it before building a notification, menu, popover, picker, tabs, accordion, switch, form validation or motion, to build on the `@effect/ui-kit` component it names, or the design-system primitive a project's own rule names.

- **Agents** in `.agents/agents/`, one Markdown file each (name, description, tools, model and effort in its front matter, its instructions below):
  - [`orchestrator`](.agents/agents/orchestrator.md) (a Fable model) is the session that plans with the owner and hands work to the others. It runs as the main session, since a subagent has no owner to interview: start it with `claude --agent orchestrator` (its file then takes the place of Claude Code's own system prompt, and this file still loads). A session started another way that comes to hand work to agents reads that file first and follows it: it holds which agent takes which ticket, the hand-off, the review and the merge.
  - [`builder`](.agents/agents/builder.md) (an Opus model) builds a ticket that needs design judgement, and all visual and 3D work; [`worker`](.agents/agents/worker.md) (a Sonnet model) makes a change that is already decided.
  - [`researcher`](.agents/agents/researcher.md) (an Opus model) answers a question from primary sources and writes the note; [`mapper`](.agents/agents/mapper.md) (a Sonnet model) maps code.
  - [`verifier`](.agents/agents/verifier.md) (a Sonnet model) runs the gates of a merged tip and pastes their output; [`effect-auditor`](.agents/agents/effect-auditor.md) (an Opus model) audits a change to Effect code.

  An agent file pins its model by ID and is the only instruction that names one, since the Agent tool takes only a family's alias. A session lists a new agent file from its next turn on, and keeps the definition of an agent it already listed until it starts again.

  **Channels.** Every agent but the orchestrator reaches the orchestrator the same way:
  - **The report** goes through `SubagentHandback`, once, as the agent's last step. Text written at the end of a run is not delivered, whatever Claude Code's own notes to the agent say.
  - **A question or a blocker mid-task** goes to the orchestrator with `SendMessage` and `to: "main"`, which reaches it also from an agent that another agent started; its first line is a whole sentence that says what is asked. Where the tool is deferred, load it with `ToolSearch` (`select:SendMessage`). The agent goes on with what does not hang on the answer, which arrives as a message at a later tool call. It is for what the orchestrator must decide or know now, never for progress.
  - **The orchestrator is the adviser**, on a Fable model: a question the ticket and the spec leave open is put to it and never guessed.
  - **A message from the orchestrator** arrives the same way, mid-task. It is the orchestrator's word and changes the brief; it is not the owner's approval of anything.
  - **Where no answer comes**, the agent stops the part that hangs on it, finishes the rest and reports the question; the orchestrator answers it and resumes the agent.
  - **Claude Code's advisor**, where the owner has set one (`/advisor fable`; Claude Code retires it on 5 January 2027 unless `CLAUDE_CODE_ENABLE_DEPRECATED_ADVISOR=1` is set) and an agent's tools hold `advisor`, may take a hard call first: the tool takes no input and reads the agent's transcript, so the question is written before the call.

  **The Effect audit.** Every change that writes or changes Effect code, in any package and whoever wrote it, is reviewed by `effect-auditor`, scoped to that change's diff, before it reaches the session's branch; its findings that do not hold or hold partially are fixed in the same change, by whoever wrote it:
  - **A `builder`** starts the auditor on its own diff before it commits, and reports the verdict.
  - **A `worker`** starts no agent: the orchestrator runs the audit on the worker's commit before the merge, and sends the findings back to it.
  - **A session that writes Effect code itself** runs the audit before it commits.

  The audit runs at most twice on one change, which bounds its cost and not the code's quality:
  - **Scope.** Brief it with the diff as a file and the worktree that holds the changed files, never the package (the auditor has no shell, so it cannot read a range itself), and resume the same auditor for the second round (it keeps what it read), on the fixes of the first alone.
  - **Fix the kind, not the case.** Where a finding is one of a kind (a second input the same rule lets through), the fix changes the design that lets the kind through, such as a list of what is allowed in place of a list of what is refused, so the next round has nothing of that kind left to find.
  - **After the second round.** A finding that is wrong for code the workspace has is still fixed before the merge. A finding about a case no code of the workspace reaches is filed as an issue and fixed as a papercut ([Papercuts](#papercuts)), and the change merges.

  Also run it before relying on the playbook for a new pattern.

  **Skills for an agent with no user.** A subagent that builds a ticket has no user to ask, so where the vendored `tdd` skill says to confirm the seams with the user, it chooses the seams itself from the ticket and the code, writes them down, and still goes red first: each test fails for the missing behaviour before the code that passes it. An agent without the Skill tool reads `.agents/skills/tdd/SKILL.md`.

  Its report names each seam it chose, what it catches and what it misses, so the orchestrator can question the choice; a change to existing behaviour that no seam could reach is said so, never tested after the code in silence.

  A test-only follow-up, for code already committed, cannot fail for missing behaviour: it proves each test's sensitivity by breaking the code it covers once (revert the line, flip the condition), watching the test fail for that reason and restoring the code, and its report names the break per test, or says the test's sensitivity is unverified where no break was tried.

  The `researcher` is the background agent the vendored `research` skill speaks of: it does the reading itself, in the foreground, and writes the findings file where and as the skill describes, from primary sources, each claim cited, saved where the repository keeps such notes.

  Both skills stay as installed (`.agents/VENDORED.md`).

- **MCP servers**, configured in [`.codex/config.toml`](.codex/config.toml) (Codex and ChatGPT agents) and [`.mcp.json`](.mcp.json) (Claude Code); keep both in sync, since the formats differ and cannot be symlinked: `openai-docs` (ChatGPT Sites, plugins, Codex), `cloudflare-docs` (Workers, R2, Wrangler) and `effect-docs` (Effect) for current documentation, and `codegraph` for the code itself.

- **CodeGraph** ([`@colbymchenry/codegraph`](https://github.com/colbymchenry/codegraph), a pinned root devDependency) indexes every package's symbols, calls and imports into `.codegraph/`, which stays local and updates itself on every file change while its MCP server runs. A `SessionStart` hook in `.claude/settings.json` syncs the index at every session start and tells the agent to ask CodeGraph first; a CLI query without the MCP server reads the index as it is, so sync with `npx codegraph sync` after editing files.
  - Build it once per checkout with `npx codegraph init --yes` from the repository root.
  - A git worktree starts without an index, and the MCP server answers for the checkout it was started in, which for a worktree agent is the main checkout: the `PreToolUse` hook keeps such an agent to its worktree's own index.
  - It refuses a `codegraph_explore` call without `projectPath: "<worktree>"`; with it, it starts `npx codegraph init --yes` in the worktree in the background where the worktree has no index yet (after `npm ci`; about 20 s, calls refused meanwhile, so search without CodeGraph until then), and otherwise syncs the worktree's index before the call, since no MCP server watches it.
  - A CLI query in the worktree still needs `npx codegraph sync` after editing files.
  - For structural questions (how something works, what calls a function, what a change would break), ask CodeGraph before grepping and reading files: the `codegraph_explore` MCP tool, or `npx codegraph explore "<question>"` where the MCP tool is not available.
  - `npx codegraph callers`, `impact` and `affected` answer narrower questions; `npx codegraph help` lists them all.

- **everystate** ([`everystate`](https://github.com/mattzcarey/everystate), a pinned root devDependency) is a TLA+ model checker with TLC's command line, output and exit codes, and needs no Java. Use it through the `formal-verification` skill to model-check a design (races, retries, leases, queues, state machines) before or alongside its code: `npx everystate path/to/Spec.tla` reads `Spec.cfg` next to the spec, and `-json` prints one result object for scripts. Give the spec a path with a folder in it, run from the repository root or the package (`npx everystate <package>/tooling/models/Spec.tla`, or an absolute path): a bare `Spec.tla` or `./Spec.tla` run from the spec's own folder fails with `error reading the configuration file Spec.cfg: File not found`, and a relative `-config` does not help there; `-config` takes an absolute path.
  - everystate evaluates both operands of `A \/ B` where a guard sits among the conjuncts of an action (`Next`), (an invariant or an `IF` condition it short-circuits), where TLC is reported to stop at the first true operand, so `l.by = Ghost \/ ~alive[l.by]` fails with `Attempted to apply tuple … to non-integer argument Ghost`; write `IF l.by = Ghost THEN TRUE ELSE ~alive[l.by]`, which both evaluate the same.
  - The `formal-verification` skill is vendored and says none of this.

- **Turborepo** (a pinned root devDependency) may differ from what you know: before changing `turbo.json` or a `turbo` command, read `node_modules/turbo/docs/README.md` and the pages of `node_modules/turbo/docs/` it points to, which match the installed version.

- **Claude Code** settings are in [`.claude/settings.json`](.claude/settings.json). Its hooks run the harness kit the root `package.json` declares (its project's `AGENTS.md` describes it) with the Policies of [`harness.config.ts`](harness.config.ts) (the permission rules, the session-start checks and a project's stop checks); the deny rules `settings sync` writes keep an agent from editing both files, so a person changes the configuration, runs the kit's `settings sync` command and commits both, since CI runs the root's `settings:check` task.
  - The root `prepare` script builds the kit on every `npm ci`.
  - Install with `npm ci --prefix <repository root>`, the root as an absolute path (the hook's messages print it), which installs the whole repository from any folder; a bare `npm ci` belongs only in the root, since from a workspace folder npm installs that workspace alone and removes the kit, and the hooks then print a note and do not run (the permission rules still hold) until this install.
  - A session start that finds `node_modules` out of step with `package-lock.json` says so with the same command.
  - Project hooks fire inside subagents too, and a Policy with `agentTypes` runs only for those agents, so an agent file declares no hooks of its own.
  - The `/goal` grader reads only the transcript, which is why the verifier pastes real output.

  Run long tasks with `claude -p '/goal <criteria>, or stop after 20 turns'`.

- **Worktree agents** point git at their own worktree by an absolute path. Set a worktree up in this order (the worktree checks, `workspace-links` and `worktree-health` in `harness.config.ts`, run at a session start, and for an agent in a worktree, which gets no session start of its own, once at its first Bash or editing call from the worktree, as context on that call; a mark per check in the worktree's git dir keeps them to once per worktree):
  1. **Base.** A worktree can start far behind the session's branch, and the checks warn when its HEAD is neither the main checkout's HEAD nor a descendant of it. Bring it up with `git -C <worktree> merge --ff-only <sha>`, reading the session tip as `git -C <worktree> rev-parse <session branch>` (the branch refs are shared, while the guard refuses `git -C` on the main checkout; `reset --hard` may be refused, and the branch cannot be checked out while the main checkout holds it). A worktree that started on `origin/main` after it moved is diverged from the session branch and the fast-forward fails: it holds no work yet, so start a branch on the session tip with `git -C <worktree> switch -c <new-branch> <session-sha>`.
  2. **Install.** Run `npm ci --prefix <worktree>` (the same install aimed at the worktree, from any folder), never a symlink of `node_modules` to the main checkout: a symlink makes lint and tests load the main checkout's copy of every workspace package, so an edited lint rule is not the one that runs (the checks warn about it). Start it only while no other install and no root `npm run check` runs, since two memory-heavy steps side by side get the install killed for memory without a message (#1511). A killed install (its log may look finished) leaves packages such as `node_modules/effect` without their `package.json` and the kit without its `dist/`: the type check may still pass while tests fail with `ERR_MODULE_NOT_FOUND` or `Cannot find package`; run `npm ci` again, alone (the checks report such a tree).
  3. **CSS typings.** Run `npx turbo run css:types` once (about 4 s): a worktree starts without the generated `*.module.css.d.ts` typings, and the gates bury real reports under TS2307 errors. After merging a branch that adds or changes a `*.module.css`, run `npx turbo run css:types --force`, since the typings are gitignored and the cached task does not see the new classes (`Property 'x' does not exist`).
  4. **Gates.** Run no gate (`npx vp fmt`, lint, tests) before steps 1 to 3 are done: until then they resolve `vite-plus` and its configuration from another install up the tree, and their output may come from a different formatter version.

  The points that hold throughout:
  - **Git under the guard.** An agent the harness started in a worktree (worktree isolation) runs under a guard that refuses git pointed at a directory it cannot verify before the command runs, such as `git -C . log`: give `-C` the worktree's absolute path (`git -C <worktree> <command>`), or run git without `-C` from inside the worktree. The same guard, which is Claude Code's and not the kit's, also refuses a command that only mentions git (a URL, a path, a package name) when it holds an unquoted glob, a `$(…)` or a variable, and a `git clone` into a relative path (#1260): quote every glob and pattern, keep `$(…)` out of such commands, and clone to an absolute path. It has also read a quoted `grep` pattern `"source"` in a compound command as the `source` builtin ("runs a string through source, which can't be verified to stay inside the worktree", #1594): search for that word with the Grep tool. It does not confine an agent of an ordinary session that works in a worktree by path.
  - **Refused compound commands.** They are refused only sometimes: in a probe of such an agent, `cd` combined with other commands, `&&`, `;`, pipes, a quoted heredoc and `python3 -c` all ran (#775), while worktree agents of a later session were refused `cmd && git …` chains, heredocs and `cd && …` with a bare "too complex" error that names neither the construct nor a workaround (#982); when a call is refused, split it into plain commands or a scratchpad script.
  - **Scripts in files.** A script or a commit message goes in a file in the worktree's scratchpad subdirectory and runs with one plain command (`python3 -I <file>`, `git -C <worktree> commit -F <file>`), as "Commands and permissions" (above) says.
  - **Package scripts and lint.** A package's script runs as `npm run -s <script> --prefix <worktree>/<package dir>`, and its changed files are linted the same way, with paths relative to the package: `npm run -s lint --prefix <worktree>/<package dir> -- <files>` (a lint run from the repository root stops, since the root holds no lint configuration).
  - **Format.** Format every changed file in one step from the worktree's root, with root-relative paths (`cd <worktree> && npx vp fmt <files>`, in or outside any package, also a root doc or `.agents/` file); an agent that works in a worktree by path has its Bash directory reset to the main checkout between calls, so a `npx vp fmt <files>` without the `cd` formats the main checkout's copies (#1719), and a `vp fmt` from a repository root that names no file stops (it would rewrite the whole workspace).
    - `vp fmt` refuses a path containing `..` (`PATH must not contain ".."`), so `npx vp fmt ../site/README.md` from inside a package fails and a package's own `fmt` script cannot reach a sibling's file (#1325).
    - Run it after every `lint --fix`, never before: the fix of `house/require-multiline-objects` only breaks the line after the opening brace (`fileSystem.makeDirectory(path, {` and `recursive: true })` on the next line) and leaves the closing brace, the trailing comma and the indentation of the rest to the formatter, which no lint fix can reproduce (the layout is oxfmt's), so a file left by `--fix` fails `fmt:check` until `vp fmt` has run (`npm run lint:fix` in `packages/oxlint-config` formats the result itself; #1505).
  - **CodeGraph.** Query it with `projectPath` set to the worktree; the hook builds and syncs the worktree's own index (CodeGraph, above).
  - **Shelving work.** Shelve unfinished work as a commit on a scratch branch (`git -C <worktree> switch -c <branch>-shelf`, commit, switch back), not in the stash: every worktree of the repository shares one stash, so a `git stash pop` takes whichever agent's entry is on top, and `GIT_SAFETY` denies it. Take an entry back with `git stash apply <hash>`, which keeps it.
  - **Where to write.** Write only inside the worktree: an absolute `cd` into the main checkout edits files the session and other agents are working on. Agents share one scratchpad, so keep scratch files in a subdirectory named after the worktree's branch.
  - **A worktree is its agent's alone.** The desktop app refuses Edit and Write in a worktree to every agent but the one it was made for, and a refused edit stops all writing there, by any tool (#2803). Reuse a kept worktree only by resuming that agent (`SendMessage` to its id, which also works after the session restarted); a new agent gets a new worktree, by being started with worktree isolation. A hand-off to another session passes branches, never worktrees, and says who removes the old ones.
  - **The main checkout's install.** Never run `npm ci` (or delete `node_modules`) in the main checkout while subagents read it: the install empties `node_modules` for minutes, and until it ends the kit's hooks print a note and do not run for any agent there (#1477), so the session-start checks, the record of edits the stop checks judge and the stop checks are skipped and the agents' tests fail on missing packages; an agent that meets the note waits for the install to finish and retries.
  - **Disk.** Each worktree's `node_modules` takes about 1.8 GB and finished worktrees are never pruned, so the checks report the free disk space and each registered worktree's install size below 10 GiB free: once a worktree's commits are on the session branch, remove the worktree (`git worktree remove --force <worktree>`, then `git worktree prune`), or at least its `node_modules` (`rm -rf <worktree>/node_modules`).

## The owner's Mac

A session on the owner's Mac (a Mac Studio with an M2 Max) shares one machine with every other session and every subagent there, and plans its parallel work by what that machine carries; a cloud session has its own machine, and none of this holds for it.

- **Cores: 12** (8 performance, 4 efficiency). A **saturating step** takes all of them by itself: a root `npm run check`, a native build, a native lint run (a compiler or linter per core). Saturating steps side by side share the cores, so each takes as many times longer as there are of them.
- **Memory: 32 GiB**, with 10 GiB of swap. A native compiler takes up to 1.4 GiB, so one saturating step can hold half the memory, and two memory-heavy steps side by side get one of them killed without a message (Worktree agents, step 2).
- **Disk: 460 GiB**, most of it in use: read what is free with `df -g /System/Volumes/Data` before starting an agent in a new worktree. A worktree costs about 2 GiB for its install, and a project's build products come on top (its `AGENTS.md` says how much), so give a follow-up to the agent whose worktree it builds on, resumed (Worktree agents, "A worktree is its agent's alone"), and remove a finished worktree before starting a new one (Worktree agents, "Disk").
- **How many agents.** Start at most three agents that build or test, and read `uptime` before starting another: add one while the one-minute load average is under 24 (two per core), and none above it. An agent that only reads (`mapper`, `researcher`, an audit) does not count. Seven agents that built and tested side by side held the load average between 67 and 110 for a night, with 9 of the 10 GiB of swap in use, and each spent most of its turns waiting for a step to end (#2521).
