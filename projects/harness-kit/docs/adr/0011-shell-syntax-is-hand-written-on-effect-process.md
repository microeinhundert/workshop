# Shell commands are parsed by a hand-written parser in its own package, on `effect/process`

- Status: accepted
- Date: 2026-11-30
- Issue: #644 (part of #643)

## Context

Every guard over shell commands reads the same parse: where a command starts, what wrappers it hides behind, which folder it runs in. The reference harness does this in a bash library copied into five plugins (`projects/harness-kit/docs/reference-harness/spec.md` §2.3), with deliberate rules: anchor matches only at a command start, keep a heredoc only when it feeds an interpreter, over-block rather than miss. Effect 4 builds and runs commands (`effect/process`: `CommandLine`, `ChildProcess`) but has no parser.

## Decision

`projects/harness-kit/packages/shell-syntax` (`@microeinhundert/harness-kit-shell-syntax`) is a hand-written POSIX shell parser in TypeScript. It produces a syntax tree of `Schema.TaggedClass` nodes with source spans, and an `invocations` view whose commands are `ChildProcess.StandardCommand` and `ChildProcess.PipedCommand` values, with cwd, env and the wrapper chain worked out. It renders commands with `CommandLine`. Input it cannot parse comes back as a `Partial` result, so a Policy can fall back to the raw text and say so. It knows shell semantics only; git's options and every tool table stay in harness-kit.

## Considered options

- **A shell-quoting library (`shell-quote`).** Rejected: it splits words but knows nothing of heredocs, substitutions, wrappers or cwd, which is most of the work.
- **A real bash grammar (tree-sitter-bash through WASM).** Rejected: a heavy load on every hook's startup, and its tree still needs the security-relevant rules above on top.
- **The parser inside harness-kit.** Rejected: it is useful on its own (for example to lint rules), and its tests are the largest single suite.

## Consequences

- The parser's guarantees are POSIX-shell guarantees: harness-kit runs on macOS and Linux only.
- Every parser edge case from the reference inventory is a named test in `shell-syntax`.
- Narrowed by ADR 0032: with the command screening left to Claude Code's permission rules and sandbox, the parser no longer guards anything; it only tells which files a command writes and which working copies a `git commit` touches.
