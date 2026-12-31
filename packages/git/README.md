# @microeinhundert/git

This package reads git in a working copy and gives typed results. It also finds the `owner/name` of a repository in any form that names it. The package is private.

## Usage

```ts
import { changedPaths, gitText, headCommit, parseRepositorySlug } from '@microeinhundert/git';
```

If a published package needs these functions, add this package as a devDependency and bundle it.

## Reference

### Reads of a working copy

Give each read the folder of the working copy, its arguments and a deadline. There is no default deadline, because the times differ too much: the status of a cold checkout is much slower than a read of the config file. The reads run on a `ChildProcessSpawner`. They fail with one tagged failure, `GitFailed`. Match its `reason` to write your own message.

For a command that no other read covers, use `gitRun`. It gives the outcome for every exit code.

Every read runs with these settings:

- `GIT_OPTIONAL_LOCKS=0`: a `git status` never writes the index that another git holds.
- `GIT_TERMINAL_PROMPT=0`: if git needs a password, it fails and does not wait.
- No standard input, unless you give a text.
- At the deadline the process is stopped. After `PROCESS_GRACE` it is killed.

`isUnderGitEntry(folder)` tells whether the real path of the folder, or a folder above it, contains a `.git` entry. Use it when git refuses and "no repository" is a valid answer. The message of git does not tell you: it is in the language of the machine, and git gives the same message for a repository that it cannot read.

- It asks the file system, not git. It runs on `FileSystem` and `Path`, and needs no deadline.
- If it cannot look, it fails with `PlatformError`.
- It does not follow `GIT_CEILING_DIRECTORIES`, a file system boundary or `GIT_DIR`.

### GitHub's command line

`ghText` runs `gh` and gives what it printed. If GitHub refuses, it fails with `ToolFailed`, which starts with your own words. To read the exit code yourself, use `ghRun`.

### Git in tests

`git` of `@microeinhundert/git/testing` runs the git commands of the test itself. It uses no configuration of the machine, a fixed identity, and `main` as the first branch. Give it `BY_GITHUB` as the environment for a commit that GitHub made, such as a merged pull request.

`hermeticGit(effect)` gives the code under test the same environment. Every git that this code starts has an empty global configuration, no system configuration, and none of the variables that point git to another place. Use it when a test reads what git reports through the code under test, such as the URL of a remote. Without it, a global `url.<base>.insteadOf` of a developer changes the result on that machine.

- The wrapped effect shares the scope of the caller. The empty config file and each resource that the effect leaves in scope stay until that scope closes.
- A piped command (`PipedCommand`) does not change.
- A service that captured the spawner when its layer was built does not see the replacement. Build such a service inside the wrapped effect.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).
