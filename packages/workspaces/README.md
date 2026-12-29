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

- `repositoryAt(from)` finds the nearest folder at or above `from` whose `package.json` declares `workspaces`, else the nearest one that holds a `package.json`: a repository of one package, whose only workspace is the root. A folder a glob names without a `package.json` is left out; a workspace manifest without a `name` fails the read, so a mistake is named instead of hidden.
- `workspaceRoot`, `packageRoot` and `repositoryRoot` serve a caller that only needs a path to start from.
- **Where the search ends**: at the top of the git checkout (the nearest folder with a `.git` entry), so from a worktree or a submodule no caller gets the repository around it; outside a checkout, at the file system's root. A `ceiling` ends it sooner. A test of "nothing found" passes its fixture folder as the ceiling, so a `package.json` above the system's temporary folder cannot change the result.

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

It reads every file below the folder, but those of `node_modules` and of hidden folders: give it a package's source folder rather than a whole repository.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
