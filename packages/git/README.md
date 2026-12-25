# @microeinhundert/git

Typed reads of git over a working copy, and the `owner/name` of a repository parsed from any form that names it. The package is private; a published package takes it as a devDependency and bundles it.

## Usage

```ts
import { changedPaths, gitText, headCommit, parseRepositorySlug } from '@microeinhundert/git';
```

## Reference

### Reads of a working copy

Each read takes the folder of the working copy, its arguments and a deadline, which is the caller's: there is no default, since a status of a cold checkout and a read of the config file differ by orders of magnitude. They run on a `ChildProcessSpawner` and fail with one tagged failure, `GitFailed`.

| Read                                                                     | Answers                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gitRun(root, args, deadline)`                                           | the `ProcessRun` (exit code and both outputs) whatever the exit code: the escape hatch for a command no other read covers                                                                                                                                     |
| `gitRunWithin(root, args, { deadline, grace?, environment?, input? })`   | `gitRun` with a grace after `SIGTERM` of your own (`PROCESS_GRACE` when not given) and variables of your own, and a text on standard input; `REDIRECTING_GIT` removes the ones that point git at another repository, which a git hook sets for what it starts |
| `gitStdout`, `gitText(root, args, deadline)`                             | standard output as written, or trimmed; any exit code but 0 fails                                                                                                                                                                                             |
| `gitRead(root, args, deadline)`                                          | `Option` of the output without its final line break: none for any exit code but 0 (an unset setting, an unknown ref, no repository)                                                                                                                           |
| `gitFind(root, args, deadline)`                                          | `Option` of the trimmed output where exit code 1 means no (`merge-base`, `check-ignore`, `rev-parse --verify --quiet`): none for 1, a failure for any other non-zero code                                                                                     |
| `commitCount(root, range, deadline)`                                     | how many commits a range has (`['main..topic']`), by `rev-list --count`; an output that is no count fails, naming what git printed                                                                                                                            |
| `headCommit(root, deadline)`                                             | the commit `HEAD` names (`rev-parse --verify HEAD`)                                                                                                                                                                                                           |
| `verifyCommit(root, ref, deadline)`                                      | `Option` of the commit a ref names                                                                                                                                                                                                                            |
| `mergeBase(root, revision, deadline)`                                    | `Option` of the commit where `HEAD` meets the revision: none for histories with no commit in common                                                                                                                                                           |
| `changedPaths(root, { base, to?, relative?, followRenames? }, deadline)` | the paths `git diff --name-only -z` lists, exactly as git names them (a rename counts as both its paths unless `followRenames`)                                                                                                                               |
| `originUrl(root, deadline)`                                              | `Option` of the `origin` remote's URL                                                                                                                                                                                                                         |
| `isIgnored(root, path, deadline)`                                        | whether `git check-ignore` ignores the path                                                                                                                                                                                                                   |
| `ignoredPaths(root, paths, deadline)`                                    | the paths `git check-ignore` ignores among some, as they are given, however many there are                                                                                                                                                                    |

Every read runs with `GIT_OPTIONAL_LOCKS=0` (a `git status` never writes the index another git holds) and `GIT_TERMINAL_PROMPT=0` (a git that wants a password fails instead of waiting), no standard input but the text a caller gives, and the process stopped at its deadline and killed after `PROCESS_GRACE`.

`GitFailed` carries `args`, `folder`, a `message` (`git <args> in <folder>: <why>`) and a `reason`: effect-kit's `ProcessNotStarted`, `ProcessLost`, `ProcessSignalled` and `ProcessTimedOut`, or `GitRefused` (`exitCode`, `stderr`) for an exit code that was no answer. A caller words its own failure by matching the `reason` in one place (its own failure type, with its own `Fix:` line); retries stay with the caller.

`isUnderGitEntry(folder)` asks the file system, not git, whether the folder's real path or one above it holds a `.git` entry. A caller to whom "no repository" is an answer asks it where git refuses, since git words that refusal in the machine's language and also gives it for a repository it cannot read. It runs on `FileSystem` and `Path`, needs no deadline and fails with `PlatformError` where it cannot look. It does not follow `GIT_CEILING_DIRECTORIES`, a file system boundary or `GIT_DIR`.

### GitHub's command line

`ghRun({ args, cwd?, input? }, { deadline, grace? })` runs `gh` on the same bounded process and gives its exit code and both outputs; it fails with `ProcessUnfinished` when `gh` does not run to an exit code. What an exit code means is the caller's to word.

### Git in tests

`git` of `@microeinhundert/git/testing` runs the git calls a test makes itself with no configuration of the machine's, a fixed identity and `main` as the first branch. `hermeticGit(effect)` gives the code under test the same environment: every git it starts runs with an empty global configuration of its own, no system configuration and none of the variables that point git elsewhere. Wrap the effect with it where a test reads what git reports through the code under test (a remote's URL, a configured value): a developer's global `url.<base>.insteadOf` would otherwise make the test pass on one machine and fail on another. The wrapped effect shares the caller's scope, so the empty config file lives until that scope closes and a resource the effect leaves in scope stays open. A piped command (`PipedCommand`) passes through unchanged, and a service that captured the spawner when its layer was built does not see the replacement: build such a service inside the wrapped effect.

### Repository slug

`parseRepositorySlug(text)` reads any form that names a repository into `{ host, owner, name }`, or none: an https, ssh, scp-style or git remote URL (with credentials, a port, a trailing slash or `.git`), npm's `git+https://…` form and its `owner/name` and `github:owner/name` shorthand (which name a repository on `github.com`). `parseRepositoryField` reads a manifest's `repository` (a string, or an object with a `url`), `repositorySlugText` gives `owner/name`, and `RepositoryShorthand` is the schema of exactly `owner/name` (`GITHUB_REPOSITORY`), decoded into a slug.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
