# harness-kit reads no Bash command

- Status: accepted
- Date: 2026-12-11
- Issue: #1911

## Context

harness-kit screened every Bash command the agent ran: it parsed the line with its own shell parser ([0011](0011-shell-syntax-is-hand-written-on-effect-process.md)), refused what a command table, a git or forge guard, `protected-paths` or `hook-bypass` named, and asked the user about every write or evaluated code it could not resolve. Some Policies acted on commands too: `status-sync`, `tracker-fields`, the pull request body check, and the Touches a commit recorded.

A parser of shell text always has gaps: a script can build a path at run time, import a module that writes, or download code. To close them the guards asked, so the user approved command after command by hand, while an agent that meant to get around a guard still could. The cost fell on every honest command; the protection did not hold against a deliberate one.

## Decision

harness-kit reads no Bash command. Every Policy that parsed, refused or asked about a command, or acted on one, is removed with the parser package. The Policies that judge a file keep doing so for the editing tools (`Edit`, `MultiEdit`, `NotebookEdit`, `Write`), by the tool's path: `self-protection`, `generated-paths`, `allowed-paths` and `new-file`. Touches are recorded from edits only. Which commands run is left to Claude Code's own permissions.

A configuration that does not load no longer blocks tool calls: allowing only the commands that repair the kit needed the parser, and blocking everything else would lock the agent out. It is reported at the session start and at each prompt instead.

## Considered options

- **Keep the guards and stop asking.** Rejected: refusing what the parser can read and allowing what it cannot is a guard with a known way around it, and the code to maintain stays as large.
- **Keep only the git guards.** Rejected: they read the same shell text with the same gaps, and Claude Code's permissions and the repository's branch protection already cover pushes and merges.

## Consequences

- An agent can write a protected file through Bash. The edit guards stop ordinary edits; a person who wants a command refused configures Claude Code's permissions.
- The kit, its bundle and its tests lose the parser and the command Policies; a Bash call loads none of them.
- Supersedes [0011](0011-shell-syntax-is-hand-written-on-effect-process.md).
