# harness-kit

The terms of harness-kit, the guardrails around coding agents: the kit (`projects/harness-kit/packages/harness-kit`, published to the npm registry as `@microeinhundert/harness-kit`) and its decisions ([`docs/adr/`](docs/adr/)).

## Language

**Adapter**:
What connects harness-kit to one outside tool, such as GitHub or an issue tracker, behind a contract every tool of its kind shares. It is built into the kit, or a program of yours that speaks the JSON protocol.
_Avoid_: Integration, plugin, connector, driver

The core names only the contract, never the tool.

**Decision**:
What a Policy answers for one hook call: allow, deny, ask, context or block-stop, with a reason that names the fix. The Decisions of every matching Policy become one reply: the first deny wins, and block-stop reasons are joined. Claude Code's own permission rules decide before any Decision is asked for.
_Avoid_: Verdict, result, outcome

**Finding shape**:
How a Linter prints what it finds, by name (`clang-tidy`, `tsc`): which line starts a finding, which lines belong to it and what makes two findings the same one. A Linter that names its shape has each finding shown to the agent once; one that names none has every line shown.
_Avoid_: Output format, parser, problem matcher

**Formatter**:
A program of the project that rewrites a file in the project's style, as the configuration describes it to the kit: the files it takes, its command, and what to do when its program is missing; written out or named as a Preset. The first Formatter that takes an edited file runs, on that file alone, and never blocks.
_Avoid_: Beautifier, fixer, format command

**Gate**:
A named check a repository must pass, such as `test` or `lint`. It comes from the repository's own list, the defaults of its kind or a derived rule, and runs under a time limit, one run per repository at a time.
_Avoid_: Check, step, job

A run holds a lock per repository and leaves a one-line finish record.

**Linter**:
A program of the project that reports what is wrong with its files, described to the kit in the same words as a Formatter: the files it takes, its command, and what to do when its program is missing. Every Linter that takes a changed file runs when a turn ends, unless it passed on the same files before, and one that fails, or cannot run, keeps the turn going.
_Avoid_: Checker, analyzer, lint command

**Package manager**:
The tool that installs a project's Node packages: npm, pnpm or bun. The kit takes it from the configuration's `packageManager`, else from the nearest `packageManager` field or lockfile, and gets the install command, the program runner and the place of installed packages from it.
_Avoid_: Installer, package tool, npm (for every manager)

Yarn is known only to be refused by name.

**Policy**:
One guardrail the kit runs as a hook: the hook events and matchers it applies to, what it does when they match, which gives a Decision, a fail mode (open or closed) and a timeout. Entries of the configuration and your own code both make Policies. A permission rule the configuration writes into Claude Code's settings is not a Policy: Claude Code enforces it.
_Avoid_: Hook, rule, guard, primitive

**Project**:
What the project catalog, or a command that stands in for it, says about a repository, looked up by its name: its group, kind, stack, gates, deploy branches and the tools of its group. A repository the catalog does not list is a failure of its own, never a Project without fields.
_Avoid_: Repo entry, manifest entry, working copy
_In the docs_: with a capital

**Preset**:
A ready-made value of the configuration for a common tool. A permission Preset is a list of deny rules you spread into `permissions.deny`, such as the ones for git safety, `kubectl` or publishing. A Preset of a Formatter or a Linter is named by a string in an entry of their list (`{ preset: 'prettier' }`), which may replace the files it takes and the file without which it is skipped.
_Avoid_: Profile, template, recipe

It is data, never a code path of its own.

**Stack**:
The ecosystem a folder belongs to (`ruby`, `node`, `kustomize` by default), detected by the first configured stack whose marker file the folder holds. A Policy scoped to a stack runs only where the nearest folder up to the repository root holds its marker, and works in that folder.
_Avoid_: Language, toolchain, plugin

**Touch**:
The kit's record that the session changed a branch in a working copy. Stop checks judge only what the session touched, so a session with no Touch is never blocked.
_Avoid_: Mark, footprint
_In the docs_: with a capital

Post hooks write it.
