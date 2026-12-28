# Linters are data on the primitives formatters use, and stop-command knows no tool

- Status: accepted
- Date: 2026-12-27
- Issues: #3099 (#3100 to #3105); the owner's decisions are on #3094

## Context

harness-kit 2 formats through a Policy that knows what a formatter is. `format-on-edit` takes a list of formatters, each a Preset by name or written out with a `glob` and a command, finds their programs, puts a prefix such as `bundle exec` before them and says how to install one that is missing. It lints through a Policy that knows nothing of linters: `stop-command` runs one `bash` command and shows its output.

So a user who writes three formatters in three lines writes a linter as a shell command that has to find the changed files itself, quote them, skip the deleted ones and check that its program is there. A linter has no Preset, since a shell command is nothing a name can stand for. Two linters are two stop checks, and the agent reads the second one's findings only after it cleared the first one's. And `stop-command`, the Policy for any command, holds one tool's knowledge: `output.dedupe: 'tsc'` reads the TypeScript compiler's messages.

## Decision

A linter is data, as a formatter is, and one new Policy runs all of them.

- **`lint-on-stop` takes `linters` as `format-on-edit` takes `formatters`**: a list whose entries are written out (`glob`, `run`, `whenFile`, `wrapIf`, `missingHint`) or, from #3104 on, name a Preset. Every linter that takes a changed file runs, and one answer holds everything they found.
- **Both stand on one set of primitives.** `project-tool` holds what any tool of a project shares: its fields, whether it runs in a folder, its program lookup, its prefix, its process and the text for a missing program. `scoped-check` holds what any stop check of the change shares: the diff base, the changed files, the output limits and the log. Neither names a Policy or a tool, and no Policy imports another's rule.
- **The files are arguments, never text.** `{files}` is an argument of its own that stands for the changed files, each an argument in turn, and nothing runs through a shell. A file's name reaches the linter as it is, whatever characters it holds, and a list too long for one command line is split.
- **A linter blocks once for a state of the files, not of its output**: its command, its exit code and the files it took with what they hold. An output may hold a duration or a path of a temporary folder, which would make each stop a new state.
- **What a tool's output means belongs to the linter.** The finding shapes, by which repeats are folded, are one table, and a linter names one of them with `findings` (#3103). What its exit code says is the linter's too: it names the codes of its findings, and any other but 0 says that it could not run (#3264). `stop-command` lost `output.dedupe` with that: it runs any command and knows no tool.

## Considered options

- **Recipes for `stop-command`.** The first answer to #3094. Rejected: each recipe repeats in shell what the kit already does for formatters, and none can be named, tested or overridden as a Preset can.
- **`linters` as a second form of `stop-command`'s options.** Rejected: two Policies under one name, whose options exclude each other. `stop-command` stays for what is one command: a test run, a task runner that finds the change itself.
- **Lint right after an edit, in `format-on-edit` or beside it.** Rejected by the owner: a linter is slow where a formatter is fast, an edit halfway through a change fails for reasons the next edit removes, and the end of the turn is where the findings are due.
- **Stop at the first linter that fails.** Rejected: the agent would fix one linter's findings only to meet the next one's, a turn for each.

## Consequences

- A configuration can lint at the stop without a shell line, and a linter Preset costs one object: its glob, its command and its hint.
- A linter that needs a shell (`&&`, a variable, a pipe) is written as `['bash', '-c', …]` or stays a `stop-command`.
- The options of the shared modules decode with their defaults, so the reference shows them for both Policies and the code never asks whether one was set.
- A linter that takes no `{files}` is judged by the changed files its globs take, a deleted one included, though it may read more: a change outside its globs neither runs it nor makes its findings new.
- Each linter is remembered by that same state (#3169, #3170): one that passed is not run again until its command or a file it takes changes, and the blocks in a row are its own. What can change its result without being linted, a header or its configuration, it names in `rerunOn`, which the Presets fill. A file git ignores counts where `rerunOn` names it outright (#3207).
- Removing `output.dedupe` breaks configurations that set it, so it ships in 3.0 with the way over.
