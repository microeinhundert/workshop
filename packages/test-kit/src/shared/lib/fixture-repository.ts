import { Array, Effect, pipe, Predicate, Record, type Schema, String } from 'effect';

import { git } from '@microeinhundert/git/testing';
import { type FileTree, temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

/**
 * A manifest's fields.
 */
type Manifest = {
  readonly [Key in string]: Schema.Json;
};

/**
 * What a fixture repository holds and how far its git goes.
 */
interface FixtureRepositoryOptions {
  /**
   * Files beside the workspaces' manifests, which replace a derived file of the same path.
   */
  readonly files?: FileTree;
  /**
   * `'init'` makes the folder a git repository on `main` with nothing staged; `'commit'` also commits every file as
   * `Start`. None leaves git out.
   */
  readonly git?: 'commit' | 'init';
  /**
   * The root manifest's fields beside the `workspaces` list the tree derives: `{ name: 'root', private: true }` unless
   * given.
   */
  readonly root?: Manifest;
  /**
   * The workspaces by their folder (`packages/ui`), each with the fields of its manifest: the tree holds a manifest for
   * each, and a root manifest whose `workspaces` lists the folders they sit in as globs (`packages/*`). A tree without
   * workspaces holds no root manifest of its own.
   */
  readonly workspaces?: { readonly [Folder in string]: Manifest };
}

/**
 * The glob of the folder a workspace sits in: `packages/*` for `packages/ui`.
 */
const globOf = (folder: string) => {
  const parent = Array.dropRight(String.split(folder, '/'), 1);

  if (!Array.isArrayNonEmpty(parent)) {
    return folder;
  }

  return `${Array.join(parent, '/')}/*`;
};

/**
 * The files of a repository of workspaces: their manifests, a root manifest listing them, and the given files. It only
 * names files, so a test writes it where it needs it, as `writeFiles` does, such as into a folder inside another
 * fixture.
 */
export const fixtureTree = ({
  files = {},
  root = {
    name: 'root',
    private: true,
  },
  workspaces,
}: Pick<FixtureRepositoryOptions, 'files' | 'root' | 'workspaces'>): FileTree => {
  if (Predicate.isUndefined(workspaces)) {
    return files;
  }

  const manifests = Record.mapKeys(workspaces, (folder) => {
    return `${folder}/package.json`;
  });

  return {
    ...manifests,
    'package.json': {
      ...root,
      workspaces: pipe(Record.keys(workspaces), Array.map(globOf), Array.dedupe),
    },
    ...files,
  };
};

/**
 * A temporary folder, removed with the scope, that holds the workspaces and files of the options (`fixtureTree`) and,
 * where `git` asks for it, is a repository of the test's isolated git (`git` of `@microeinhundert/git/testing`). Its path is the
 * resolved one, as `temporaryDirectory` gives it. It only writes files: what a project knows of its own workspaces
 * (installing them, linking them, a lockfile) stays in that project's helper, which builds on this.
 */
export const fixtureRepository = Effect.fnUntraced(function* (options: FixtureRepositoryOptions) {
  const root = yield* temporaryDirectory(fixtureTree(options));

  if (Predicate.isNotUndefined(options.git)) {
    yield* git(root, ['init', '--quiet']);
  }

  if (options.git === 'commit') {
    yield* git(root, ['add', '--all']);
    yield* git(root, ['commit', '--quiet', '--message', 'Start']);
  }

  return root;
});
