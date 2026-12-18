# @microeinhundert/workspace-checks

## 0.2.1

### Patch Changes

- 0f843b1: The atomic write the bin uses no longer leaves its temporary file behind when the write fails after the file was created, and the source hashes of a build leave out symbolic links below a source.
- 0f843b1: A Check that reads a workspace's dependency fields reads them in the order `@microeinhundert/workspaces` lists them (dependencies, devDependencies, optionalDependencies, peerDependencies), so the findings of a manifest that names a package in several fields come in that order; the list is no longer copied into the package. A command of git that did not finish says so in the wording shared with the other kits: "had not finished after <time>", or "was stopped by <signal> before it finished". The supported platforms and Node version are read from one table (`src/app/supported-environment.ts`) that a test holds equal to the manifest's `os` and `engines.node`.

## 0.2.0

### Minor Changes

- dc70027: A Check written in code can import Effect's encoding modules (`Base64`, `Hex` and the rest) from `@microeinhundert/workspace-checks/effect/encoding`, the copy the command line has already loaded.

### Patch Changes

- 6c8a12a: An extending `broken-link` entry can no longer skip a folder the entry it extends does not: the loosening compares the folders the skips resolve to, not their text, so `./x/y` written in another folder is caught. A skip that resolves to the repository root skips the whole repository, and an extended entry whose options do not decode names its own file.
- dc70027: `--help`, `--version`, `--completions` and a declined `--wizard` now exit with `2` and say on standard error that the run ended with no verdict: they print their answer without checking anything, so a gate that runs `workspace-checks check --help` by mistake no longer reads it as a pass.
- dc70027: The help of `--json` says what goes where: the result as one JSON value on standard output, and, when the run fails, its one-line summary on standard error.
- dc70027: The text files a Check reads now include the new files git does not ignore, besides the files it tracks, so a new file that breaks a Check fails before `git add` rather than once it is staged. The configuration files and the baseline are still left out, and so is an untracked symbolic link, which is read neither as the file it points to nor, when it points to a folder, as a failure of the whole run.
- dc70027: The type of the files a Check receives is now `TextFile`, since it holds the new files git does not ignore as well as the files it tracks. `TrackedFile` is gone: import `TextFile` instead.
- dc70027: The failure of the file listing is now `TextFilesUnlisted` (it was `TrackedFilesUnlisted`), named like the text files it lists, which include the untracked files git does not ignore. Code that matches the tag or imports the class takes the new name.
- dc70027: `entry-module` accepts the declaration of a file a subpath names as its target under the `types` condition (`./tokens.module.css` → `tokens.module.css.d.ts`).

## 0.1.0

### Minor Changes

- 5826731: The first release of workspace-checks on npm: the `workspace-checks` command line, which runs the Checks one `workspace-checks.config.ts` places and compares what they find with the repository's baseline (`check`, `baseline sync`, `baseline check`, `config check`, `explain`), the built-in Checks of a workspaces monorepo's structure, the library to write a repository's own Checks with, and `./testing` to test them.

### Patch Changes

- 5826731: The `mention` Check no longer reports a file for citing the configuration files or the baseline workspace-checks reads, such as `workspace-checks.config.ts` or `workspace-checks.baseline.json`, as a mention of a project of the same name, and a Check written in code finds the baseline's path in the check context as `baselineFile`.
- 1efcc14: The README on npm has the same sections as every README of the repository: usage (requirements, install, quick start), documentation and license.
