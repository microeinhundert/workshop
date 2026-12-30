# Reconcile a stale branch

The route of the [`reconcile`](SKILL.md) skill for a branch that is not yours: a long-lived **source** (usually an open pull request's head) whose **target** (usually `main`) deleted, moved or rebuilt code underneath it. It works in both directions:

- **Target → source:** every change of the target is kept. Where the target removed or rebuilt code, the target wins, and the source's work on that code goes with it.
- **Source → target:** the conventions the source introduced also hold for the code the target added since the fork, whether a lint rule carries them or not.

The result is a merge commit plus fix commits on the **session's own branch**, started at the target's tip. The source branch belongs to another session: read it, never push to it.

Run each script from the repository root as `node .agents/skills/reconcile/scripts/<name>.mjs <args> > <scratchpad>/<name>.txt`, then read that file: piping an interpreter's output stops on the harness's approval prompt. The scripts import only Node's builtins, since `node_modules` can be out of step with the lockfile in the middle of a merge.

| Script               | Answers                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `survey.mjs`         | Where the two forked, what the target did since, its removed areas, renames with **suspect pairings**, and what a trial merge conflicts on. |
| `conflict-words.mjs` | What each side changed in one conflicted file, word by word, for lines too long to read as hunks.                                           |
| `mentions.mjs`       | The lines that name a removed workspace or project and that the target does not hold.                                                       |
| `orphans.mjs`        | The **orphans**: exports the source added whose consumers the merge removed.                                                                |
| `relapses.mjs`       | The **relapses**: helpers the source replaced with a shared import that the target's new code defines again.                                |
| `check-failures.mjs` | The log of a `turbo run`, as failed tasks per workspace folder plus the files to format.                                                    |
| `coverage.mjs`       | `test:coverage` in every workspace that differs from the target, one at a time.                                                             |

## 1. Survey

1. Name the two refs. When the request names neither, the source is the head of the open pull request in question and the target is its base. Fetch both by name.
2. Run `survey.mjs <target> <source>`.
3. Read the issue of the source. Where its session still runs, the branch is in that session's hands: leave it ([Work tracking](../../../docs/agents/work-tracking.md#what-a-session-does-with-an-issue)).

Done when you can name the merge base, the target's commits since the fork, each area the target removed whole, each suspect pairing, and each conflict outside the removed areas.

## 2. Track it

Where the issue you were given is not the reconciliation's own, file one ([Work tracking](../../../docs/agents/work-tracking.md#the-steps-of-a-tickets-session)) as a sub-issue of the source's parent. Its acceptance boxes:

- The branch holds the target and every commit of the source, with no conflict left.
- No file of a removed area comes back, and nothing outside a project's folder names a removed project.
- Source work on code that still exists is kept, at the code's new path where the target moved it.
- The target's new code follows the source's conventions.
- CI passes on the pull request, the coverage of every changed package included.

Bring the session branch to the target's tip first (`git merge --ff-only <target>`, when the branch holds nothing of its own).

## 3. Merge and resolve

Start with `git merge --no-ff --no-commit <source> > <scratchpad>/merge.log 2>&1`. Here **ours** is the target and **theirs** is the source. Resolve one class at a time:

1. **Removed areas.** For each area the target removed whole, run `git rm -r -q --cached <area>`, then `rm -rf <root>/<area>`: what the source added there merged cleanly and is still in the tree. Done when `git ls-files <area>` prints nothing for each.
2. **Suspect pairings and rebuilt code.** git may have paired unrelated files (one package's `package.json` with another's), so a hunk there can come from the wrong file.
   - Take the target's side: `git show <target>:<path> > <path>`, then `git add <path>`. For a symlink, `git show` prints where it leads: `ln -sfn <that> <path>`.
   - Read the source's real change with `git diff <base> <source> -- <old path>`, and port only what still has a counterpart.
   - Delete a test the source added for an API the target replaced.
3. **Live code both sides changed.** Compose the two sides. Where you apply edits with a script, assert that each replacement occurs exactly once, so that a miss fails.
4. **Mentions and orphans**, before committing.
   - `mentions.mjs <base> <target>` finds source code that still names removed code, such as a check that guards a deleted feature.
   - `orphans.mjs <base> <source>` finds exports that lost their consumers. Drop each **orphan** with its tests, its re-export, its documentation and its manifest dependency, and run the script again, since that can orphan what it used. For each **review** line, read the files that still name the export: a local symbol of the same name counts as a hit too.
5. **Lockfile, last**: as [the skill's step for generated files](SKILL.md#2-resolve-by-class-in-this-order) makes it anew, from the target's.

Done when no conflict and no marker is left (the skill's two commands), `mentions.mjs` reports 0 or you will name each remaining mention in the pull request, and every orphan is settled.

Commit the merge with a message that states the decision for each class.

## 4. Adopt the source's conventions

1. Install with `npm ci --prefix <repository root>`, alone: no subagent reads the checkout meanwhile.
2. Run `relapses.mjs <base> <source> <target>`. Move each real **relapse** onto the shared import, add the package to the manifest, run the lockfile install again and test that package. A helper dropped as unused in an earlier round comes back now that it has a user. Dismiss a hit that only shares a name.

Done when every relapse is moved, or named in the pull request as a copy that stays on purpose.

## 5. Check rounds

Each round, run the checks of the workspaces that differ from the target in the background, `VITEST_MAX_WORKERS=4 npx turbo run fmt:check lint typecheck test --filter='[<target>]' --concurrency=34% --continue=dependencies-successful --output-logs=errors-only > <scratchpad>/check-<n>.log 2>&1`, a saturating step on [a local session's machine](../../../docs/agents/environments.md#local-sessions). Then run `check-failures.mjs <scratchpad>/check-<n>.log`, and fix in this order:

1. **Lint**: `npm run -s lint --prefix <root>/<folder> -- --fix` per failing package, then by hand. The source's checkpoint commits often never ran it.
2. **Format**: `npx vp fmt <files>` once from the root, over the `--fmt-list` output and every file you edited, always after `lint --fix`.
3. **Dependents**: a fix can change an exported type. `--fix-suggestions` of `house/no-optional-undefined` strips `| undefined` from a field that a caller elsewhere fills with it. Type-check a shared package's dependents before the next round.
4. **Failures under load only**: run the file alone; where it passes, comment on its issue or file a papercut.
5. **File modes**: read `git diff --summary` before each commit. A test run can flip one; put it back with `chmod`.

Done when the log ends with `Tasks: <n> successful, <n> total`.

## 6. Review

Run the `effect-auditor` scoped to what you wrote: the composed conflicts, the adopted conventions and the check fixes. Name each file in the brief. Fix each finding that does not hold.

## 7. Ship

1. Push the session branch, and open the pull request following the `pr` skill, ready for review, since CI skips a draft. Its Summary shows what the target won and why, then what the source's conventions changed in the target's code. Where the source is unfinished, the first line says that merging this lands all of its work at once. Carry the source's Merge Danger over.
2. Tick the issue's boxes, comment on it with what was built, and comment on the source's pull request that another session can continue from this branch.
3. Watch the pull request as [Work tracking](../../../docs/agents/work-tracking.md) says. Where `Coverage` fails, run `npm run -s test:coverage` in the workspaces its log names, or `coverage.mjs <target> <scratchpad>/coverage` for many: the source's checkpoints can land code below the floor in a workspace you never edited. Code reached only through a spawned process counts as uncovered.
4. Close the source's issues that the target's removals made obsolete as [superseded](../../../docs/agents/work-tracking.md#the-specs-last-ticket), with a comment that names the target's commit. One another session holds gets the comment alone.

Done when the pull request is open and links every issue it closes, and every box it proves is ticked.
