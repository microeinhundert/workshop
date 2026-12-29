---
name: reconcile
description: Reconcile a branch with the base that moved on under it, so that what both sides meant holds. Use when a pull request cannot be merged, when a merge or a cherry-pick stops on conflicts, when two changes that merged cleanly break each other, or when asked to bring a stale or long-lived branch onto main.
---

# Reconcile

A conflict is two **intents** that met in one place. Reconciling them means that both hold in the result, which is rarely either side's text: read what each side wanted before you touch a marker.

Two routes, chosen by whose branch it is:

- **Your own branch against its base**: the steps below.
- **Another session's branch** that you were asked to bring onto its target, usually long-lived, with code removed or rebuilt under it: [`stale-branch.md`](stale-branch.md), which works on a branch of your own, adopts each side's conventions into the other and brings its scripts.

In the merge below, **ours** is your branch and **theirs** is the base.

## 1. Merge the base in

1. Fetch the base by name, and start with `git merge --no-ff --no-commit origin/<base> > <scratchpad>/merge.log 2>&1`. It is a merge and never a rebase: the branch is pushed, and a rebase would need the force push that is refused ([Commits](../../../docs/conventions/commits.md#the-commit-hook)).
2. List what conflicts with `git diff --name-only --diff-filter=U`, and what git says of each with `git status --short`.
3. Where most files of a folder your branch changed read `deleted by them`, the base removed or rebuilt that area: borrow from [`stale-branch.md`](stale-branch.md) its step 3 for removed areas and suspect pairings and its scripts for mentions and orphans, and stay on your branch.

Done when every conflicted path is in one of the three classes below.

## 2. Resolve by class, in this order

1. **Generated files**: take the base's and make it anew, never compose it by hand.
   - `package-lock.json`: `git show origin/<base>:package-lock.json > package-lock.json`, then `npm install --package-lock-only --ignore-scripts`. Repeat the install after any later edit of a manifest.
   - `workspace-checks.baseline.json`: take the base's the same way. Step 3's check then names what your branch still has to fix or to drop from it.
   - Any other file a command writes (a generated reference, a snapshot): take the base's, and run the command that writes it once the sources are resolved.
2. **One side removed or moved the file** (`deleted by them`, `deleted by us`, `added by both`). Find the commit that did it with `git log --oneline -1 origin/<base> -- <path>` and read why.
   - Moved: make your change at the new path, and remove the old one.
   - Removed: your change goes with it, unless what it was for still exists elsewhere. Then it belongs there.
3. **Both sides changed the same lines.** Per file:
   - Read both intents: `git log --oneline --merge -- <path>` lists the commits of either side that touch it, and each names its issue.
   - Compose: the base's new parameter and also your added step, the base's rename and also your new call under the new name.
   - Take one side whole only where it contains the other.
   - Where the two intents contradict, they are two decisions. The later one on the tracker holds; where the tracker does not say, you are blocked ([Work tracking](../../../docs/agents/work-tracking.md#when-to-ask)).

Stage each path with `git add <path>` as it is resolved.

Done when `git diff --name-only --diff-filter=U` and `git grep -n -e '^<<<<<<< ' -e '^>>>>>>> '` both print nothing.

## 3. Find what merged cleanly and broke

Git sees lines, not meaning: the base may have renamed, removed or changed the signature of something your branch calls in a file with no conflict.

1. For each symbol, file or script the base renamed or removed since the merge base (`git diff --name-status $(git merge-base HEAD MERGE_HEAD) MERGE_HEAD`), search your branch's own changes for it (CodeGraph, `git grep`).
2. Format what you resolved with `npx vp fmt <files>`: the harness formats nothing while a merge is unfinished.
3. Run the type check and the tests of every package the merge touched on both sides, your ticket's own checks, and `npm run -s workspace:check`.

Done when all of them pass.

## 4. Commit and push

Commit the merge with a message that says, per composed file, what each side wanted and what the result does. Push, and wait for CI as [Work tracking](../../../docs/agents/work-tracking.md) says for any push.
