# @microeinhundert/git

git as the kits that read a repository share it. The package is private and never a runtime dependency: a published tool (`harness-kit`, `release-kit`) lists it as a devDependency and bundles it into its `dist/`, code and declarations (`deps.alwaysBundle` and `dts.alwaysBundle` of its build), as it does `@microeinhundert/effect-kit` and `@microeinhundert/kit-foundation`. It depends on `effect` and `@microeinhundert/effect-kit` (`runBoundedProcess`), names no project, and is tagged `library` in Turborepo's boundaries.

```ts
import { changedPaths, gitText, headCommit, parseRepositorySlug } from '@microeinhundert/git';
```

## Reads of a working copy

Each read takes the folder of the working copy, its arguments and a deadline, which is the caller's: there is no default, since a status of a cold checkout and a read of the config file differ by orders of magnitude. They run on a `ChildProcessSpawner` and fail with one tagged failure, `GitFailed`.

| Read                                                                     | Answers                                                                                                                                                                   |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gitRun(root, args, deadline)`                                           | the `ProcessRun` (exit code and both outputs) whatever the exit code: the escape hatch for a command only one kit runs                                                    |
| `gitStdout`, `gitText(root, args, deadline)`                             | standard output as written, or trimmed; any exit code but 0 fails                                                                                                         |
| `gitRead(root, args, deadline)`                                          | `Option` of the output without its final line break: none for any exit code but 0 (an unset setting, an unknown ref, no repository)                                       |
| `gitFind(root, args, deadline)`                                          | `Option` of the trimmed output where exit code 1 means no (`merge-base`, `check-ignore`, `rev-parse --verify --quiet`): none for 1, a failure for any other non-zero code |
| `headCommit(root, deadline)`                                             | the commit `HEAD` names (`rev-parse --verify HEAD`)                                                                                                                       |
| `verifyCommit(root, ref, deadline)`                                      | `Option` of the commit a ref names                                                                                                                                        |
| `mergeBase(root, revision, deadline)`                                    | `Option` of the commit where `HEAD` meets the revision: none for histories with no commit in common                                                                       |
| `changedPaths(root, { base, to?, relative?, followRenames? }, deadline)` | the paths `git diff --name-only -z` lists, exactly as git names them (a rename counts as both its paths unless `followRenames`)                                           |
| `originUrl(root, deadline)`                                              | `Option` of the `origin` remote's URL                                                                                                                                     |
| `isIgnored(root, path, deadline)`                                        | whether `git check-ignore` ignores the path                                                                                                                               |

Every read runs with `GIT_OPTIONAL_LOCKS=0` (a `git status` never writes the index another git holds) and `GIT_TERMINAL_PROMPT=0` (a git that wants a password fails instead of waiting), no standard input, and the process stopped at its deadline and killed after `PROCESS_GRACE`.

`GitFailed` carries `args`, `folder`, a `message` (`git <args> in <folder>: <why>`) and a `reason`: effect-kit's `ProcessNotStarted`, `ProcessLost`, `ProcessSignalled` and `ProcessTimedOut`, or `GitRefused` (`exitCode`, `stderr`) for an exit code that was no answer. A tool words its own failure by matching the `reason` in one place (harness-kit's `GitReadFailed`, release-kit's `GitCommandFailed` with its `Fix:` line); retries stay with the tool.

## Repository slug

`parseRepositorySlug(text)` reads any form that names a repository into `{ host, owner, name }`, or none: an https, ssh, scp-style or git remote URL (with credentials, a port, a trailing slash or `.git`), npm's `git+https://…` form and its `owner/name` and `github:owner/name` shorthand (which name a repository on `github.com`). `parseRepositoryField` reads a manifest's `repository` (a string, or an object with a `url`), `repositorySlugText` gives `owner/name`, and `RepositoryShorthand` is the schema of exactly `owner/name` (`GITHUB_REPOSITORY`), decoded into a slug.
