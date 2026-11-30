# @studio/claude-hooks

The repository's Claude Code hooks, written with Effect: one `effect/cli` command line (`src/app/cli.ts`), one subcommand per hook. A hook's configuration runs `node "$CLAUDE_PROJECT_DIR/packages/claude-hooks/src/app/cli.ts" <hook>`, a guard with `|| exit 2` appended, and the hook talks to Claude Code through its standard input, standard output, standard error and exit code.

## The session-start hooks check the session's own checkout

`$CLAUDE_PROJECT_DIR` is the checkout of the session that started Claude Code, which for an agent started in a git worktree (`isolation: worktree`) is the main checkout, not the worktree the agent works in. The `codegraph-session-start`, `workspace-session-start` and `worktree-session-start` hooks therefore take no directory argument: they read the `cwd` of the `SessionStart` input on standard input and resolve it to the nearest folder at or above it with a `.git` entry, the worktree itself for an agent in one. In a checkout without `node_modules/.bin/codegraph`, `codegraph-session-start` skips the sync with a one-line note that points to `npm ci`.

## The worktree session start warns about a stale base and a full disk

`worktree-session-start` runs two checks on the checkout the session works in and prints a context for each problem, nothing for a healthy one:

- **Base**: an agent's worktree can start far behind the session's branch, which the main checkout holds checked out, so the agent finds out only after a wasted `npm ci`. When the worktree's HEAD is neither the main checkout's HEAD nor a descendant of it, the hook names `git -C <worktree> merge --ff-only <sha>` (`git reset --hard` can be refused on the worktree). The main checkout is the folder above the repository's common git directory.
- **Disk**: each worktree's `npm ci` keeps about 1.8 GB of `node_modules` and finished worktrees are never pruned, so a long session runs the disk out, and `npm ci` then fails with a bare "Disk full" while gates fail tests at random. When less than 10 GiB are free on the disk of the checkout (`df -Pk`), the hook lists the `node_modules` of every other worktree of the checkout, those `git worktree list --porcelain` registers wherever they are and those below `<main>/.claude/worktrees`, with its size (one `du -sk`, listed without sizes if it takes over 4 seconds) and names the cleanup: `rm -rf <worktree>/node_modules` for a finished worktree, or `git worktree remove --force <worktree>` and `git worktree prune`.

A check that cannot finish (git missing, a command a signal ended, the deadline) prints why and never stops the session. Claude Code stops a hook after 10 seconds, so the workspace and worktree hooks give reading the input and the whole check one 6 second deadline; interrupting a check waits until the command it started is killed (a second of grace, then up to a second more), and Node starts in about half a second, which keeps the worst case under the 10 seconds.

## A guard fails closed

Claude Code lets a tool call run after any exit code other than 0 and 2, so the hook's process never ends with another code: `failClosedTeardown` covers the program's failures, defects and interruptions, and the hook command appends `|| exit 2` for a crash before the program starts, such as a Node.js too old to load TypeScript. A missing or unknown subcommand fails with the command's help, so it blocks too. Only the built-in `--help`, `--version` and `--wizard` flags end successfully without running a hook, so a hook's configuration never passes them.

## The primitive map test

`tests/features/agents/model/primitive-map.test.ts` checks the Effect playbook's [primitive map](../../.agents/skills/effect/references/primitive-map.md) that `effect-auditor` searches with, so the map fails the package's tests when an Effect upgrade renames or removes a module.
