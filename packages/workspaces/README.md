# @microeinhundert/workspaces

This package finds the workspaces of the repository. From any folder, it finds the repository root and reads the workspace globs of the root manifest. It decodes the `package.json` of every workspace once. It reads the globs of npm (an array) and Yarn (`{ packages }`), with `!` negations. The package is private.

## Usage

Import the package if you need the list of workspaces, the manifest of a workspace, or the repository root:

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

- **Which folder is the root.** `repositoryAt(from)` takes the nearest folder at or above `from` whose `package.json` declares `workspaces`. If there is none, it takes the nearest folder with a `package.json`. That is a repository of one package, and its only workspace is the root.
- **Incomplete workspaces.** A folder that a glob names is left out if it has no `package.json`. A workspace manifest without a `name` fails the read, so you see the mistake.
- **Negations.** A `!` negation names the folder of a workspace (`!packages/sandbox`), not its `package.json`.
- **Only a path.** `workspaceRoot`, `packageRoot` and `repositoryRoot` are for a caller that needs only a path.
- **Where the search ends.** The search ends at the top of the git checkout, the nearest folder with a `.git` entry. Thus a worktree or a submodule never gives the repository around it. Outside a checkout, the search ends at the root of the file system.
- **`ceiling`** ends the search earlier. In a test of "nothing found", pass the fixture folder as the ceiling. Then a `package.json` above the temporary folder of the system cannot change the result.

### Files found by a marker

A module can carry a marker on a line of its own. An example is `// @node-only: <why>` on the first line of a module that runs only in Node.js. `markedFiles` finds the files with a marker, so you keep no list of paths:

```ts
import { markedFiles } from '@microeinhundert/workspaces';

const nodeOnly = Effect.gen(function* () {
  const path = yield* Path.Path;

  // ['shared/lib/process.ts', …]: relative to the folder, with `/` between the parts, in alphabetical order
  return yield* markedFiles({ folder: path.join(import.meta.dirname, 'src'), marker: 'node-only' });
});
```

It reads every file below the folder, except those in `node_modules` and in hidden folders. Give it the source folder of a package, not a whole repository.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).
