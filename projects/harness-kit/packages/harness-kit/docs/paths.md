# Path policies

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** four Policies judge the files a tool call would write: protected paths, generated folders, an allow-list of folders, and timestamped new files. They read shell commands the same way self-protection does.

## Path policies keep files where they belong

Four constructors in `src/features/paths/` judge the files a `PreToolUse` call would write, read the same way as self-protection reads them (`callWrites`, the editing tools' paths, and `shellWrites` for Bash). Their globs are relative to the folder the Policy works in (`PolicyRoot`), so an entry with a `stack` judges paths from that stack's folder. Every glob of the kit goes through `src/shared/model/glob-match.ts`: Effect's `Glob` with `dot: true` (so `**` sees `.github` and `.claude`), and `GlobSchema`, which refuses at decoding a glob that starts at `/` or holds a `.` or `..` segment, since it would match no relative path.

- **`protected-paths`** (P7, its rule `protected-paths-rule.ts`): `{ paths, hint? }` refuses a Bash command that would write a path the globs match, or remove a folder that holds one, and asks the user about a write or evaluated code it cannot resolve ([The file guards let a Bash call through only when they can resolve it](guards.md#the-file-guards-let-a-bash-call-through-only-when-they-can-resolve-it)); the editing tools are left to Claude Code's permission prompt. A command the parser cannot read completely is refused when its raw text names a plain segment of a glob next to a word that may write, and asked about otherwise. A language interpreter run whose code (inline code, a readable script, the text and files fed to its input) names a protected path is refused too (`interpreterNaming`, `protection/lib/interpreter-code.ts`, the reading `self-protection` shares; `codeMentions`, in `paths/model/code-mentions.ts`, turns each glob into the pattern that finds it in code: a path without a wildcard by itself and by its file name, a path with one as the glob read as one token of code, its wildcards standing for the characters of a path, so `keys/id_[rd]sa` finds `keys/id_rsa`; a name counts only where it starts a file or folder name, so `.env*` finds `.env.local` but not `process.env`, `os.environ` or `import.meta.env`, and a name a glob ends with only where no more name or member follows, so `*.pem` finds `server.pem` but not `cert.pem.length`; a glob of more brace alternatives than a guard reads makes every interpreter run with code refused, as the write side protects everything below its folder; the blind spot of a folder glob, `secrets/**`, is that code which enters the folder first and names a file in it by a bare name (`cd secrets && node -e …`, `path.join('secrets', name)`) is not seen, since the folder's bare name is a common word in code (`import secrets`) and would refuse harmless code), after the write checks and before the questions; the refusal carries the configured `hint`. An extending configuration may add paths but not drop one.
- **`generated-paths`** (P7, its rule `generated-paths-rule.ts`): `{ mirrors: [{ path, stamp?, sourceField?, hint? }] }` refuses every write, by an editing tool or Bash, into a generated mirror's folder (by whole segments). A mirror with a `stamp` is the generated mirror only while that file exists in its folder, so another repository's folder of the same name passes. The fix is the mirror's `hint` with `{source}` replaced by the `sourceField` (`source`) of the file's front matter, else a pointer at that header line. An extending configuration may add mirrors but not drop one or add a stamp.
- **`allowed-paths`** (P7, its rule `allowed-paths-rule.ts`): `{ allowOnly, outsideRoot?, resolveSymlinks?, hint? }` refuses a change inside the Policy's folder that no glob matches. It judges the path where the file system puts it (`physicalPath`, `..` takes the physical parent, every symbolic link is followed, a missing tail is kept as written, and an editing tool's path is taken as written so its `..` resolves physically), unless `resolveSymlinks` is `false`. A change outside the folder passes unless `outsideRoot` is `deny`. It fails closed; with a `stack` that means closed in that stack only, since elsewhere it does not run. `allowOnly` is a list of globs or `{ "file": … }`, a file of globs (`listLines`, each line checked with `GlobSchema` when it is read, a bad one or a missing file failing the Policy with `AllowedPathsListInvalid` or the read's error; the path resolves as `declaredPath` does, `./` and `../` from the folder of the configuration file that names the entry, the entry's `configFolder`); a file holding no glob allows nothing inside the folder, and an extending entry may not swap a list for a file or a file for a list (its `loosenings` cannot compare them) nor name another file. An empty `allowOnly` list is refused by the configuration, so a missing list never lets everything through. An extending configuration may narrow the globs but not widen them, allow changes outside or stop resolving links.
- **`new-file`** (P9, its rule `new-file-rule.ts`): `{ glob, nameRegex, timestampWithinMinutes?, exemptTrackedByGit?, hint? }` refuses a new file the glob matches, written by `Write` or by Bash, whose name carries (in the first capture group of `nameRegex`) a `%Y%m%d%H%M%S` timestamp that is no real UTC time or lies more than `timestampWithinMinutes` (15) from the clock. A file that exists is a rewrite, and a name git already knows, tracked, untracked or in the history of any branch (`knownToGit`, from the nearest existing folder), is a move or a restore, unless `exemptTrackedByGit` is `false`; outside a repository every new file is checked. It fails open: a git that cannot be run, does not answer within 3 seconds or fails inside a repository fails the Policy with `GitLookupFailed`, which its fail mode turns into an allow and a `policy_failed_open` line on standard error, never a refusal of a file it could not judge.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                   | Where                                             |
| ---------------------- | ------------------------------------------------- |
| The four path Policies | `src/features/paths/`                             |
| What a call writes     | `src/features/protection/lib/tool-call-writes.ts` |
| Glob matching          | `src/shared/model/glob-match.ts`                  |

### Files named on this page

| Symbol                   | File                                                    |
| ------------------------ | ------------------------------------------------------- |
| `callWrites`             | `src/features/protection/lib/tool-call-writes.ts`       |
| `protected-paths`        | `src/features/paths/lib/protected-paths-constructor.ts` |
| `generated-paths`        | `src/features/paths/lib/generated-paths-constructor.ts` |
| `source`                 | `src/features/paths/model/front-matter.ts`              |
| `allowed-paths`          | `src/features/paths/lib/allowed-paths-constructor.ts`   |
| `physicalPath`           | `src/features/paths/api/physical-path.ts`               |
| `new-file`               | `src/features/paths/lib/new-file-constructor.ts`        |
| `timestampWithinMinutes` | `src/features/paths/model/file-timestamp.ts`            |
| `knownToGit`             | `src/features/paths/api/git-known-name.ts`              |
