# Git workflow

## Continuing on a session branch whose pull request has merged

A squash merge leaves the branch's old commits on `origin/<branch>` while `main` holds one new commit. Restarting the branch from `main` then needs a force push, which an auto-mode session refuses. Instead make a merge commit whose tree is `main`'s and whose parents are `main` and the old remote branch, so the push is a fast-forward:

```sh
git fetch origin
git switch -C <branch> origin/main
git merge -s ours origin/<branch> -m "Merge the session branch's squash-merged history"
git push origin <branch>
```

Work on from that commit. The branch's history keeps the squashed commits, which is the price of no force push; a fresh branch name from `origin/main` avoids it where the session may use one.
