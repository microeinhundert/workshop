# harness-kit

The terms of harness-kit, the guardrails around coding agents: the kit (`projects/harness-kit/packages/harness-kit`, published to the npm registry as `@microeinhundert/harness-kit`), the reference harness it is measured against ([`docs/reference-harness/`](docs/reference-harness/)) and its decisions ([`docs/adr/`](docs/adr/), 0008 to 0014, 0016 to 0019, 0028, 0032, 0045 and 0048).

## Language

**Adapter**:
The layer through which harness-kit reaches one outside tool behind a contract (a forge, a tracker, docs, project resolution), in-process or as an executable speaking the JSON protocol; core names only the contract, never the tool.
_Avoid_: Integration, plugin, connector, driver

**Decision**:
What a Policy answers for one hook call: allow, deny, ask, context or block-stop, with a reason that names the fix. The dispatcher merges the Decisions of every matching Policy into one reply: the first deny wins, block-stop reasons are joined. Claude Code's own permission rules decide before any Decision is asked for.
_Avoid_: Verdict, result, outcome

**Finding shape**:
How a Linter prints what it finds, by name (`clang-tidy`, `tsc`): which line starts a finding, which lines belong to it and what makes two findings the same one. A Linter that names its shape has each finding shown to the agent once; one that names none has every line shown.
_Avoid_: Output format, parser, problem matcher

**Formatter**:
A program of the project that rewrites a file in the project's style, as the configuration describes it to the kit: the files it takes, its command, and what to do when its program is missing; written out or named as a Preset. The first Formatter that takes an edited file runs, on that file alone, and never blocks.
_Avoid_: Beautifier, fixer, format command

**Gate**:
A named check a repository must pass (test, lint, …), resolved from the repository's list, its kind's defaults and derived rules, and run under a time limit and a lock per repository that leaves a one-line finish record.
_Avoid_: Check, step, job

**Linter**:
A program of the project that reports what is wrong with its files, described to the kit in the same words as a Formatter: the files it takes, its command, and what to do when its program is missing. Every Linter that takes a changed file runs when a turn ends, unless it passed on the same files before, and one that fails, or cannot run, keeps the turn going.
_Avoid_: Checker, analyzer, lint command

**Package manager**:
The tool that installs a project's Node packages, which harness-kit names for each project (npm, pnpm or bun) from its configuration's `packageManager`, else the nearest `packageManager` field or lockfile; it decides the install command, the program runner and where installed packages lie. Yarn is known only to be refused by name.
_Avoid_: Installer, package tool, npm (for every manager)

**Policy**:
One guardrail the kit runs as a hook: the hook events and matchers it applies to, an effect that returns a Decision, a fail mode (open or closed) and a timeout. Config entries and custom code both produce Policies. A permission rule the configuration writes into Claude Code's settings is not a Policy: Claude Code enforces it.
_Avoid_: Hook, rule, guard, primitive

**Project**:
What the project catalog (or a project source command) says about a repository, looked up by its name: group, kind, stack, gates, deploy branches and the group's tracker, docs, notify and errors fields. A repository the catalog does not list is not listed, a failure of its own, never a project without fields.
_Avoid_: Repo entry, manifest entry, working copy

**Preset**:
A ready-made config value for a common tool; data, never a code path of its own. A permission Preset is a list of deny rules a configuration imports and spreads into `permissions.deny` (git safety, kubectl, helm or Argo CD read-only, database resets, publishing). A Preset of a Formatter or a Linter is named by a string in an entry of their list (`{ preset: 'prettier' }`), which may replace the files it takes and the file without which it is skipped.
_Avoid_: Profile, template, recipe

**Stack**:
The ecosystem a folder belongs to (`ruby`, `node`, `kustomize` by default), detected by the first configured stack whose marker file the folder holds; a Policy scoped to a stack runs only where the nearest folder up to the repository root holds its marker, and works in that folder.
_Avoid_: Language, toolchain, plugin

**Touch**:
A harness's record that the session changed a branch in a working copy, written by post hooks; stop checks judge only what the session touched, so a session with no Touch is never blocked.
_Avoid_: Mark, footprint
