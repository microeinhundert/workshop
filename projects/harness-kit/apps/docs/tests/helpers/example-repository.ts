import { git } from '@microeinhundert/git/testing';
import { Array, Effect, FileSystem, Path, Record, Struct } from 'effect';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { configName, exampleText, type RepositoryFiles, writeFiles } from '#tests/helpers/example-files.ts';
import type { Workspace } from '#tests/helpers/example-output.ts';

/**
 * The repository a session starts in.
 */
export interface ExampleRepository {
  /**
   * The branch the agent works on; `feat/shop-142-cart` when absent.
   */
  readonly branch?: string;
  /**
   * The configuration, a file of `examples/`, which lies at the root of the repository.
   */
  readonly config: string;
  /**
   * Files of `examples/` the configuration needs beside it, by their path in the repository.
   */
  readonly examples?: RepositoryFiles;
  /**
   * What the reader does with git before the session, each the arguments of one `git` in the repository.
   */
  readonly git?: readonly (readonly string[])[];
  /**
   * The files that lie outside git's sight: installed programs and what an example ignores.
   */
  readonly ignored?: RepositoryFiles;
  /**
   * The files the repository's last commit holds.
   */
  readonly tracked?: RepositoryFiles;
}

/**
 * The branch the agent of a session works on that names none.
 */
const BRANCH = 'feat/shop-142-cart';

/**
 * The author and committer date of every commit of a repository a case makes, beside the fixed
 * identity of the hermetic `git`, so a message that names a commit reads the same in every run.
 */
const COMMIT_DATES = {
  GIT_AUTHOR_DATE: '2026-12-01T10:00:00Z',
  GIT_COMMITTER_DATE: '2026-12-01T10:00:00Z',
};

/**
 * What git leaves out of its sight in the repository, so that an example's changed files are the page's alone.
 */
const EXCLUDED = ['harness.config.*', '/.claude/', '/adapters/', '/bin/', '/node_modules', ''];

/**
 * The manifest of a repository that has none of its own.
 */
const MANIFEST: RepositoryFiles = {
  'package.json': '{ "name": "acme", "private": true, "type": "module" }\n',
};

/**
 * Runs git in the given folder for each of the given lists of arguments, in
 * order, without the machine's configuration and with the commit dates fixed.
 */
const gitIn = (folder: string, calls: readonly (readonly string[])[]) => {
  return Effect.forEach(
    calls,
    (args) => {
      return git(folder, args, COMMIT_DATES);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Makes an empty commit for each of the given subjects.
 */
export const commitAll = (root: string, subjects: readonly string[]) => {
  return gitIn(
    root,
    Array.map(subjects, (subject) => {
      return ['commit', '--quiet', '--allow-empty', '--message', subject];
    }),
  );
};

/**
 * Installs the kit in the repository as a link to its built package, as an install would lay it out.
 */
const installKit = Effect.fn('installKit')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const scope = path.join(root, 'node_modules', '@microeinhundert');

  yield* fileSystem.makeDirectory(scope, {
    recursive: true,
  });
  yield* fileSystem.symlink(path.dirname(dist), path.join(scope, 'harness-kit'));
});

/**
 * Makes the folder a git repository that holds the given files on `main`, as its
 * `origin` does, with the branch of the session cut from it and checked out.
 */
const initRepository = Effect.fn('initRepository')(function* (root: string, branch: string, tracked: RepositoryFiles) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(root);
  yield* gitIn(root, [['init', '--quiet', '--initial-branch', 'main']]);
  yield* fileSystem.writeFileString(path.join(root, '.git', 'info', 'exclude'), Array.join(EXCLUDED, '\n'));
  yield* writeFiles(root, Struct.assign(MANIFEST, tracked));
  yield* gitIn(root, [
    ['add', '--all'],
    ['commit', '--quiet', '--message', 'Start'],
    ['remote', 'add', 'origin', 'https://github.invalid/acme/shop.git'],
    ['update-ref', 'refs/remotes/origin/main', 'HEAD'],
    ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main'],
    ['switch', '--quiet', '--create', branch],
  ]);
});

/**
 * The folders of a session below a temporary one, of which the person's home folder exists.
 */
const makeWorkspace = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  // The kit names real paths, and the temporary folder of macOS is behind a symbolic link.
  const folder = yield* Effect.flatMap(fileSystem.makeTempDirectoryScoped(), fileSystem.realPath);

  const workspace: Workspace = {
    home: path.join(folder, 'home'),
    root: path.join(folder, 'acme'),
  };

  yield* fileSystem.makeDirectory(workspace.home);

  return workspace;
});

/**
 * The repository of a session in a temporary folder, with its
 * files, the configuration at the root and the kit installed.
 */
export const exampleRepository = Effect.fn('exampleRepository')(function* ({ branch, config, examples, git: calls, ignored, tracked }: ExampleRepository) {
  const workspace = yield* makeWorkspace;

  const copied: RepositoryFiles = {
    ...examples,
    [configName(config)]: config,
  };

  const texts = yield* Effect.all(Record.map(copied, exampleText), {
    concurrency: 1,
  });

  yield* initRepository(workspace.root, branch ?? BRANCH, tracked ?? {});
  yield* installKit(workspace.root);
  yield* writeFiles(workspace.root, Struct.assign(texts, ignored ?? {}));
  yield* gitIn(workspace.root, calls ?? []);

  return workspace;
});
