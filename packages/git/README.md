# @microeinhundert/git

Typed reads of git over a working copy, and the `owner/name` of a repository parsed from any form that names it. The package is private; a published package takes it as a devDependency and bundles it.

## Usage

```ts
import { changedPaths, gitText, headCommit, parseRepositorySlug } from '@microeinhundert/git';
```

## Reference

### Reads of a working copy

Each read takes the folder of the working copy, its arguments and a deadline, which is the caller's: there is no default, since a status of a cold checkout and a read of the config file differ by orders of magnitude. `gitRun` is the escape hatch for a command no other read covers: it gives the outcome whatever the exit code. They run on a `ChildProcessSpawner` and fail with one tagged failure, `GitFailed`, whose `reason` a caller matches to word its own.

Every read runs with `GIT_OPTIONAL_LOCKS=0` (a `git status` never writes the index another git holds) and `GIT_TERMINAL_PROMPT=0` (a git that wants a password fails instead of waiting), no standard input but the text a caller gives, and the process stopped at its deadline and killed after `PROCESS_GRACE`.

`isUnderGitEntry(folder)` asks the file system, not git, whether the folder's real path or one above it holds a `.git` entry. A caller to whom "no repository" is an answer asks it where git refuses, since git words that refusal in the machine's language and also gives it for a repository it cannot read. It runs on `FileSystem` and `Path`, needs no deadline and fails with `PlatformError` where it cannot look. It does not follow `GIT_CEILING_DIRECTORIES`, a file system boundary or `GIT_DIR`.

### Git in tests

`git` of `@microeinhundert/git/testing` runs the git calls a test makes itself with no configuration of the machine's, a fixed identity and `main` as the first branch. `hermeticGit(effect)` gives the code under test the same environment: every git it starts runs with an empty global configuration of its own, no system configuration and none of the variables that point git elsewhere. Wrap the effect with it where a test reads what git reports through the code under test (a remote's URL, a configured value): a developer's global `url.<base>.insteadOf` would otherwise make the test pass on one machine and fail on another. The wrapped effect shares the caller's scope, so the empty config file lives until that scope closes and a resource the effect leaves in scope stays open. A piped command (`PipedCommand`) passes through unchanged, and a service that captured the spawner when its layer was built does not see the replacement: build such a service inside the wrapped effect.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
