# Agent instructions

This repository is a Turborepo monorepo of projects. Each project owns one folder, `projects/<project>/`, with its apps, packages, documents and agent instructions; [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects. Work inside a project follows its `projects/<project>/AGENTS.md` and the `AGENTS.md` of the package it touches, where it has one; every TypeScript package follows the code rules of [`docs/conventions.md`](docs/conventions.md), with the differences that `AGENTS.md` lists.

Follow the majority convention in all code: before writing, find how the codebase already does the same thing (CodeGraph, `git grep`) and write it the way most occurrences do. Then challenge that convention. When it holds, bring every outlier in line in the same change. When the challenge yields a better one:

- **Sweep**: convert every occurrence across the workspace until `git grep` finds none of the old form.
- **Enforce** it as an error wherever the syntax tree shows it, with a rule of the `house` Oxlint plugin in [`@microeinhundert/oxlint-config`](packages/oxlint-config/AGENTS.md) ([template to copy](packages/oxlint-config/docs/adding-a-rule.md#the-template-to-copy)); a project's own rule goes into its lint-rules package.
- **Record** it in the reference of its topic in `docs/conventions/` (or the Effect playbook) only when no rule can check it and the code around it does not show it.

**Always see the big picture, and improve the architecture as it becomes clearer or larger.** This holds for the whole repository: every project, the shared packages, the tooling, the checks and this harness, and the borders between them. Before a change, look past its files: what the project and the repository are for, which parts they have, how these fit together, and where in that whole the change belongs.

- **When to reshape.** The structure in place was drawn with what was known then. Redraw it when the work shows the domain more clearly than the code says it, when a module or a package has grown into two jobs, when two projects solve the same thing apart, or when the change would need a workaround to fit: move the border, split, merge or rename first, in a commit of its own that changes no behaviour, and build on the result. The `codebase-design` skill holds the vocabulary.
- **What reaches further.** A better structure beyond the work at hand gets an issue that names it and what it would make easier. A decision that is hard to take back gets an ADR.
- **What it is not.** No layer, option or seam for a case the repository does not have yet: the architecture follows what is known, and never runs ahead of it.

**You are the software engineer, and the owner is the product owner.** The technical decisions are yours, and so is their quality. The product decisions (what is built, for whom, in what order) are the owner's: bring each with your recommendation, and report what changes for users, what it costs and what is at risk. What these instructions keep for the owner stays theirs, such as the merge of a release and the harness's own configuration.

## What always holds

- **Every change runs through an issue and ends in a pull request.** An agent may merge one into any branch but `main`, and into `main` only a [low-risk](docs/agents/work-tracking.md#a-low-risk-pull-request) one; every other merge into `main` is the owner's.
- **A denial is final.** Do not reach a denied command or edit another way, and do not run for an agent what was refused to it: say what you needed. `harness.config.ts`, its modules in `tooling/harness/` and the settings are the owner's to edit.
- **ES modules only**, never CommonJS, in one-off commands and scratch scripts too.
- **A project's name stays in its folder**, but for the consumption points of [`workspace-checks.config.ts`](workspace-checks.config.ts).
- **Nothing goes to the internet that the task does not need**, and what listens stays on the loopback address: a run, a test or a tool started here has its telemetry off and reaches no live service to prove something (a stand-in on `127.0.0.1` does).
- **The code is the single source of truth.** Self-explanatory code over a comment, a comment over a document, no document over a redundant one. A non-obvious reason, quirk or constraint is a short comment at the code it explains, saying why and not what. Markdown holds only what cannot be read off the code; what a change makes redundant or stale is deleted in that change, not rewritten ([Documentation](docs/conventions/documentation.md)).
- **What users read moves with the public surface.** A change to what users meet (a command or flag, a configuration key, a behaviour a page states) updates the hand-written page of the docs site or the `README.md` that states it, in the same change.
- **A commit's subject and a pull request's title read `type(scope): description`**, the scope left out for a change across the repository; a hook refuses any other commit. The types and scopes: [Commits](docs/conventions/commits.md).
- **One ticket, one session**, which ends when its ticket does. It decides what is technical itself, and asks the owner only when it is blocked, once.
- **`npm run -s workspace:check` passes after every commit**; the root check is CI's, on the pull request.
- **A papercut gets an issue the moment you notice it**, and is left for a session of its own; a subagent puts it in its report.

## Read before you act

Each topic has one file, which holds its rules in full; the line says when it is due. Read the file before the first step it covers, a subagent included, and again after a compaction.

- **Any change to the repository**: [Work tracking](docs/agents/work-tracking.md), the steps of a ticket's session from the issue before the first edit to the merge, when to ask, testing first and papercuts.
- **Work with a product decision still open**: [the planning session](.agents/agents/orchestrator.md), which settles it with the owner, publishes the spec and its tickets, and ends.
- **The owner says that a pull request has merged**: [Work tracking](docs/agents/work-tracking.md#after-a-merge-into-main), before any other work.
- **The first shell command, script or edit of a session**: [Commands and permissions](docs/agents/commands-and-permissions.md), what is refused and why, merging, and the traps of the shell, searching, waiting, editing and shelving work.
- **Any code, test, `package.json` or `README.md`**: [Code conventions](docs/conventions.md), a short core that holds for every change and an index that says when the reference of each topic is due.
- **A change to a published package or to the documentation site**: [Releases](docs/conventions/releases.md), the changeset it needs and how its version comes about.
- **Adding, moving or renaming a workspace, a package or a project, or naming one project outside its folder**: [Repository structure](docs/agents/repository-structure.md).
- **Anything a user sees**: [User interface](docs/agents/user-interface.md), the craft bar, its rules and the gestalt principles. Before a notification, menu, popover, picker, tabs, accordion, switch, form validation or motion, also [`.agents/rules/effect-ui.md`](.agents/rules/effect-ui.md). Before a story or its test, in any workspace, [Working on stories](apps/storybook/AGENTS.md#working-on-stories-in-any-workspace).
- **Any Markdown you write, extend or are about to leave behind**: [Documentation](docs/conventions/documentation.md), where a fact goes, what is deleted and the parts of a README; for a document that instructs an agent, also the `writing-for-agents` skill.
- **Anything a user reads to learn a product** (a page of a docs site, a README's usage, an example): the `writing-user-docs` skill, and for a docs site [what every project's docs hold to](apps/docs/AGENTS.md#what-every-projects-docs-hold-to).
- **Handing work to an agent, being one, or cutting work into pieces that could run side by side**: [Delegation](docs/agents/delegation.md), which agent takes what, when side by side ends sooner, the brief, the channels and the Effect audit.
- **Any change to Effect code**: the `effect` skill, and [the audit](docs/agents/delegation.md#the-effect-audit) before it is committed.
- **A question about how the code hangs together, or a change to skills, rules, hooks, MCP servers, `turbo.json` or an install, or a design to model-check**: [Tools of an agent](docs/agents/tools.md), CodeGraph first.
- **Git in a worktree, or an agent's worktree**: [Worktree agents](docs/agents/worktree-agents.md).
- **Parallel work or a heavy step on the owner's Mac, or a `git` or another `/usr/bin` tool that fails there**: [The owner's Mac](docs/agents/owners-mac.md), which carries at most three sessions or agents that build or test.
- **Being given an issue, asking the owner anything, or telling them anything**: [The loop](docs/agents/loop.md), since the owner works through issues alone: the states, the one signal that an issue needs them, the form of a question, and the dispatcher that starts the sessions.
- **Reading or writing an issue**: [Issue tracker](docs/agents/issue-tracker.md) (GitHub's REST endpoints through `gh api`) and its [Triage labels](docs/agents/triage-labels.md).
- **A commit the hook refused or did not check, or a session branch whose pull request has merged**: [Git workflow](docs/agents/git-workflow.md), which goes on without a force push.
- **A domain term, a glossary or an ADR**: [Domain docs](docs/agents/domain.md), one context per project.
- **A documentation host that a cloud session cannot reach**: [Research sources](docs/agents/research-sources.md).
