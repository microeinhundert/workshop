# @microeinhundert/workspaces

The repository's workspaces, discovered once. The chain "read the root manifest, take its `workspaces` (npm's array or Yarn's `{ packages }`), split the `!` negations, glob `<glob>/package.json`, decode each manifest" is written here and nowhere else; every tool that needs the list of workspaces, a workspace's manifest or the repository root imports it.

```ts
import { repositoryAt } from '@microeinhundert/workspaces';

const { root, manifest, workspaces } = yield * repositoryAt(import.meta.dirname);
// workspaces: [{ directory, folder, manifest, name }, …], sorted by folder, each manifest decoded once
```

- `repositoryAt(from)` finds the repository root from any folder in it (the nearest folder at or above `from` whose `package.json` declares `workspaces`, else the nearest one that holds a `package.json`: a repository of one package, whose only workspace is the root, folder `.`) and returns `{ globs, manifest, root, workspaces }`. It fails with `ManifestFolderMissing` where no folder above holds a manifest, with the platform's error where a file cannot be read and with a schema error where a workspace manifest is no JSON object. A folder a glob names without a `package.json` is left out; a workspace manifest without a `name` fails the read, so a mistake is named instead of hidden (the root manifest needs none, and a repository of one package whose root has none has no workspaces).
- `workspaceRoot(from)` is the strict root finder (a manifest that declares `workspaces`, else `ManifestFolderMissing`), `packageRoot(from)` the nearest folder with a `package.json`; a manifest that is no JSON never declares workspaces. Tests and tooling that only need a path to start from use these. All three climb to the file system's root unless given a `ceiling` (a second argument; `repositoryAt` takes it in its options): the topmost folder to look in, itself included. A test of "nothing found" passes its fixture folder as the ceiling, so a `package.json` above the system's temporary folder cannot change the result.
- `workspacesAt(root)` lists the workspaces of a root that is known (a git checkout, say): none where its manifest is missing or declares none. `workspacesMatching(root, { include, exclude })` lists those whose manifests a list of globs names, for a caller that has its own.
- `workspaceGlobs(manifest)` and `manifestGlobs(globs)` are the pure parts: the globs a manifest declares in either form, and the manifest globs with the negations kept apart.
- `PackageManifestSchema` keeps the fields the tools read (`name`, `version`, `private`, the four dependency kinds, `overrides`, `exports`, `scripts`, `devEngines`, `repository`, `workspaces`), each optional, and ignores every other key. A tool that needs another field adds it here, so a manifest is decoded once, never again with a schema of its own.

## Files found by a marker

A module can say what it is in its own text, with a marker on a line of its own: `// @node-only: <why>` on the first line of a module that runs only in Node.js, `// @public-surface: <why>` on a module of a kit's public surface. `markedFiles` maps a marker back to the files that carry it, so no list of paths is kept beside them:

```ts
import { markedFiles } from '@microeinhundert/workspaces/marked-files';

const surface = markedFiles({ folder: import.meta.dirname, marker: 'public-surface', pathspecs: ['src'] });
// ['src/app/cli.ts', …]: relative to the folder, in alphabetical order
```

- A file carries the marker when a line starts `// @<marker>` and the name ends there (`// @node-only-ish` and a marker quoted inside a line do not count). The marker is a name of lower-case words joined by hyphens; any other text throws.
- One `git grep` finds the files: those git tracks and the new ones it does not ignore, so a build's output is left out. A folder in no git repository holds none. Any other failure throws, naming the folder.
- It is an entry of its own (`tooling/marked-files.ts`) that imports nothing but Node and runs synchronously, unlike the rest of the package: the repository's harness configuration calls it at its top level, and every hook call imports that configuration again in a new process, where the search costs a few milliseconds and an import of Effect from source would cost more than the hook may take. Code that already runs in Effect wraps the call in `Effect.try`, since it throws; a test may use `Effect.sync`, where a defect fails the test.
- Every reader of a marker uses it: the harness configuration (the modules of harness-kit's public surface, which its docs reminder watches) and effect-kit's browser-entry test (the Node.js-only modules).

`@microeinhundert/oxlint-config` lints this package, so it cannot depend on it: it keeps a copy of the root finder and the folder list for its own rules and scripts, which is the only copy. The package is tagged `config`, like `@microeinhundert/effect-kit`, so any workspace can depend on it. The tools that publish bundle it like `effect-kit`.
