# @microeinhundert/workspace-checks

## 0.3.0

### Minor Changes

- 9a766c5: `broken-link` reads the `href` and `src` of HTML tags and reports a link `[text][label]` whose label the file does not define. Two new options widen it: `extensions` names the endings of the files it reads (`['.md']` by default), and `repositoryUrls` the web addresses of your repository's own files, whose links it checks like relative ones.

### Patch Changes

- 0a2fd57: When `"type": "commonjs"` in a `package.json` keeps `workspace-checks.config.ts` from loading, the `Fix:` line names that `package.json` and says to set `"type": "module"`.
- b78c644: The JSON Schema of the configuration describes every key of `names`, such as which paths `allowedIn` covers. The README says that a TypeScript configuration needs `"type": "module"` in the root `package.json`, and names `unused-exports`.
- 0a2fd57: Outside a repository with workspaces, the message says that no `package.json` declares `workspaces`, where it looked, and which `package.json` is broken. It said that a `package.json` was missing.
- 2b495b3: `vite-plus-pins` reports a repository whose dependencies are not installed as a Violation that names the install (`npm ci --prefix <root>`). Until now the run ended in a bare `NotFound` for vite-plus's `package.json`.

## 0.2.2

### Patch Changes

- 2d08096: A run from the source (`MICROEINHUNDERT_SOURCE=true`) keeps Node's compile cache in the package's `node_modules/.cache/<tool>/compile-cache`, no longer in a `src/node_modules` folder.
- 15fa2a9: A command that fails with a long answer prints all of it: the process ended before a pipe that is read slowly had taken what was written, on the Mac after the first 64 KB, and now ends once standard output and standard error have flushed, whatever its exit code. An exception that comes while it waits for them is reported, and neither it nor SIGHUP, SIGINT or SIGTERM changes that code.
- 15fa2a9: What a kit says of a failure's cause, in a message or the log, is complete and short:

  - **What an error holds in an Effect `Cause`** is named, every defect once and five at most (`cause=TypeError: …`), where the text said only "Constructor adapter can only throw schema issues".
  - **A failed validation** says what was expected and where (`cause=Expected number at ["count"]`), in place of nothing or of the whole tree of the Schema.
  - **A failure of the file system or a process** is told once, with the system's error (`PlatformError: NotFound: FileSystem.open (/config) (cause=Error: ENOENT: …)`), and no message holds Effect's type markers.
  - **A value that is no error** is cut at 300 characters.

- 2d08096: A configuration whose load rejects with Effect's `Fiber.runLoop: Not a valid effect` as a bare string, as Effect's runtime rejects it, now names a rebuild as the possible cause like the `Error` form, and a `TypeError` reading `bind` of `null` or any other bug of the configuration is no longer told to retry.
- 2d08096: In a checkout that holds workspace-checks' `src/`, the `workspace-checks` stand-in runs the bin from there where `dist/` is missing or cannot be loaded, instead of stopping with the build to run.
- 2d08096: A configuration that cannot load because it imports a name its module does not export now says why. If the module is a chunk of a bundle that a build is rewriting, the message says to retry in a moment. If it is a package whose installed build is older than the configuration, the message names the build to run or the update to install.
- 2d08096: The `workspace-checks` command now starts through the kit launcher that every kit of this family shares. A build that cannot run now says `workspace-checks cannot run:`, why, and on a `Fix:` line the build to run. Setting `MICROEINHUNDERT_SOURCE=true` runs the kit from its source where the package holds it, without trying the build.
- 2d08096: The `mention` Check no longer counts an absolute web URL (`https://…`) as a mention of a project: a link to a project's published site, outside the repository, names nothing the project's folder must own.
- 15fa2a9: On a Node.js that is too old for it, `workspace-checks` now says how to get the right one, after which version it needs and which it found: quit the app that ran it and open it again, or start the app or the command from a shell with a newer Node.js. It says so too where its build is missing, instead of ending with a stack trace or naming a build that would not help.
- 2d08096: The `unused-exports` Check now reads a regex literal as opaque, so a regex that holds a backtick or `/*` no longer hides the exports after it from the Check, and a template literal whose substitution nests a template no longer does either. It also reads `export type * from`, `export *` through any depth of modules (never passing a default export on, as `export *` does not), `import()` of a template literal, string-named members and destructured exports; a destructured export that nests a pattern names no wrong export.
- 15fa2a9: A command that throws a value with no conversion to a text while it loads, such as an object without a prototype, ends with exit code 2 and says what was thrown. It ended with Node's 1 before, which reads as Violations.
- 2d08096: Add the built-in Check `unused-exports`, which reports an export that no other module imports, or that only tests import. Configuration files and the stories and settings of Storybook count as used.
- 9420a3b: In a git worktree or a submodule that lies inside another repository, `workspace-checks` never takes the repository around it for its own: where the root `package.json` is no valid JSON, it fails, and no longer checks the files of the other checkout.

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
