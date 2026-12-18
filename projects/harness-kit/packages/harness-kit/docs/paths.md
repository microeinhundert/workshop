# The new-file Policy

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `new-file` refuses a new file whose name carries a timestamp that is no real time or is far from the clock. The 1.x Policies that kept writes out of protected, generated or unlisted paths are gone in 2.0: a `permissions.deny` rule such as `Edit(/secrets/**)` does that natively ([Permissions and the sandbox](permissions.md)).

## A new file's timestamp is checked

`new-file` judges the files a `PreToolUse` call would write (`callWrites`: the editing tools' paths, and `shellWrites` for Bash, which reads the files a command writes through redirections, `tee`, in-place edits, copies, moves, removals and the like). Its glob is relative to the folder the Policy works in (`PolicyRoot`), so an entry with a `stack` judges paths from that stack's folder. Every glob of the kit goes through `src/shared/model/glob-match.ts`: Effect's `Glob` with `dot: true` (so `**` sees `.github` and `.claude`), and `GlobSchema`, which refuses at decoding a glob that starts at `/` or holds a `.` or `..` segment, since it would match no relative path.

**`new-file`** (P9, its rule `new-file-rule.ts`): `{ glob, nameRegex, timestampWithinMinutes?, exemptTrackedByGit?, hint? }` refuses a new file the glob matches, written by `Write` or by Bash, whose name carries (in the first capture group of `nameRegex`) a `%Y%m%d%H%M%S` timestamp that is no real UTC time or lies more than `timestampWithinMinutes` (15) from the clock. A file that exists is a rewrite, and a name git already knows, tracked, untracked or in the history of any branch (`knownToGit`, from the nearest existing folder), is a move or a restore, unless `exemptTrackedByGit` is `false`; outside a repository every new file is checked. It fails open: a git that cannot be run, does not answer within 3 seconds or fails inside a repository fails the Policy with `GitLookupFailed`, which its fail mode turns into an allow and a `policy_failed_open` line on standard error, never a refusal of a file it could not judge.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What               | Where                                             |
| ------------------ | ------------------------------------------------- |
| `new-file`         | `src/features/paths/`                             |
| What a call writes | `src/features/protection/lib/tool-call-writes.ts` |
| Glob matching      | `src/shared/model/glob-match.ts`                  |

### Files named on this page

| Symbol                   | File                                              |
| ------------------------ | ------------------------------------------------- |
| `callWrites`             | `src/features/protection/lib/tool-call-writes.ts` |
| `shellWrites`            | `src/features/protection/model/shell-writes.ts`   |
| `new-file`               | `src/features/paths/lib/new-file-constructor.ts`  |
| `timestampWithinMinutes` | `src/features/paths/model/file-timestamp.ts`      |
| `knownToGit`             | `src/features/paths/api/git-known-name.ts`        |
