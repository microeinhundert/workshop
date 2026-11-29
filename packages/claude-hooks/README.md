# @studio/claude-hooks

The repository's Claude Code hooks, written with Effect: one `effect/cli` command line (`src/app/cli.ts`), one subcommand per hook. A hook's configuration runs `node "$CLAUDE_PROJECT_DIR/packages/claude-hooks/src/app/cli.ts" <hook>`, a guard with `|| exit 2` appended, and the hook talks to Claude Code through its standard input, standard output, standard error and exit code.

## The session-start hooks check the session's own checkout

`$CLAUDE_PROJECT_DIR` is the checkout of the session that started Claude Code, which for an agent started in a git worktree (`isolation: worktree`) is the main checkout, not the worktree the agent works in. The `codegraph-session-start` and `workspace-session-start` hooks therefore take no directory argument: they read the `cwd` of the `SessionStart` input on standard input and resolve it to the nearest folder at or above it with a `.git` entry, the worktree itself for an agent in one. In a checkout without `node_modules/.bin/codegraph`, `codegraph-session-start` skips the sync with a one-line note that points to `npm ci`.

## A guard fails closed

Claude Code lets a tool call run after any exit code other than 0 and 2, so the hook's process never ends with another code: `failClosedTeardown` covers the program's failures, defects and interruptions, and the hook command appends `|| exit 2` for a crash before the program starts, such as a Node.js too old to load TypeScript. A missing or unknown subcommand fails with the command's help, so it blocks too. Only the built-in `--help`, `--version` and `--wizard` flags end successfully without running a hook, so a hook's configuration never passes them.

## The primitive map test

`tests/features/agents/model/primitive-map.test.ts` checks the Effect playbook's [primitive map](../../.agents/skills/effect/references/primitive-map.md) that `effect-auditor` searches with, so the map fails the package's tests when an Effect upgrade renames or removes a module.
