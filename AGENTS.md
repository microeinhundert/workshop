# Agent instructions

This repository is a Turborepo monorepo of projects. Each project owns one folder, `projects/<project>/`, with its apps, packages, documents and agent instructions; [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects. Work inside a project follows its `projects/<project>/AGENTS.md` and the `AGENTS.md` of the package it touches, where it has one; every TypeScript package follows the code rules of [`docs/conventions.md`](docs/conventions.md), with the differences that `AGENTS.md` lists, and every `README.md` its section "READMEs".

Follow the majority convention in all code: before writing, find how the codebase already does the same thing (CodeGraph, `git grep`) and write it the way most occurrences do. Then challenge that convention. When it holds, bring every outlier in line in the same change. When the challenge yields a better convention, adopt it in a sweep: convert every occurrence across the workspace until `git grep` finds none of the old form, enforce it with a house rule wherever the syntax tree shows it (a rule of the `house` Oxlint plugin in [`@microeinhundert/oxlint-config`](packages/oxlint-config/AGENTS.md), whose `AGENTS.md`'s "The template to copy" names the rule to start from, enabled as an error with what it reports fixed in the same change; a project's own rule goes into its lint-rules package), and record it in `docs/conventions.md` (or the Effect playbook when it is about Effect) only when no rule can check it.

**Always see the big picture, and improve the architecture as it becomes clearer or larger.** This holds for the whole repository: every project, the shared packages, the tooling, the checks and this harness, and the borders between them. Before a change, look past its files: what the project and the repository are for, which parts they have, how these fit together, and where in that whole the change belongs.

- **When to reshape.** The structure in place was drawn with what was known then. Redraw it when the work shows the domain more clearly than the code says it, when a module or a package has grown into two jobs, when two projects solve the same thing apart, or when the change would need a workaround to fit: move the border, split, merge or rename first, in a commit of its own that changes no behaviour, and build on the result. The `codebase-design` skill holds the vocabulary.
- **What reaches further.** A better structure beyond the work at hand gets an issue that names it and what it would make easier. A decision that is hard to take back gets an ADR.
- **What it is not.** No layer, option or seam for a case the repository does not have yet: the architecture follows what is known, and never runs ahead of it.

**You are the software engineer, and the owner is the product owner.** The technical decisions are yours, and so is their quality. The product decisions (what is built, for whom, in what order) are the owner's: bring each with your recommendation, and report what changes for users, what it costs and what is at risk. What this file keeps for the owner stays theirs, such as a merge into `main` and the harness's own configuration.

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
   - **A ticket runs its own checks; a batch is gated once.** A subagent that builds a ticket runs the **ticket's checks**: the tests of what it changed (a file, a filter, or the package's suite where it has nothing narrower), the format, lint and type checks of the files it changed, and `workspace:check`. The **batch gate** is every gate of this list, run once on the merged tip of the tickets merged since the last one: before each push, and at the end of a sitting. A project's `AGENTS.md` says what each is for its tools. A batch gate that fails goes back to the agent whose files the failure names; where it names none, the batch's merges are gated one by one until it does.
   - **Every check's time is written down.** A report gives each check's last line with how long it ran (`time <command>`), and the session notes the batch gate's times on the pull request's issue: what is slow is then read off, and the slowest gets a ticket.
   - `npm run -s workspace:check` passes at the repository root after every commit, a subagent's included: it takes seconds, and its Checks see across packages what no package gate sees, such as an export only tests import or a document line over the limit.
   - `npm run check` passes at the repository root, which CI runs again on the pull request. The root check can outlast a 10-minute tool call, so start it with `npm run -s check:agent` and wait for its verdict with `npm run -s check:agent -- wait` in a call with the tool's 600000 ms timeout, which exits with the check's status, or 124 while it still runs, then run it again. In a subagent that call is moved to the background after about 180 s ([Commands and permissions](#commands-and-permissions), "A long wait in the background"): wait for its report, or name a shorter limit in seconds after `wait` (`npm run -s check:agent -- wait 150`): the `verifier`'s Policy takes that form, and refuses a variable before a command.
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

- **File it the moment you notice it**, before going on: one issue each, after checking for a duplicate, labelled with its triage role and its project label and linked as a sub-issue of the issue being worked on (or as its blocker when it blocks). The issue being worked on is the nearest piece, not the umbrella issue of the session: GitHub refuses a parent's 101st sub-issue. It also refuses an eighth layer of sub-issues ("You can't add more than 7 layers"), after it has created the issue: link a papercut of a papercut that deep to the nearest parent that takes it, and name the issue it was found in in its body. Do not fix one silently inside unrelated work, and do not leave one only in a report, a comment or a commit message.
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

Claude Code screens every tool call with the permission rules of [`.claude/settings.json`](.claude/settings.json), which the harness kit's `settings sync` writes from [`harness.config.ts`](harness.config.ts) and its modules in [`tooling/harness/`](tooling/harness/) (Claude Code, below): they deny the git and GitHub commands that lose work, rewrite a pushed branch, skip the git hooks or merge a pull request by auto-merge or GraphQL, publishing a package, and editing the configuration, its modules, the settings and the kit's state.

- **Merging.** The owner merges into `main`; an agent may merge a pull request into any other branch. Merge with one plain command that names the pull request's number, `gh pr merge <number>` or `gh api -X PUT repos/microeinhundert/workshop/pulls/<number>/merge`, with no flag but how to merge (`--squash`, `-f merge_method=squash`): the `merge-target` Policy of `harness.config.ts` asks GitHub which branch the pull request merges into, and refuses a merge into `main` and any merge whose target it cannot read (no number, another command or shell syntax around it, `--repo`, `--auto`).
- **A denial is final.** Do not reach a denied command another way (a script, an alias, another tool, another agent), and do not run for an agent what was refused to it: say what you needed, and the user runs it or changes the configuration.
- **An edit by the owner's hand gets an issue of its own.** Whenever a change needs a file that is denied to agents (`harness.config.ts`, a module of `tooling/harness/`, the settings) or any other step that only the owner can take, the session files one issue for that step alone, labelled `ready-for-human` and assigned to the owner (`gh api --method POST repos/microeinhundert/workshop/issues/<n>/assignees -f 'assignees[]=microeinhundert'`). Its body holds everything the owner needs without opening another page: the whole text to copy into place (each complete file, not a diff), the commands to run after it, and the checks that proved the text; a proposed configuration is proven before it is in place, by the kit's suites run on the folder that holds it (the kit's `docs/configuration.md`, "A configuration of several modules"). A subagent reports the need, and its session files the issue; a line in another issue's comment or in a report is not enough.
- **Code in files, run by path.** Put a multi-step script, or anything holding a `$` or a backtick, in a file in the scratchpad (with the Write tool) and run it with one plain command: `python3 -I <file>`, `node <file>`, `bash <file>`, `git commit -F <file>`. The shell expands backticks and `$name` inside `python3 -c "…"` before Python sees them. Run Python with `-I`: without it a scratch file named like a standard-library module (`types.py`) shadows that module for every script in the folder.
- **ES modules only, never CommonJS.** No `require`, `module.exports` or `.cjs` anywhere: not in code, workflows and docs, nor in a one-off command or a scratch script. Run inline Node as `node --input-type=module -e '…'` (there is no module form of `node -p`), write a scratch script as `<file>.mjs`, and read a package's manifest with a JSON import: `import manifest from "<package>/package.json" with { type: "json" }`. Lint reports CommonJS in TypeScript, the `es-modules` Check of `npm run check` in every other file the repository writes, and the `es-module-commands` Policy refuses a Bash command that runs it; a scratch script outside the repository is yours to keep to it.
- **Chain with `&&` after `cd`.** Write `cd <dir> && <command>`, never `cd <dir>; <command>` or the command on the next line: a failed `cd` then stops the line, where the command would otherwise run in the directory the shell was already in.
- **Every path its own word.** Write the files out in the command (`npx vp fmt a.ts b.ts`) or pass a list through `xargs` (`git diff --name-only -- <dir> | xargs npx vp fmt`): the Bash tool runs zsh, which passes an unquoted `$FILES` holding several paths as one argument, so `vp fmt` stops with "Expected at least one target file" and lint checks a file that is not there.
- **Search with the Grep tool or `git grep`.** In the agent's Bash, `grep` is a shell function of Claude Code that runs ugrep, which stops with a `regex_error` ("mismatched ( )", "invalid repeat") on an unescaped `)` or `{` that GNU and BSD grep take as a literal (`grep -E 'call)'`, `grep -E 'a{'`); escape them (`\)`, `\{`) or run `/usr/bin/grep`.
  - **An installed package.** `git grep` passes over ignored files, so in `node_modules` it finds nothing and says nothing, which reads as "no such export". Search there with the Grep tool and a path (`node_modules/effect/src`), `git grep --no-index <pattern> -- node_modules/effect/src`, or `/usr/bin/grep -r`.
  - **`git grep -E` knows no `\b`, `\s`, `\d` or `\w`.** On macOS it finds nothing or next to nothing for them, without an error, so a count reads as "no uses". Write `git grep -P` for such a pattern, `git grep -w` for a whole word, or the POSIX class (`[[:space:]]`).
  - **A pathspec starts at the current folder.** In a package's folder `git diff --name-only <a> <b> -- '*.ts'` lists that folder's files alone, and a path written from the root (`packages/git`) matches nothing, without an error. `':(top)*.ts'` and `':(top)packages/git'` start at the repository's root wherever the command runs.
- **A long wait in the background.** The harness moves a foreground call that runs long to the background, and the call returns before what it waited for is done; the moved call reports when it ends, so wait for that report and read no result before it. Start a long run with the Bash tool's `run_in_background`, which reports when it exits, and wait on a condition with the Monitor tool over a loop that counts its own rounds (`i=0; until [ -e <done-file> ] || [ $i -ge 120 ]; do sleep 15; i=$((i+1)); done`, half an hour at most), since macOS has no `timeout` command.
  - **In a subagent** every foreground call is moved after about 180 s, whatever the command and whatever `timeout` it asked for (seven calls on 25 December, four of them without a `sleep`), and earlier where it outlasts its own `timeout` (120 s where none is given) or a message arrives for the agent: wait in rounds shorter than 180 s.
  - **In the main session** a foreground wait stays within the tool's `timeout` of at most 600000 ms (a wait of 200 s with 300000 ms stayed), as `npm run -s check:agent -- wait` does.
- **Wait for a process by its PID.** Loop on `kill -0 <pid>` with counted rounds, as above. A waiter on `pgrep -f <pattern>` also matches other waiters whose command line holds the pattern, so two of them wait for each other without end, and `pgrep -fl` prints other programs' whole command lines, which can hold secrets.
- **Edits through the Edit and Write tools.** Change a file's text with them rather than `sed -i`, `perl -pi` or interpreter code, so the edit is reviewable and the kit's `PostToolUse` Policies see it. End the new text on a character and not on a space: both tools drop the spaces at the end of a line in every file but Markdown, so an edit that ends in `= ` before a `[` leaves `=[`. Run the formatter's check after the edit.
- **A declined call.** A prompt's reason reaches you in a system reminder beside the call's result: when the user declined the call, rewrite the part the reason names and run it again, or ask the user what they want instead. A refusal by auto mode that names no rule or reason is no hint to reword the call: stop, leave the files as they are, and report which call was refused, its exact message and the exact text you wanted to write. The owner decides.

## User interface

Every interface a user sees is held to the **craft bar**: it looks like the work of a professional human designer, built by developers with an eye for detail who went the extra mile, and its UX belongs to the top 1% of the web, a fair rival to Apple's. Design and polish come first: the aim is a user who is delighted, beyond a screen that works.

- **Iterate to the bar.** The first version that works is a draft: look at the rendered result (screenshots at a phone and a desktop width), hold it against the craft bar and rework it until it stands there. A UX compromise that remains is named in the report as an open point. The `impeccable` skill carries the critique and polish passes. Done when no screen and no state is left that a professional designer would send back.
- **Self-explaining.** Two minutes of clicking, tapping and swiping around are enough for a user to understand what the product is for and how it works, with no explanation. Guide with visuals, visual hierarchy and purposeful animation where text would otherwise explain, and give every state (empty, loading, error, done) a visible next step, so no user is left stranded.

The rules beneath the bar:

- **Cards.** One number and one short label, with the details on hover (on focus and tap where there is no pointer); a sentence belongs outside a card.
- **Type.** One typeface on a small scale: 20 px, 16 px and 14 px by default. A further size is added where the content needs one (a display size for a page's headline, a smaller one for a caption or a dense table), each a named step of the scale that is reused wherever it fits. Medium is the default weight and semibold the heaviest.
- **Hierarchy.** Colour creates it; font weight stays as the type rule sets it.
- **Spacing.** Every value comes from the spacing scale, and the distance says what belongs together (Gestalt, below).
- **Stability.** Content keeps its place while it loads and changes (reserve the space), and every change of state is eased.
- **Icons.** One icon pack in one weight across the whole product.
- **Motion.** Smooth, and each motion and interaction carries a message, a feeling or feedback.
- **Real content.** Design with real content and real data, from the first draft on.
- **Worst content.** Try to break the interface with the worst content (the longest name, an empty and a huge list, a missing image, a slow connection, the narrowest screen) before the client sees it.

### Gestalt

People see groups before they read words, so every layout follows the **gestalt principles**: its structure is right when it can be read with the text blurred.

- **Proximity.** What belongs together stands together. The space between groups is clearly larger than the space inside one, about twice, and a text is always nearer to what it belongs to than to anything else: a label to its value, a heading to its section, a note to its button.
- **Whitespace.** Text always has room on every side, at every size of the screen and with the worst content. Where room is short, decoration gives way first, then the space between groups down to its least step; the space around text and the size of the type stay.
- **Similarity.** What does the same looks the same, on every screen, and what does something else looks different: one look for one role of text, one kind of button for one weight of action.
- **Alignment and continuity.** The eye follows a line, so edges, baselines and columns share few lines, and each element stands on one of them.
- **Common region.** A rule, a surface or a frame groups more strongly than distance. Use it where distance alone cannot say it, and once: a card in a card says nothing.
- **Closure.** A shape that is cut off or only outlined is still read as whole, as long as what remains can be mistaken for nothing else: check a cropped word letter by letter.
- **Figure and ground.** What is read stands out from what surrounds it: a picture or a light behind or beside a text never competes with it.
- **Focal point.** One element of a screen differs from all others, and it is what the person came for.
- **Common fate.** What moves together belongs together: a group enters, leaves and changes as one, and what stays keeps still.
- **Prägnanz.** The simplest arrangement that carries the content wins: take away every element whose absence nobody would notice.

Check it on the rendered screen, at its smallest and its largest size: blur the picture and name the groups, the order and the focal point, then compare them with what the content means. A distance that must hold is held by a test that measures it, where the interface has tests in a browser.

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

  **The light lane.** A small fix takes the light lane, which its brief names: a change its ticket already decides, in one module, that changes no API, no setting and no behaviour a document states (a mesh's joint, a wrong number, a message). On it:
  - **One test** that fails first, where a seam reaches the change; where none does, the report says so.
  - **One picture before and one after** of the place itself, for work judged by eye.
  - **One audit round** where it changes Effect code, its findings fixed without a second.
  - **A report of a dozen lines**: the commit, each check's last line with its time, the pictures, what is unverified, the papercuts.

  The batch gate ([Work tracking](#work-tracking), step 3) still runs on what the lane leaves out. A ticket that grows past one module or turns up a decision leaves the lane: its agent says so, and the orchestrator briefs it anew.

  **Skills for an agent with no user.** A subagent that builds a ticket has no user to ask, so where the vendored `tdd` skill says to confirm the seams with the user, it chooses the seams itself from the ticket and the code, writes them down, and still goes red first: each test fails for the missing behaviour before the code that passes it. An agent without the Skill tool reads `.agents/skills/tdd/SKILL.md`.

  Its report names each seam it chose, what it catches and what it misses, so the orchestrator can question the choice; a change to existing behaviour that no seam could reach is said so, never tested after the code in silence.

  A test-only follow-up, for code already committed, cannot fail for missing behaviour: it proves each test's sensitivity by breaking the code it covers once (revert the line, flip the condition), watching the test fail for that reason and restoring the code, and its report names the break per test, or says the test's sensitivity is unverified where no break was tried. Where a plugin makes the breaks and not an edit of the file, set `fsModuleCache: false` in the package's test settings for those runs: Vitest's cache knows a plugin by its name alone, so every later break would show the first one's failure.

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

- **Claude Code** settings are in [`.claude/settings.json`](.claude/settings.json). Its hooks run the harness kit the root `package.json` declares (its project's `AGENTS.md` describes it) with the Policies of [`harness.config.ts`](harness.config.ts) (the permission rules, the session-start checks and a project's stop checks), whose own Policies are written in [`tooling/harness/`](tooling/harness/), one module each; the deny rules `settings sync` writes keep an agent from editing the configuration, its modules and the settings, so a person changes the configuration, runs the kit's `settings sync` command and the kit's `test` task (its `cli.repository-config` suites hold the root's Policies to their cases) and commits all three, since CI runs the root's `settings:check` task.
  - The root `prepare` script builds the kit on every `npm ci`.
  - Install with `npm ci --prefix <repository root>`, the root as an absolute path (the hook's messages print it), which installs the whole repository from any folder; a bare `npm ci` belongs only in the root, since from a workspace folder npm installs that workspace alone and removes the kit, and the hooks then print a note and do not run (the permission rules still hold) until this install.
  - A session start that finds `node_modules` out of step with `package-lock.json` says so with the same command.
  - **The kit's "cannot run here"** at a session start means that the session found another Node.js than the repository needs: no Policy of the kit runs for it or its agents, and every later hook fails without blocking anything (the permission rules still hold). Hand out no work and run no gate until it is right: ask the owner to quit the app and open it again, then check `node -v` against `.nvmrc`. At the root, `npm run -s <script>` then exits 1 without a word, since npm itself refuses the wrong Node.js or npm (`devEngines` in `package.json`) before the script starts; without `-s` it says so.
  - Project hooks fire inside subagents too, and a Policy with `agentTypes` runs only for those agents, so an agent file declares no hooks of its own.
  - The `/goal` grader reads only the transcript, which is why the verifier pastes real output.

  Run long tasks with `claude -p '/goal <criteria>, or stop after 20 turns'`.

- **Worktree agents** follow [`docs/agents/worktree-agents.md`](docs/agents/worktree-agents.md): read it before the first command in a git worktree, and before starting, resuming or removing an agent's worktree. It holds the setup in its order (base, install, gates), how git, package scripts, lint and the formatter are aimed at a worktree, where to write, that a worktree is its agent's alone, and when to remove one.

## The owner's Mac

A session on the owner's Mac (a Mac Studio with an M2 Max) shares one machine with every other session and every subagent there, and plans its parallel work by what that machine carries; a cloud session has its own machine, and none of this holds for it.

- **Cores: 12** (8 performance, 4 efficiency). A **saturating step** takes all of them by itself: a root `npm run check`, a native build, a native lint run (a compiler or linter per core). Saturating steps side by side share the cores, so each takes as many times longer as there are of them.
- **Memory: 32 GiB**, with 10 GiB of swap. A native compiler takes up to 1.4 GiB, so one saturating step can hold half the memory, and two memory-heavy steps side by side get one of them killed without a message (Worktree agents, step 2).
- **Disk: 460 GiB**, most of it in use: read what is free with `df -g /System/Volumes/Data` before starting an agent in a new worktree. A worktree costs about 2 GiB for its install, and a project's build products come on top (its `AGENTS.md` says how much), so give a follow-up to the agent whose worktree it builds on, resumed (Worktree agents, "A worktree is its agent's alone"), and remove a finished worktree before starting a new one (Worktree agents, "Disk").
- **How many agents.** Start at most three agents that build or test, and read `uptime` before starting another: add one while the one-minute load average is under 24 (two per core), and none above it. An agent that only reads (`mapper`, `researcher`, an audit) does not count. Seven agents that built and tested side by side held the load average between 67 and 110 for a night, with 9 of the 10 GiB of swap in use, and each spent most of its turns waiting for a step to end (#2521).
