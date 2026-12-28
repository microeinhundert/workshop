# Git workflow

## The commit hook

`.githooks/commit-msg` checks the subject of every commit against [Commits](../conventions/commits.md). An install switches it on for the whole clone ([`scripts/switch-on-hooks.sh`](../../scripts/switch-on-hooks.sh)). Each worktree runs its own copy, so one whose branch is older than the hook commits without it.

- **A refusal** names every fault and lists the types and scopes. Nothing was committed, and what was staged still is: correct the subject and commit again.
- **"This subject was not checked"**: the commit went through, since the check could not run. Do what the note names (most often the install), and hold the subject against [Commits](../conventions/commits.md) yourself.
- **"The repository's own hooks stay off"**, from an install: the clone has a `core.hooksPath` or a hook that a person put there. It stays; say so on the ticket.
- **`git rebase`, `git cherry-pick` and `git revert`** run no such hook, so their commits keep the subjects they have.
- **An absolute `core.hooksPath`** comes from Claude Code, which rewrites the setting when it creates a worktree (`anthropics/claude-code#27474`). git then runs the main checkout's copy everywhere, and that copy hands over to the worktree's own. While the main checkout stands on a branch without `.githooks/`, no commit of the clone is checked, without a word, until the next install of a checkout that has the hook sets the path back. CI's check of the title still holds.

## Continuing on a session branch whose pull request has merged

A squash merge leaves the branch's old commits on `origin/<branch>` while `main` holds one new commit. Restarting the branch from `main` then needs a force push, which an auto-mode session refuses. Instead make a merge commit whose tree is `main`'s and whose parents are `main` and the old remote branch, so the push is a fast-forward:

```sh
git fetch origin
git switch -C <branch> origin/main
git merge -s ours origin/<branch> -m "Merge the session branch's squash-merged history"
git push origin <branch>
```

Work on from that commit. The branch's history keeps the squashed commits, which is the price of no force push; a fresh branch name from `origin/main` avoids it where the session may use one.
