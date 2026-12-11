# Hand-off checks

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** two checks look at what a turn hands off: a current pull request for every pushed branch, and issue keys linked in the final reply. They fail open, and block a stop once per state.

## Hand-off checks: pull requests and references

Two constructors (`spec.md` P13 and P14) check what a turn hands off; neither is on by default and each fails open within 30 seconds (`references` 10). Each is a `builtInConstructor`: `<name>-constructor.ts` holds the options schema and matchers, `<name>-rule.ts` loads on demand. Both are `stopCheck`s, so they judge only a session with a Touch (an edit on the branch, `docs/session.md`), wait for running background agents and block once per state. P15 and P16, which kept an issue's status and fields in step, read the agent's commands to act and were removed with the command screening (#1911).

- **`pull-request`** (P13): `{ "use": "pull-request", "id": "pull-request", "options": { "protectedBranches": ["main"], "remote": "origin", "exists": { "integrationBranches": ["epic/*"], "createHint": "gh pr create --draft --base {base} --title \"<the issue’s title>\" --body-file <file>", "seenMinutes": 60 }, "currency": { "checks": ["ahead", "stale_body", "open_threads", "ready_when_finished"], "threadMarker": "<!-- harness-thread: (open|fixed) -->", "finishMarker": "<!-- harness-finish -->", "readyVerdict": "ready", "finishAuthors": ["author"], "finishPattern": "<optional: a pattern with a named group sha>" } } }`, every option optional with these defaults (`protectedBranches` the repository's default branch, which `<remote>/HEAD` names, else `main`) and a section switched off with `false`. At a stop, `exists` asks every touched work branch (not shared or a deploy branch of the repository's project) that holds a commit beyond the remote branches it may be cut from (protected and integration branches, and the remote branches it builds on that no base holds) for a pull request in any state (`pr_get` by branch, remembered for `seenMinutes` in the session state `pr-seen/`), naming the base whose fork point is the newest (an integration branch at that point wins) and the create hint; a commit counts as the branch's own only beyond the fork points its reflogs give (`git merge-base --fork-point` against each remote branch but its own, `pull-request-inherited.ts`), so commits inherited from a rebased, amended or advanced parent do not count, and a fresh clone, which has no reflog, falls back to the bases and dependencies alone; a worktree copy (`copies`) whose sibling has an open pull request is told to push to it, merging it first when behind. `currency` asks the open, non-fork pull request each touched branch answers for (its own, else its worktree original's) to carry its commits (counted from the head commit, else the remote head), to have a body edited after its head commit, to owe no unresolved thread an answer (the newest marker reads `open`), and not to stay a draft once a finish comment by one of `finishAuthors` (default the pull request's author, the token `author`) reads `ready <head>` on the line after the marker, or matches `finishPattern` (a regular expression with a named group `sha` naming the head, which replaces that line rule; `config check` refuses one without the group; the comment is still the newest one carrying `finishMarker`); thread paths lose control characters and a URL off the forge is dropped.
- **`references`** (P14): `{ "use": "references", "id": "references", "options": { "kinds": ["tracker_key", "hash_number", "owner_repo_number", "pr_word_number"], "keyPrefixes": ["T"], "ruleDoc": "rules/writing.md" } }` blocks a stop whose final reply (`last_assistant_message`, else every text block of the transcript's last assistant message) names a reference bare: a tracker key whose project is listed (`keyPrefixes`, else the repository project's `tracker.projects`; the key pattern from the tracker's `capabilities`), `#123`, `owner/repo#123` or "PR 123" whose link appears nowhere in the reply (`bareReferences`); fenced code, inline code, quotes, link texts and URLs are skipped, a key followed by `-<digit>` (a sprint name) is none. Its `when` option (`touched` by default, `changed`, `always`; `scopedStopCheck`, `docs/session.md`) runs it in a session with no Touch, which a session that only reports is.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What           | Where                        |
| -------------- | ---------------------------- |
| `pull-request` | `src/features/pull-request/` |
| `references`   | `src/features/references/`   |

### Files named on this page

| Symbol           | File                                               |
| ---------------- | -------------------------------------------------- |
| `pull-request`   | `src/features/pull-request/`                       |
| `references`     | `src/features/references/`                         |
| `bareReferences` | `src/features/references/model/bare-references.ts` |
