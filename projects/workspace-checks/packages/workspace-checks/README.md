# @microeinhundert/workspace-checks

A configurable kit of whole-repository checks for an npm-workspaces monorepo: where each workspace sits and what it is called, what its entry modules are called, which workspaces depend on which, where a project's name may appear, the retired names, each project's own files, the Markdown links, the MCP configuration parity and the vite-plus pins. One configuration file, `workspace-checks.config.ts`, places the Checks a repository wants, and one command line, `workspace-checks` (`src/app/cli.ts`, with its `effect/cli` subcommands in `src/app/cli/`), runs them from its bundled build and compares what they find with the repository's baseline of known Violations. A repository's own Checks are built with the same library and placed beside the built-in ones. The design is spec #1371 and [ADR 0030](../../../../docs/adr/0030-workspace-checks-is-a-configurable-kit.md), which takes the harness kit's conventions as its contract, and [ADR 0031](../../../../docs/adr/0031-workspace-checks-is-published-and-shared-code-may-use-a-published-project-package.md), which publishes it to npm from this folder ([Releasing](#releasing)): its code names nothing of this repository, and its build bundles every workspace it is built from (`@microeinhundert/kit-foundation`, the configuration and command-line machinery shared by configurable kits, `@microeinhundert/effect-kit` and `@microeinhundert/workspaces`), so `effect` and `@effect/platform-node` are its only runtime dependencies.

## Documentation

The users' documentation is the package's docs site, **[microeinhundert.com/workspace-checks](https://microeinhundert.com/workspace-checks/)**, the manifest's `homepage`: getting started, the configuration, the baseline, the built-in Checks, writing your own Checks, the command line with its exit codes, how it differs from the harness kit, and a reference of every command, configuration key and built-in Check generated from the code. Its source is the project's docs contribution, [`apps/docs/`](../../apps/docs/README.md), and npm shows the README written for it, [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md). This README holds the documentation as well, for contributors with the source modules each part lives in, in the order of the harness kit's docs: getting started, the built-in Checks, the concepts, extending it, the command line, how it differs from the harness kit, and its glossary.

### Getting started

**Requirements**: Node.js 26 or newer, on macOS or Linux (the manifest's `engines` and `os`; the bin refuses another platform or an older Node before it loads anything, and says what it needs and what it found); git; a repository whose root `package.json` declares npm-style `workspaces`.

1. Create `workspace-checks.config.ts` at the root of the repository. This one describes a monorepo with shared workspaces in `apps/` and `packages/` and projects in `projects/<project>/`, whose packages are named `@acme/<name>` and `@acme/<project>-<name>`, and places five of the built-in Checks:

   ```ts
   import { defineConfig } from '@microeinhundert/workspace-checks';

   export default defineConfig({
     checks: [
       { id: 'location', use: 'location' },
       { id: 'name', use: 'name' },
       { id: 'dependency', use: 'dependency' },
       { id: 'project-files', use: 'project-files' },
       {
         hint: 'Fix the link, or ask in #docs before skipping a file.',
         id: 'broken-link',
         options: { skip: ['CHANGELOG.md'] },
         use: 'broken-link',
       },
     ],
     layout: {
       projects: { folder: 'projects', globs: ['apps/*', 'packages/*'] },
       shared: ['apps/*', 'packages/*'],
     },
     naming: { scope: '@acme/' },
     projectFiles: { required: ['README.md'] },
   });
   ```

2. Check it. A misspelt key or option is an error, so a typo never turns a Check off:

   ```sh
   npx workspace-checks config check
   ```

3. Record what the repository already violates, so that the checks pass today and fail on anything new:

   ```sh
   npx workspace-checks baseline sync
   ```

4. Commit `workspace-checks.config.ts` and `workspace-checks.baseline.json`, and run `npx workspace-checks check` in CI.

### The built-in Checks

The built-in constructors, each named by an entry's `use` (`BUILT_IN_CONSTRUCTORS`, `src/features/config/model/built-in-constructors.ts`). No built-in has a default id (ADR 0030): a Check runs only where an entry names it. The structure Checks read the layout, the naming rule, the project files and the name lists from the configuration's top-level fields ([every key of a configuration](#every-key-of-a-configuration)) and take no options of their own: their entry's `options` is left out or `{}`.

| `use`             | What it reports                                                                                                                                                                                                                                | Options                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `location`        | A workspace outside every place of `layout`: a shared glob, or a glob inside a project's folder.                                                                                                                                               | none                                                   |
| `nesting`         | A workspace inside another one, which a task runner does not support.                                                                                                                                                                          | none                                                   |
| `name`            | A shared workspace not named `<scope><folder>`, or named as a project's package would be; a project's workspace that is neither its main package `<scope><project>` nor follows `naming.projectPackage`. Without `naming`, the scope is empty. | none                                                   |
| `entry-module`    | An `exports` target not named after its export (below).                                                                                                                                                                                        | none                                                   |
| `dependency`      | A shared workspace that depends on a project's private package, naming the dependency fields that list it.                                                                                                                                     | none                                                   |
| `mention`         | A project's name outside its folder, in a file that `names.consumptionPoints` does not list for it.                                                                                                                                            | none                                                   |
| `retired-name`    | A name of `names.retired` outside the folders listed with it.                                                                                                                                                                                  | none                                                   |
| `repository-name` | The repository's name (`names.repository.name`) outside the files listed as its places.                                                                                                                                                        | none                                                   |
| `project-files`   | A project lacking a file of `projectFiles.required`; where `projectFiles.glossary` is set, a project's glossary missing from the map, and a map entry whose glossary does not exist.                                                           | none                                                   |
| `broken-link`     | A relative link of a tracked Markdown file whose target no tracked file or folder has.                                                                                                                                                         | `skip`, `skillsLock`                                   |
| `mcp-parity`      | An MCP server that Claude Code's and Codex's configurations declare differently: one lacks it, or they give it another address, command or arguments. A configuration it cannot read fails the run.                                            | `claude` (`.mcp.json`), `codex` (`.codex/config.toml`) |
| `vite-plus-pins`  | A manifest whose `vite` alias, `vitest` override or `@vitest/coverage-v8` differs from what the installed vite-plus pins, and a root `overrides` without `vite` and `vitest`, each naming the spec to set.                                     | `vitePlus` (`node_modules/vite-plus/package.json`)     |

What each one reads and says, in detail:

- **`location`, `nesting`, `name`** (`src/features/structure/lib/workspace-locations.ts`, `src/features/structure/lib/workspace-constructors.ts`): the workspaces come from the root `package.json`'s `workspaces` globs, never from the configuration. Without `layout.projects`, nothing sits in a project, and the project Checks report nothing.
- **`entry-module`** (`src/features/structure/lib/entry-modules.ts`, the targets read by `src/shared/model/package-exports.ts`): the package itself (`.`) is named after the package's name within the naming rule (`@acme/effect-kit` → `effect-kit.ts`, `@acme/<project>-sites-plugin` → `sites-plugin.ts`, a project's main package `@acme/<project>` → `<project>.ts`), a subpath after its path with `/` as `-` (`./effect/platform-node` → `effect-platform-node.ts`), with `-browser` added under the `browser` condition and the target's extension kept (`./import-meta-env` → `import-meta-env.d.ts`). The folder is free. A subpath whose last segment has an extension names a file, and its target carries that file's name (`./base.json` → `./base.json`). A pattern (`./*`) and a target in `dist/` are left out: the build's configuration names the source module of a built entry, and a package that builds holds its sources to the same rule in a test of its own. A `bin` keeps its own name.
- **`mention`** (`src/features/structure/lib/project-mentions.ts`): a consumption point is a dependency entry, an import, a command, the project's own workflow or the glossary map, each listed with its reason; a point that ends in `/` covers every file below that folder. The name counts as a word of its own in any case, so `demo-lint`, `@acme/demo-ui` and `DEMO_LINT` all name the project `demo`; the names of the files the run reads itself, its configuration files and its baseline, do not, so a file that cites `workspace-checks.config.ts` or `workspace-checks.baseline.json` names no project `workspace-checks`.
- **`retired-name`, `repository-name`** (`src/features/structure/lib/retired-names.ts`, `src/features/structure/lib/name-constructors.ts`).
- **`project-files`** (`src/features/structure/lib/project-files.ts`): a required file or a linked glossary that exists on disk but is not tracked yet says so and asks for `git add`.
- **`broken-link`** (`src/features/structure/lib/markdown-links.ts`, `src/features/structure/lib/broken-link-constructor.ts`): inline, image and reference-style links outside fenced code and inline code; web, mail, anchor-only and absolute `/` links are skipped, and a `#anchor` or `?query` is dropped before the lookup. The message names the file, the lines and the target, and a target that exists on disk but is not tracked yet asks for `git add`. `skip` lists the files and folders whose links it does not check (none by default); `skillsLock` names a skills lock file (`file`) whose skills, installed in `folder`, are left out, since they are installed content and not the repository's to fix. An extending entry may skip less, never more. A link to a tracked symbolic link is reported as broken, since the tracked files leave symbolic links out.
- **`mcp-parity`** (`src/features/agents/lib/mcp-parity.ts`): a message names each file relative to the repository root.
- **`vite-plus-pins`** (`src/features/workspace/lib/vite-plus-pins.ts`): it reads the installed vite-plus's `package.json` (`vitePlus`), so it fails the run on a fresh clone before the dependencies are installed; run it after the install. It reads the root's `overrides` and each workspace's dependency fields, naming the file, the field, the spec it holds and the spec to set.

`mcp-parity` and `vite-plus-pins` have no `loosenings`, so an extending entry that changes their options at all loosens them.

**Paths in options** (`skip`, `skillsLock`, `claude`, `codex`, `vitePlus`) resolve as the harness kit resolves them (`resolveDeclaredPath` of kit-foundation): a path that starts with `./` or `../` from the folder of the configuration file that writes the entry, so a central configuration reached through `extend` can point at its own files; an absolute path as it is; any other from the repository root. A Check built alone with `requireCheck` takes the folder as its entry's `configFolder`, the repository root without one. A path a Check matches or names in a Violation is relative to the repository root whichever way it was written. An extending entry that repeats a central entry's `./` or `../` path word for word would read a file of its own folder, so it counts as a loosening. Unlike the harness kit, `~/` does not name the home folder, since a Check reads the repository.

### Concepts

#### The configuration

The configuration is `workspace-checks.config.ts`, a TypeScript module whose default export is typed by `defineConfig`, or the same object as `workspace-checks.config.json`. `workspace-checks` looks for it at the repository root, the nearest folder at or above the working directory whose `package.json` declares `workspaces` (or the folder `--root` names); having both files is an error, and `--config <file>` names another one. It is decoded by `WorkspaceChecksConfigSchema` (`src/features/config/model/workspace-checks-config.ts`), whose fields carry descriptions and examples, and a key it does not know fails it.

An entry names a constructor:

| Field     | Required | What it does                                                                                                                                |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `use`     | yes      | The constructor, such as `broken-link`.                                                                                                     |
| `id`      | yes      | The entry's name, unique in the configuration: it names the Check in messages, in an `extend` and in the baseline.                          |
| `options` | depends  | The constructor's options; unknown options fail the configuration.                                                                          |
| `hint`    | no       | Text that replaces the fix of every Violation of the entry's Check; the message stays the Check's own ([placeholders](#hint-placeholders)). |
| `ruleDoc` | no       | A document every Violation of the entry names after its fix.                                                                                |

`defineConfig` types an entry's `options` by the constructor its `use` names. A configuration may use one constructor in several entries, each with its own id and options. A TypeScript configuration may also place a Check written in code in `checks`, beside the entries ([extending it](#extending-it)).

##### Hint placeholders

A `hint` may name placeholders, each filled from the Violation whose fix it replaces (`HINT_PLACEHOLDERS`, `src/features/check/model/hint-placeholders.ts`):

| Placeholder | Filled with                                                               |
| ----------- | ------------------------------------------------------------------------- |
| `{subject}` | The Violation's subject, as the baseline records it.                      |
| `{entry}`   | The entry's id.                                                           |
| `{config}`  | The configuration file the run loaded, relative to the repository root.   |
| `{fix}`     | The Check's own fix, so that a hint can add to it rather than replace it. |

A hint that names any other placeholder fails the configuration as `ConfigInvalid` when it loads, naming the entry, the placeholder and the ones there are, so `config check` and every other command refuse it: `the hint of broken-link names {file}, which broken-link does not fill (it fills {config}, {entry}, {fix}, {subject})`.

#### Every key of a configuration

| Key            | What it holds                                                                                                                                                                                                                                    | When absent                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `checks`       | The entries and the Checks written in code. The only required key.                                                                                                                                                                               | required                                                                                              |
| `extend`       | A central configuration this one tightens, a path relative to this file.                                                                                                                                                                         | none                                                                                                  |
| `layout`       | `shared`, the globs of the shared workspaces, and `projects`, the folder that holds one folder per project (`folder`) with the globs of the workspaces inside a project's folder (`globs`); a repository without projects leaves `projects` out. | shared `apps/*` and `packages/*`; projects in `projects/`, with `apps/*` and `packages/*` inside each |
| `naming`       | `scope`, the scope every package name starts with, its slash included, and `projectPackage`, the shape of a project's package names of the placeholders `{scope}`, `{project}` and `{name}` (the main package may be `{scope}{project}` alone).  | no naming rule, an empty scope; `projectPackage` defaults to `{scope}{project}-{name}`                |
| `projectFiles` | `required`, the files every project's folder holds, and `glossary`, a project's glossary file (`file`) and the map at the root that links them (`map`); a repository without glossaries leaves `glossary` out.                                   | `README.md` and `AGENTS.md` required; glossary `GLOSSARY.md`, map `GLOSSARY-MAP.md`                   |
| `names`        | `consumptionPoints` (`file`, `projects`, `reason`), `retired` (`name`, `allowedIn`) and `repository` (`name`, `places` of `file` and `reason`).                                                                                                  | no name lists                                                                                         |
| `baseline`     | The baseline file, relative to this file. Only the configuration a run loads sets it: an extended configuration's `baseline` is ignored, since the baseline lives in the repository it checks.                                                   | `workspace-checks.baseline.json` at the root                                                          |

The defaults of `layout` and `projectFiles` are the layout of the repository the package was written in (ADR 0030), so a repository of another shape sets both.

#### Extending a central configuration

A team keeps one configuration every repository starts from. A repository names it with `extend` and may then only tighten it:

- every Check of the extended configuration stays;
- an entry with the same `id` must use the same constructor, and may change its options only where the constructor's `loosenings` say that tightens it (`broken-link` may skip less); a constructor without `loosenings` counts every change as a loosening;
- entries with new ids add Checks;
- each top-level field but `checks` and `baseline` that the extending file sets replaces the central one; `baseline` is the extending file's own, or the default at the repository root, never the central one.

A loosening fails the whole configuration (`ConfigLoosened`) and names each one; an `extend` chain that comes back to itself fails it too. An entry that does not build (an unknown `use`, options that do not decode) fails it as `ConfigInvalid` naming the file that writes the entry, central or extending.

#### Violations, fixes and the baseline

A Check returns findings, each a `subject` (what the baseline records: a folder, a file, or a file and the name it holds, never a line number), a `message` (what is wrong) and a `fix` (what to do). A run makes each finding a Violation of its entry's id, with the entry's `hint`, its [placeholders](#hint-placeholders) filled, in place of the fix and its `ruleDoc` named after it. Every Violation and every failure prints as its message and a `Fix:` line.

The baseline holds the subjects of the known Violations by entry id. `baseline sync` writes it sorted; `check` fails on a Violation it does not record (a new Violation), on a recorded one that no longer occurs (a stale entry) and on a baseline in another order than a sync writes (`unsorted` in its report), so the file only ever shrinks by a commit that fixes something. A missing baseline reads as empty. A run limited with `--check` compares only those ids.

#### The check context

A run reads the repository once and gives every Check the same context (`CheckContext`, `src/features/check/model/check.ts`): the root, the workspaces, the projects (the folders of the projects folder that hold a tracked file, so a leftover folder of ignored files is none), the tracked and untracked paths, the configuration files of the `extend` chain and the baseline's path, the decoded description of the repository, and the tracked text files with their text. The text files are every regular file git tracks, staged additions included, without binary files, symbolic links, the configuration files of the `extend` chain and the baseline, which name the projects, the retired names and the repository by design.

### Extending it

- **A Check written in code** is `{ id, run }`, where `run` takes the check context and returns an Effect of findings; it may use processes, files and paths (`CheckServices`). Placed in `checks`, it writes its own fix, since `hint` and `ruleDoc` are keys of a constructor's entry.
- **A constructor** is built with `checkConstructor({ name, options, make, defaultId?, loosenings? })`: `options` is the Schema its entries' options decode with, `make` turns the decoded options and the entry into a Check, and `loosenings` says which changes to a central entry's options loosen it. The command line knows the built-in constructors alone, so a configuration places a custom constructor's Check written in code, built with its `requireCheck(options, { id, configFolder? })`; a program of your own may pass more constructors to `loadConfig` beside `BUILT_IN_CONSTRUCTORS`, which an entry's `use` may then name.
- **A test of a Check** builds a staged git repository from a file map with `temporaryRepository` and runs one Check with `runCheck` or a whole configuration with `runConfig`, all from `./testing`.
- **Effect** comes from the package's own `./effect` subpaths, so that a Check and the bundle share one copy.

```ts
import { checkConstructor } from '@microeinhundert/workspace-checks';
import { Array, Effect, Result, Schema, String } from '@microeinhundert/workspace-checks/effect';

/**
 * `todo-free`: every tracked text file below `folder` that still holds a TODO.
 */
export const TODO_FREE = checkConstructor({
  make: (options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(
          Array.filterMap(context.files, (file) => {
            if (!String.startsWith(`${options.folder}/`)(file.path) || !String.includes('TODO')(file.text)) {
              return Result.failVoid;
            }

            return Result.succeed({
              fix: 'Do it, or file an issue and remove the TODO.',
              message: `${file.path} holds a TODO.`,
              subject: file.path,
            });
          }),
        );
      },
    };
  },
  name: 'todo-free',
  options: Schema.Struct({ folder: Schema.NonEmptyString }),
});
```

A TypeScript configuration places its Check written in code: `Result.getOrThrow(TODO_FREE.requireCheck({ folder: 'src' }, { id: CheckIdSchema.make('todo-free') }))` in `checks` (a throw while the configuration loads is reported as `ConfigUnloadable`).

### The command line

The bin `workspace-checks` (`bin/workspace-checks.mjs`, a stand-in that loads the bundle `dist/cli.mjs` and, exiting with `2`, says how to build it when `dist/` is missing or the bundle cannot be loaded). Every command takes the global `--config <file>`, and each command that reads the repository takes `--root <folder>` (else the repository of the working directory).

| Command          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                        | Flags                         |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `check`          | Runs the configuration's Checks and compares their Violations with the baseline. Prints a one-line summary when nothing is new or stale, and otherwise each new Violation (`<id>: <message>` and its `Fix:` line) and each stale entry with the fix to run `baseline sync`. A baseline that records exactly the Violations but in another order than `baseline sync` writes fails it too, so `check` alone covers `baseline check`. | `--check`, `--json`, `--root` |
| `baseline sync`  | Writes the baseline the current Violations make and prints how many entries it added and removed.                                                                                                                                                                                                                                                                                                                                   | `--check`, `--root`           |
| `baseline check` | Fails when the baseline differs from what `baseline sync` would write, entries or order.                                                                                                                                                                                                                                                                                                                                            | `--check`, `--root`           |
| `config check`   | Loads the configuration with its `extend` chain, decodes every entry and names them, running none.                                                                                                                                                                                                                                                                                                                                  | `--root`                      |
| `explain`        | Runs each entry and prints how it is built (written in code, or its constructor and decoded options), its Violations before the baseline and its time, then the configured entries `--check` left out (`Not run: <ids>`; `notRun` with `--json`).                                                                                                                                                                                   | `--check`, `--json`, `--root` |

`--check <id>` (repeatable) runs only those entries, and an id no entry has fails with `ChecksUnknown`, which names the ids there are, rather than running nothing and passing. `--json` prints the result as one value on standard output (`CheckReportSchema` for `check`), and only the summary on standard error.

**Exit codes.** `0` when the command passed; `1` when `check` found a new Violation, a stale baseline entry or a baseline in another order than `baseline sync` writes, or `baseline check` found the baseline stale (`ChecksFailed`, `src/app/cli/command-failures.ts`); `2` for everything else: a usage error, a configuration that cannot be found, loaded or decoded (one whose loading, its modules and the configurations it extends included, does not finish within 5 s, kit-foundation's `withLoadDeadline`, fails as `ConfigUnloadable` once the 5 s have passed, and so does one whose loading dies, as when a constructor throws), an unknown `--check` id, a file a Check cannot read, git failing, or a defect (`failClosedTeardown` through kit-foundation's `exitingTeardown`, so the process also ends once it has answered). Every failure prints its message and a `Fix:` line on standard error.

**The library.** Every entry points at `dist/`:

- **`.`** (`src/app/workspace-checks.ts`): `defineConfig`, `checkConstructor`, `NoOptionsSchema` (the options of a constructor that takes none), `BUILT_IN_CONSTRUCTORS`, `CONFIG_FILE_NAMES`, `configPath`, `loadConfig`, `runChecks`, `syncBaseline`, the Schemas and types of the configuration, its entries, Checks, Violations and reports, and the failures (`ConfigNotFound`, `ConfigUnloadable`, `ConfigInvalid`, `ConfigLoosened`, `ChecksUnknown`, `BaselineInvalid`, `TrackedFilesUnlisted`).
- **`./testing`** (`src/app/testing.ts`): `temporaryRepository`, `runCheck` and `runConfig`.
- **`./effect`**, **`./effect/cli`**, **`./effect/platform-node`**, **`./effect/process`** and **`./effect/testing`**: the Effect modules the bundle is built with.

### How it differs from the harness kit

The package follows the harness kit's conventions (ADR 0030's table): the configuration files and their discovery, `defineConfig`, entries with `id`, `use`, `options`, `hint` and `ruleDoc`, a `…Constructor` builder, `extend` that may only tighten, the four configuration failures with a `Fix:` line, `--config` and `--root`, `config check`, `explain`, `--json`, the exports and the bin's layout, `engines` and `os`. Where it differs, it does so on purpose:

- **No `failMode`, `timeoutMillis`, `override`, `stack`, `whenFile` or `projectKind` on an entry**: a Check runs once over the whole repository, with no hook, no session and no agent to scope to or let a person loosen.
- **No default entries**: no built-in has a default id, so the configuration shows exactly what runs.
- **A baseline instead of settings**: `baseline sync` and `baseline check` write and check the record of known Violations as the harness kit's `settings sync` and `settings check` write and check its hook settings.
- **Two exit codes for failures**: Violations and a stale baseline exit with `1`, every other failure with `2`, so a gate can tell findings from a run that could not check at all.
- **No adapters, forge, tracker, external Checks or `protocol` command** for now; external Checks can follow on the harness kit's protocol once a consumer needs one.
- **A layout with a default** rather than presets: one configurable description of the repository, defaulting to the shape this package was written in.

### Glossary

The words this README uses, the same as the harness kit's for the same ideas:

- **Check**: one whole-repository check, `{ id, run }`, built by a constructor from an entry or written in code; what a Policy is to the harness kit.
- **Violation**: what a Check found wrong, of one entry: a subject, a message and a fix; what a refusing Decision is to the harness kit.
- **Entry**: an object of `checks` that names a constructor by `use`, with its `id`, `options`, `hint` and `ruleDoc`.
- **Constructor**: what builds a Check from an entry's decoded options (`checkConstructor`); the built-in ones are named by `use`.
- **Written in code**: a Check placed in `checks` as a value rather than built from an entry.
- **Central configuration**: the configuration a repository names with `extend` and may only tighten.
- **Hint**: an entry's text that replaces the fix of its Violations, its placeholders filled from each.
- **Fix**: what to do about a Violation or a failure, printed on its `Fix:` line.
- **Baseline**: the subjects of the Violations a repository is known to have, by entry id.
- **Subject**: what the baseline records of a Violation, stable across unrelated edits.

## The configuration the package is built under

This repository places every built-in Check, with its layout, naming rule, project files, glossary map and name lists, in its root [`workspace-checks.config.ts`](../../../../workspace-checks.config.ts), and its known Violations in the root [`workspace-checks.baseline.json`](../../../../workspace-checks.baseline.json). Its own conventions (the Effect playbook's primitive map, the coverage scripts, the workflows, the copies of the workspace globs) are Checks of [`@microeinhundert/repository-checks`](../../../../packages/repository-checks/README.md), built with this package's `checkConstructor` and placed by the same configuration as Checks written in code.

The root consumes the bin from this workspace's build, as it consumes the harness kit's: it names this package and `@microeinhundert/repository-checks`, which its configuration imports, as peer dependencies (a root devDependency would count, for `turbo boundaries`, as a dependency of every workspace, `library` ones included), npm links the `workspace-checks` command into the root's `node_modules/.bin`, and the root's `workspace:check` turbo task runs `workspace-checks check`, which covers `baseline check` as well, after this package's `build`. Every file of the repository is the task's input, and the root `check` script and CI run it; no suite of the package checks the repository itself.

## Testing

- **The build first**: the tests import the package by its name and run its bin, so `turbo.json` builds `dist/` (`npm run build`, `vp pack`) before the package's lint, type check and tests, and before those of `@microeinhundert/repository-checks`, which imports it.
- **The command line**: `tests/app/cli/workspace-checks-command.test.ts` runs the command tree in process (what each command prints and the fix of each failure); `tests/app/cli.test.ts` and `tests/app/bin.test.ts` run the bin in a temporary repository whose configuration imports this package's build (the exit codes, standard error and the configuration's Effect).
- **The library**: `tests/app/workspace-checks.test.ts` imports the exports by the package's name; the suites under `tests/features/` test the configuration, the run, the baseline and each built-in Check through `./testing`.
- **The tarball**: `tests/app/workspace-checks.packed.test.ts` reads the files a dry run of `npm pack` would put into the tarball and fails when it holds anything but the build's modules and declarations, the bin, the manifest, the README, `LICENSE` and `CHANGELOG.md`, or lacks one of them or an entry the manifest names; `tests/app/bin.test.ts` checks that `--version` prints the manifest's version.
- **The docs' reference**: `tooling/reference/` reads the command tree (`commandReferences` of kit-foundation), the exit codes the command line's teardown gives each kind of outcome, the configuration's JSON Schema and each built-in constructor's options from the sources, and `print-reference.ts` prints them as JSON through kit-foundation's `printJson`; the docs contribution generates its reference pages from what it prints, so a new key, option, command or flag needs its Schema `description` or `Flag.withDescription`. `tests/tooling/reference/reference-model.test.ts` covers it; it adds nothing to the bundle.
- **Publish-readiness**: `tests/app/workspace-checks.bundle.test.ts` reads every module and declaration file of `dist/` and fails when one imports a package of the package's own scope, or any package that is not a runtime dependency, and when the runtime dependencies are other than `effect` and `@effect/platform-node`.

## Extending the package

- **A built-in Check** is a constructor in its slice's `lib/`, added to `BUILT_IN_CONSTRUCTORS` and documented in [The built-in Checks](#the-built-in-checks); it names nothing of any repository in its code and reads what a repository decides from the configuration.
- **A subcommand** is one module, `src/app/cli/<name>-command.ts`, added to `src/app/cli/workspace-checks-command.ts`; it wires a `features/<slice>/lib/` function and holds no logic of its own.
- **Dependencies** on shared workspace packages are devDependencies the build bundles (`BUNDLED_WORKSPACES` in `vite.config.ts`); `effect` and `@effect/platform-node` are the only runtime dependencies, at the harness kit's versions.

## Releasing

The package is released by release-kit (ADR 0031), as the harness kit is (its ADR 0028), and versioned with [Changesets](https://github.com/changesets/changesets). Its Project is [`release.config.ts`](release.config.ts): one npm target packed with [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md) as its README and tagged `workspace-checks@<version>`, a `prod` lane (under `latest`) and a `next` lane (under `next`, for a prerelease train), both staged on npm for a maintainer's two-factor approval, and CI's `ci.yml` as its verification. Its thin workflow, `.github/workflows/workspace-checks-release.yml`, calls release-kit's reusable workflow on every push to `main` and on a manual run, building release-kit and the package before each job (release-kit's README, "The release workflow"). Operating it (the release pull request, a failed run, a rollback) follows release-kit's `releasing` skill.

1. **A change adds a changeset.** A pull request that changes what the package does for its users (a Check, a command or flag, a configuration key, an export, a fix they notice) runs `npx changeset` at the repository root, picks `@microeinhundert/workspace-checks` alone and the bump (`patch` for a fix, `minor` for something new, `major` for a change a configuration must follow), and writes the note for the changelog. A change to the package's `tests/` or this README needs none (the target's `ignore`); any other change that ships nothing to users (tooling, a refactor) adds an empty one (`npx changeset add --empty`), since release-kit's `check` asks for a changeset for every change to the package.
2. **The workflow keeps a release pull request.** Once changesets reach `main`, the workflow versions them on `changeset-release/workspace-checks` (this manifest's `version`, the lockfile and `CHANGELOG.md`) and opens or updates the pull request "Release workspace-checks: @microeinhundert/workspace-checks <version>".
3. **Merging it stages the release.** CI verifies the merge, and the version, which no `workspace-checks@<version>` tag names yet, is packed, staged on npm, tagged and given a draft GitHub Release with its changelog entry.
4. **A maintainer approves it.** npm keeps a staged version private until a maintainer approves it with two-factor authentication: `release-kit approve --config projects/workspace-checks/packages/workspace-checks/release.config.ts @microeinhundert/workspace-checks@<version>` from a checkout, with their npm login and `gh` signed in, or the approval on npmjs.com followed by the next run, which publishes the draft release. `release-kit reject` instead (or a manual run's `reject` input after a rejection on npmjs.com) records the rejection and deletes the draft; the tag stays, the version is never staged again, and the fix goes into a new version. Every run's summary lists the versions awaiting approval with both commands.

A manual run with `dry-run` rehearses the release, writing nothing. The version is never set by hand; a prerelease train is declared in `release.config.ts` (`prerelease`), never with `npx changeset pre enter`, and only once a stable version is on npm, since npm makes a package's first version `latest`.

### The first release

The manifest starts at `0.0.0` with a `minor` changeset (`.changeset/workspace-checks-first-release.md`), so the first release is `0.1.0`, made by the release pull request like every later one: the planner releases the manifest's version as it finds it only while no pending changeset bumps it. The package is new on npm, which asks more of people than a later release does. Before the first release pull request is merged:

1. **The repository admin runs `setup`.** From a checkout of `main`, signed in to `gh` as an admin of the repository: `release-kit setup --config projects/workspace-checks/packages/workspace-checks/release.config.ts` (with `release-kit` as `node projects/release-kit/packages/release-kit/bin/release-kit.mjs` once `npx turbo run build --filter=@microeinhundert/release-kit` has built it). It creates the environments `workspace-checks/prod` and `workspace-checks/next`, each accepting only `main` and the target's `workspace-checks@<version>` tags, turns on immutable releases, and names the secret the Project needs where the repository lacks it (`NPM_TOKEN`); it writes no secret. A second run changes nothing, so `release-kit status --config <the same path>` afterwards lists no drifted setting. "Allow GitHub Actions to create and approve pull requests" (Settings → Actions → General), which the harness kit's release already needs, lets the workflow open the release pull request.
2. **The first version is staged with a token.** npm's trusted publisher is set on the package's settings page, which exists only once the package is on npm, so the first version is staged with the repository secret `NPM_TOKEN`: a granular access token of the owner of the `@microeinhundert` scope with "Read and write (stage only)" on the scope, which the admin stores as the repository secret where `setup` names it as missing. The harness kit's release stages with the same secret until its own trusted publisher is in place; once every package of the scope publishes by trusted publishing, the token is gone and a new package needs one again for its first version.
3. **The maintainer approves the first version.** Merging the release pull request stages `0.1.0`; the maintainer, with two-factor authentication on their npm account, approves it with `release-kit approve` as above, or on npmjs.com followed by a run of the workflow.
4. **The maintainer adds the trusted publisher.** With the package on npm, on its settings page on npmjs.com under "Trusted publishing": GitHub Actions with the owner `microeinhundert`, the repository `workshop`, the workflow `workspace-checks-release.yml`, no environment, and "Allow npm dist-tag" on, since the workflow moves the lanes' dist-tags. Then, under the package's "Publishing access", require two-factor authentication and disallow tokens: every later release stages by trusted publishing alone and still waits for the maintainer's approval. Once no package of the scope stages with the token any more, the admin deletes the `NPM_TOKEN` secret and the maintainer revokes the token on npmjs.com.

Provenance comes with trusted publishing once the repository is public; npm does not attest a version published from a private one.

## License

[MIT](LICENSE). The package on npm carries the same license; the rest of this repository is not covered by it.
