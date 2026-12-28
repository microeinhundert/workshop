# Reconcile a stale branch

The route of the [`reconcile`](SKILL.md) skill for a branch that is not yours: a long-lived branch whose target moved on underneath it (an architecture-hardening pass, a refactor, an unmerged draft against a `main` that deleted, moved or rebuilt code).

This reconciliation brings a **source** (a long-lived branch, usually an open pull request's head) onto its **target** (the branch it forked from, usually `main`), in both directions:

- **Target → source:** every change of the target is kept. Where the target removed or rebuilt code, the target wins, and the source's work on that code goes with it.
- **Source → target:** the conventions the source introduced also hold for the code the target added since the fork, whether a lint rule carries them or not.

The result is a merge commit plus fix commits on the **session's own branch**, started at the target's tip. The source branch belongs to another session: read it, never push to it.

Scripts live in `.agents/skills/reconcile/scripts/`. Run each with plain `node .agents/skills/reconcile/scripts/<name>.mjs <args> > <scratchpad>/<name>.txt` from the repository root, then read that file. Piping an interpreter's output into `cut` or `head` stops on the harness's approval prompt. The scripts import only Node's builtins, never Effect, since they run in the middle of a merge, when `node_modules` can be out of step with the lockfile; otherwise they follow [the code conventions](../../../docs/conventions.md) and the house style the lint rules hold packages to, though no lint run covers them.

| Script               | Answers                                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `survey.mjs`         | Where the two forked, what the target did since (commits, removed areas, renames with **suspect pairings**), and what a trial merge conflicts on, by area and kind. |
| `conflict-words.mjs` | What each side changed in one conflicted file, word by word against the base. Use it on lines too long to read as hunks.                                            |
| `mentions.mjs`       | The lines that name a removed workspace or project and that the target does not hold.                                                                               |
| `orphans.mjs`        | The **orphans**: exports the source added whose consumers the merge removed.                                                                                        |
| `relapses.mjs`       | The **relapses**: helpers the source replaced with a shared import, or moved into a shared package, that the target's new code defines again.                       |
| `check-failures.mjs` | The log of a `turbo run`, read as failed tasks per workspace folder plus the files to format.                                                                       |
| `coverage.mjs`       | `test:coverage` in every workspace whose source or tests differ from the target, one at a time.                                                                     |

## 1. Survey

1. Name the two refs. When the request names neither, the source is the head of the open pull request in question and the target is its base. Fetch both by name.
2. Run `survey.mjs <target> <source>`.
3. Read the issue of the source. Where it carries `in-progress` and its session still runs, the branch is in that session's hands: leave it, as [The loop](../../../docs/agents/loop.md#what-a-session-does-with-an-issue) says of any issue another session holds.

Done when you can name the merge base, the target's commits since the fork, each area the target removed whole, each suspect pairing, and each conflict outside the removed areas.

## 2. Track it

Where the issue you were given is not the reconciliation's own, file one ([Work tracking](../../../docs/agents/work-tracking.md#the-steps-of-a-tickets-session)) and make it a sub-issue of the source's parent issue. Its acceptance boxes:

- The branch holds the target and every commit of the source, with no conflict left.
- No file of a removed area comes back, and nothing outside a project's folder names a removed project.
- Source work on code that still exists is kept, at the code's new path where the target moved it.
- The target's new code follows the source's conventions.
- CI passes on the pull request, the root check and the coverage of every changed package included.

Bring the session branch to the target's tip first (`git merge --ff-only <target>`, when the branch holds nothing of its own).

## 3. Merge and resolve

Start with `git merge --no-ff --no-commit <source> > <scratchpad>/merge.log 2>&1`. In this merge, **ours** is the target and **theirs** is the source. Resolve one class at a time, in this order:

1. **Removed areas.** For each area the survey lists as removed whole, run `git rm -r -q --cached <area>`, then `rm -rf <root>/<area>`. Remove whole folders, not just the conflicted files: what the source added there merged cleanly and is still in the tree. Done when `git ls-files <area>` prints nothing for every removed area.
2. **Suspect pairings and rebuilt code.** git may have paired unrelated files: one package's `package.json` with another's, or a `CLAUDE.md` symlink shared by twenty packages. A conflict hunk there can come from the wrong file entirely. Handle each conflict at such a path, or in a package the target rebuilt, like this:
   - Take the target's side: `git show <target>:<path> > <path>`, then `git add <path>`. For a path the target holds as a symlink, `git show` prints where it leads: `ln -sfn <that> <path>`.
   - Read the source's real change at the old path: `git diff <base> <source> -- <old path>`.
   - Port only what still has a counterpart in the new code.
   - Delete a test the source added for an API the target replaced: `git rm -q -f <path>`.
3. **Live code both sides changed.** Compose the two sides: keep the target's new parameter and also the source's added step. Read long Markdown lines and table rows with `conflict-words.mjs <path>`. Apply one side's edits onto the other with a scratchpad script that asserts each replacement occurs exactly once, so a miss fails loudly instead of silently.
4. **Mentions and orphans.** Run both scripts before committing.
   - `mentions.mjs <base> <target>` finds source code that still imports, configures or documents removed code. One example is a check the source added that guards a feature the target deleted.
   - `orphans.mjs <base> <source>` finds exports that lost their consumers. Drop each **orphan** together with its tests, its entry re-export, its README or doc rows and its manifest dependency. Then run the script again, since dropping one orphan can orphan the failure class or type it used. For each **review** line, read the files that still name the export: a same-named local symbol elsewhere also counts as a hit.
5. **Lockfile, last**: as [the skill's step for generated files](SKILL.md#2-resolve-by-class-in-this-order) makes it anew, from the target's.

Done when all of these hold:

- `git diff --name-only --diff-filter=U` prints nothing.
- `git grep -n -e '^<<<<<<< ' -e '^>>>>>>> '` prints nothing.
- `mentions.mjs` reports 0, or you will name each remaining mention in the pull request.
- Every orphan is settled.

Commit the merge with a message that states the decision for each class: what stays deleted, where the target's rebuilt code won, which orphans were dropped and what was composed.

## 4. Adopt the source's conventions

1. Install with `npm ci --prefix <repository root>`. Run it alone, with no subagent reading the checkout.
2. Run `relapses.mjs <base> <source> <target>`. For each real **relapse**:
   - Move the code onto the shared import. A helper the source moved into a shared package and that package dropped as unused since (an orphan of an earlier round) comes back to it now that it has a user.
   - Add the shared package to the manifest, and run the lockfile install again.
   - Run that package's tests.
   - Dismiss a hit that only shares a name; name in the pull request any copy that stays on purpose.

The lint of step 5 enforces the conventions that lint rules carry. Done when every relapse is moved or named.

## 5. Check rounds

Each round, run the checks of the workspaces that differ from the target in the background, `VITEST_MAX_WORKERS=4 npx turbo run fmt:check lint typecheck test --filter='[<target>]' --concurrency=34% --continue=dependencies-successful --output-logs=errors-only > <scratchpad>/check-<n>.log 2>&1`, a saturating step on the owner's Mac (`docs/agents/owners-mac.md`). Then run `check-failures.mjs <scratchpad>/check-<n>.log`. Fix in this order:

1. **Lint.** Run `npm run -s lint --prefix <root>/<folder> -- --fix` for each failing package, then fix what remains by hand. The source's checkpoint commits often never ran lint.
2. **Format.** Run `npx vp fmt <files>` once from the repository root. Pass the `--fmt-list` output together with every file you edited, and always after `lint --fix`.
3. **Dependents.** A fix in a shared package can change an exported type. For example, `lint:fix` (`--fix-suggestions`) applies the suggestion of `house/no-optional-undefined`, which strips `| undefined` from an interface field that a caller in another package fills with an `undefined` value. Type-check that package's dependents before the next round.
4. **Load-only failures.** When a test fails only under the check's load, run its file alone with `npx vp test run <file>` from its package. If it passes there, search the issues for it and comment on the match, or file a papercut.
5. **Mode-only changes.** Before each commit, read `git diff --summary`. A test run can flip a file's mode; put it back with `chmod`.

Done when the log ends with `Tasks: <n> successful, <n> total`. What depends on a changed workspace, and the package boundaries, are CI's to check.

## 6. Review

Run the `effect-auditor` scoped to what you wrote: the composed conflicts, the adopted conventions and the check fixes. Name each file in the brief. Fix each finding that does not hold.

## 7. Ship

1. Push the session branch, and open the pull request following the `pr` skill. Its Summary shows the two directions as a text tree: what the target won and why, then what the source's conventions changed in the target's code.
   - Open it ready for review, since CI skips a draft. Where the source's pull request is a draft or unfinished, the body says so in its first line: merging this one lands all of the source's work at once.
   - Carry the source's Merge Danger over into the body.
2. Tick the issue's boxes, and comment on the issue with what was built, the checks and the link.
3. Comment on the source's pull request: the reconciled branch is a place another session can continue from.
4. Watch the pull request as [Work tracking](../../../docs/agents/work-tracking.md) says. Where `Coverage` fails, its log names the workspaces below the floor: run `npm run -s test:coverage` in each, or, where they are many, `coverage.mjs <target> <scratchpad>/coverage` in the background. A source's unfinished checkpoints can land code below the floor in a workspace you never edited, since the merge alone carries it in. Code a test reaches only through a spawned process (`NODE_V8_COVERAGE` unset) counts as uncovered, so cover it with in-process tests.
5. Find the source's issues that the target's removals made obsolete, and treat them as [superseded](../../../docs/agents/work-tracking.md#the-specs-last-ticket): each closes with a comment that names the target's commit, but for one another session holds, which gets the comment alone.

Done when the pull request is open and links every issue it closes, and every box it proves is ticked.
