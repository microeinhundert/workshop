# @microeinhundert/workspaces

The repository's workspaces, discovered once: the repository root found from any folder in it, the workspace globs of its root manifest (npm's array or Yarn's `{ packages }`, with `!` negations) and every workspace's `package.json` decoded once. The package is private, and anything that needs the list of workspaces, a workspace's manifest or the repository root imports it.

## Usage

```ts
import { repositoryAt } from '@microeinhundert/workspaces';
import { Effect } from 'effect';

const program = Effect.gen(function* () {
  const { root, manifest, workspaces } = yield* repositoryAt(import.meta.dirname);

  // workspaces: [{ directory, folder, manifest, name }, …], sorted by folder, each manifest decoded once
  return workspaces;
});
```

## Reference

- `repositoryAt(from)` finds the repository root from any folder in it (the nearest folder at or above `from` whose `package.json` declares `workspaces`, else the nearest one that holds a `package.json`: a repository of one package, whose only workspace is the root, folder `.`) and returns `{ globs, manifest, root, workspaces }`. It fails with `ManifestFolderMissing` where no folder above holds a manifest, with the platform's error where a file cannot be read and with a schema error where a workspace manifest is no JSON object. A folder a glob names without a `package.json` is left out; a workspace manifest without a `name` fails the read, so a mistake is named instead of hidden (the root manifest needs none, and a repository of one package whose root has none has no workspaces).
- `workspaceRoot(from)` is the strict root finder (a manifest that declares `workspaces`, else `ManifestFolderMissing`), `packageRoot(from)` the nearest folder with a `package.json`, and `repositoryRoot(from)` the strict one with the nearest package as its fallback; a manifest that is no JSON never declares workspaces, and `repositoryRoot` answers its folder before the nearest package's, so that reading it fails. These serve a caller that only needs a path to start from.
- **Where the search ends**: at the top of the git checkout (the nearest folder with a `.git` entry), so from a worktree or a submodule no caller gets the repository around it; outside a checkout, at the file system's root. A `ceiling` (a second argument; `repositoryAt` takes it in its options) ends it sooner: the topmost folder to look in, itself included. A test of "nothing found" passes its fixture folder as the ceiling, so a `package.json` above the system's temporary folder cannot change the result.
- `workspacesAt(root)` lists the workspaces of a root that is known (a git checkout, say): none where its manifest is missing or declares none. `workspacesMatching(root, { include, exclude })` lists those whose manifests a list of globs names, for a caller that has its own.
- `workspaceGlobs(manifest)` is the pure part: the globs a manifest declares in either form.
- `PackageManifestSchema` keeps the fields it reads (`name`, `version`, `private`, the four dependency kinds, `overrides`, `exports`, `scripts`, `devEngines`, `repository`, `workspaces`), each optional, and ignores every other key; `decodeManifest` decodes one.

### Files found by a marker

A module can say what it is in its own text, with a marker on a line of its own, such as `// @node-only: <why>` on the first line of a module that runs only in Node.js. `markedFiles` maps a marker back to the files that carry it, so no list of paths is kept beside them:

```ts
import { markedFiles } from '@microeinhundert/workspaces';

const nodeOnly = Effect.gen(function* () {
  const path = yield* Path.Path;

  // ['shared/lib/process.ts', …]: relative to the folder, with `/` between the parts, in alphabetical order
  return yield* markedFiles({ folder: path.join(import.meta.dirname, 'src'), marker: 'node-only' });
});
```

- A file carries the marker when a line starts `// @<marker>` and the name ends there (`// @node-only-ish` and a marker quoted inside a line do not count). The marker is a name of lower-case words joined by hyphens; any other text fails with `MarkerNameInvalid`.
- It is an Effect that needs a `FileSystem` and a `Path`, like the rest of the package, and reads every file below the folder, but those of `node_modules` and of hidden folders, and follows no symbolic link: give it a package's source folder rather than a whole repository. A folder or file that cannot be read fails with the platform's error.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
