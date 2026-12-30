# Worktrees

A ticket's [local session](environments.md#local-sessions) works in a worktree of its own, and so does an agent started with worktree isolation; a cloud session has a clone of its own and needs none.

## Setting one up

Edit no file and run no gate before both steps are done: until then the harness formats nothing there, and the gates resolve their tools from another install up the tree.

1. **Base.** The worktree starts at the tip of its base: for a ticket the branch its pull request merges into, for an agent the branch of the session that started it. It can start far behind, so compare `git -C <worktree> rev-parse HEAD <base>`. The harness's own warning compares with the main checkout's HEAD, which may be another branch.
   - Bring it up with `git -C <worktree> merge --ff-only <base sha>`.
   - Where that fails, the worktree started on another branch and holds no work yet: `git -C <worktree> switch -c <new-branch> <base sha>`.
2. **Install** with `npm ci --prefix <worktree>`, never a symlink of `node_modules`: lint and tests would load the main checkout's copy of every workspace package.
   - Only while no other install and no root `npm run check` runs, since two memory-heavy steps get one killed without a message. `sh <worktree>/scripts/install-running.sh` lists the installs and exits 1 when none runs; a probe with `pgrep` matches shells that only mention one.
   - A killed install may look finished: tests then fail with `ERR_MODULE_NOT_FOUND` or `Cannot find package`. Run `npm ci` again, alone.
   - It does not unpack every program a suite starts (an app shell, a browser), and the tests that need one are skipped: read how the app is developed in its `README.md`, and take a skipped count in a fresh worktree for that step missing.

## Working in one

- **Git under the guard.** Claude Code's guard for an isolated agent refuses git pointed at a directory it cannot verify: give `-C` the worktree's absolute path, or run git from inside it. It also refuses a command that only mentions git when it holds an unquoted glob, a `$(…)` or a variable, and sometimes any compound command ("too complex"): split it into plain commands, or run a scratchpad script.
- **Relative paths after `git -C <worktree>`** are read from the worktree, never from the folder the shell is in.
- **Package scripts and lint**: `npm run -s <script> --prefix <worktree>/<package dir>`, and `npm run -s lint --prefix <worktree>/<package dir> -- <files>` with paths relative to the package.
- **Format** what the harness [does not reach](commands-and-permissions.md#editing) from the worktree's root, `cd <worktree> && npx vp fmt <files>`: an agent's Bash directory is reset to the main checkout between calls, whose copies a bare call would format. `vp fmt` refuses a path containing `..`. Run it after a `lint --fix`, never before.
- **CodeGraph**: with `projectPath` set to the worktree ([CodeGraph](tools.md#codegraph)).
- **Shelving work**: a commit on a scratch branch (`git -C <worktree> switch -c <branch>-shelf`, commit, switch back), not the stash, which every worktree shares. Take an entry back with `git stash apply <hash>`.
- **Write only inside the worktree**, and keep scratch files in a subdirectory of the scratchpad named after its branch, since agents share one.
- **A worktree belongs to the one it was made for.** The desktop app refuses Edit and Write there to every other agent. Reuse it only by resuming that agent; work goes from session to session as a branch.
- **The main checkout's install.** Never run `npm ci` there while subagents read it: the hooks do not run for any agent until it ends. An agent that meets their note waits and retries.
- **Disk.** Each worktree's `node_modules` takes about 1.5 GiB (1.8 GiB with Electron's program), and nothing prunes a finished one. Once its commits are pushed and merged, remove it from the main checkout's folder: `git worktree remove --force <worktree>`, then `git worktree prune`, only while the volume of every worktree is mounted, since git takes those of an unmounted one for deleted.
