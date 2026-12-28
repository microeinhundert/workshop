import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, Exit, Function, Inspectable, Option, Predicate, Record, Ref, Schema, Struct, Tuple } from 'effect';
import { CliError } from 'effect/cli';

import { repositoryCheck } from '#src/features/check/lib/repository-check.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { shippedWorkflow } from '#src/shared/api/shipped-workflow.ts';
import { CHANGESETS_REPOSITORY } from '#tests/helpers/changesets-repository.ts';
import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The repository the Projects release from.
 */
const REPOSITORY_URL = 'git+https://github.com/acme/widgets.git';

/**
 * The pull request's base, as the world's history holds it.
 */
export const BASE_COMMIT = 'ba5e000000000000000000000000000000000001';

/**
 * The pull request's commit, on top of {@link BASE_COMMIT}, which the checkout is on.
 */
export const CHANGE_COMMIT = 'c4a46e0000000000000000000000000000000002';

/**
 * A later commit of the pull request, on top of {@link CHANGE_COMMIT} ({@link laterCommit}).
 */
export const LATER_COMMIT = '1a7e000000000000000000000000000000000003';

/**
 * The widgets Project: its npm package, whose tests never reach the package.
 */
export const WIDGETS_PROJECT: ReleaseConfigInput = {
  ...VALID_CONFIG,
  name: 'widgets',
  targets: [
    {
      ignore: ['tests/**'],
      kind: 'npm',
      workspace: '@acme/widgets',
    },
  ],
};

/**
 * The gadgets Project: its npm package, which ships with widgets, whose tests it ignores too.
 */
export const GADGETS_PROJECT: ReleaseConfigInput = {
  ...VALID_CONFIG,
  name: 'gadgets',
  targets: [
    {
      ignore: ['tests/**'],
      kind: 'npm',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * The workspaces' files beside their configurations.
 */
const WORKSPACE_FILES: FileTree = {
  'packages/gadgets/package.json': {
    dependencies: {
      '@acme/widgets': '^1.0.0',
    },
    devDependencies: {
      '@acme/tester': '*',
    },
    name: '@acme/gadgets',
    repository: REPOSITORY_URL,
    version: '2.0.0',
  },
  'packages/tester/index.ts': 'export const test = 1;\n',
  'packages/tester/package.json': {
    name: '@acme/tester',
    private: true,
    version: '0.0.0',
  },
  'packages/widgets/package.json': {
    name: '@acme/widgets',
    repository: REPOSITORY_URL,
    version: '1.0.0',
  },
};

/**
 * The files of a repository of three workspaces sharing `.changeset/`, with no pending changeset: widgets and gadgets,
 * each a Project configured in its own folder, gadgets depending on widgets' 1.x, and a test helper only gadgets'
 * `devDependencies` name, which no Project ships. The given files are added or replace, and each Project's
 * configuration can be given.
 */
export const checkedFiles = Effect.fn('checkedFiles')(function* (files: FileTree = {}, widgets: ReleaseConfigInput = WIDGETS_PROJECT, gadgets: ReleaseConfigInput = GADGETS_PROJECT) {
  const tree: FileTree = {
    '.changeset/config.json': CHANGESETS_REPOSITORY['.changeset/config.json'] ?? {},
    '.github/workflows/release-kit.yml': yield* shippedWorkflow(),
    'package-lock.json': CHANGESETS_REPOSITORY['package-lock.json'] ?? {},
    'package.json': CHANGESETS_REPOSITORY['package.json'] ?? {},
    ...WORKSPACE_FILES,
    'packages/gadgets/release.config.ts': yield* configModuleText(gadgets),
    'packages/gadgets/src/index.ts': 'export const gadget = 1;\n',
    'packages/widgets/release.config.ts': yield* configModuleText(widgets),
    'packages/widgets/src/index.ts': 'export const widget = 1;\n',
    'packages/widgets/tests/index.test.ts': 'export {};\n',
    ...files,
  };

  return tree;
});

/**
 * A manifest's text, indented by two spaces and ended by a line break, as `writeFiles` writes it.
 */
const ManifestTextSchema = Schema.fromJsonString(Schema.Json, {
  space: 2,
});

/**
 * The texts of a tree's files, as they are written to a folder.
 */
const treeTexts = Effect.fnUntraced(function* (tree: FileTree) {
  const entries = yield* Effect.forEach(
    Record.toEntries(tree),
    ([path, content]) => {
      if (Predicate.isString(content)) {
        return Effect.succeed(Tuple.make(path, content));
      }

      return Effect.map(Schema.encodeEffect(ManifestTextSchema)(content), (text) => {
        return Tuple.make(path, `${text}\n`);
      });
    },
    {
      concurrency: 1,
    },
  );

  return Record.fromEntries(entries);
});

/**
 * A pull request's checkout (the folder holding its commit's files) and the world whose git reads its history.
 */
export interface PullRequestCheckout {
  readonly root: string;
  readonly world: FakeWorld;
}

/**
 * A pull request over the world: its commit's files written to a temporary directory, the checkout the check reads its
 * configurations, manifests and changesets from, and a world whose history holds the base's files as
 * {@link BASE_COMMIT} and the pull request's commit on top of it, {@link CHANGE_COMMIT}, checked out in that directory
 * (git's history reads at another root fail). The pull request writes the given files and deletes the given paths.
 */
export const pullRequest = Effect.fn('pullRequest')(function* (base: FileTree, change: FileTree, deleted: readonly string[] = []) {
  const head = Record.filter(Struct.assign(base, change), (_content, path) => {
    return !Array.contains(deleted, path);
  });

  const root = yield* temporaryDirectory(head).pipe(Effect.orDie);
  const baseFiles = yield* treeTexts(base).pipe(Effect.orDie);
  const headFiles = yield* treeTexts(head).pipe(Effect.orDie);

  const world = yield* makeWorld((empty) => {
    return Struct.assign(empty, {
      checkoutRoot: Option.some(root),
      commit: CHANGE_COMMIT,
      history: [BASE_COMMIT, CHANGE_COMMIT],
      trees: {
        [BASE_COMMIT]: baseFiles,
        [CHANGE_COMMIT]: headFiles,
      },
    });
  });

  const pull: PullRequestCheckout = {
    root,
    world,
  };

  return pull;
});

/**
 * The pull request's later commit, {@link LATER_COMMIT}, on top of the one checked out: it writes the given files to
 * the checkout and to the world's history, and the checkout is on it.
 */
export const laterCommit = Effect.fn('laterCommit')(function* (pull: PullRequestCheckout, change: FileTree) {
  yield* writeFiles(pull.root, change).pipe(Effect.orDie);
  const changeFiles = yield* treeTexts(change).pipe(Effect.orDie);

  yield* Ref.update(pull.world.state, (state) => {
    return Struct.assign(state, {
      commit: LATER_COMMIT,
      history: [...state.history, LATER_COMMIT],
      trees: Record.set(state.trees, LATER_COMMIT, Struct.assign(state.trees[state.commit] ?? {}, changeFiles)),
    });
  });
});

/**
 * A pull request over the world ({@link pullRequest}) on the repository of {@link checkedFiles}, as it is.
 */
export const checkedPullRequest = Effect.fn('checkedPullRequest')(function* (change: FileTree, deleted: readonly string[] = []) {
  const base = yield* checkedFiles();

  return yield* pullRequest(base, change, deleted);
});

/**
 * The widgets package with its release configuration at its root, released at 1.0.0 and then changed by the given
 * files ({@link pullRequest}): the release is {@link BASE_COMMIT}, tagged `widgets@1.0.0` (the configuration's tag
 * template), whose files the second argument adds to or replaces.
 */
export const releasedPullRequest = Effect.fn('releasedPullRequest')(function* (change: FileTree, files: FileTree = {}) {
  const released: FileTree = {
    '.github/workflows/release-kit.yml': yield* shippedWorkflow(),
    'package.json': {
      name: '@acme/widgets',
      repository: REPOSITORY_URL,
      version: '1.0.0',
    },
    'release.config.ts': yield* configModuleText(VALID_CONFIG),
    'src/index.ts': 'export const widget = 1;\n',
    ...files,
  };

  const pull = yield* pullRequest(released, change);

  yield* Ref.update(pull.world.state, (state) => {
    return Struct.assign(state, {
      tags: {
        'widgets@1.0.0': BASE_COMMIT,
      },
    });
  });

  return pull;
});

/**
 * How a case runs the check: against which base ({@link BASE_COMMIT} unless given), from which folder (the checkout's
 * root unless given), and with which of the world's operations replaced.
 */
export interface CheckOptions {
  readonly base?: string;
  readonly folder?: string;
  readonly overrides?: PortOverrides;
}

/**
 * Runs the check in a folder of the pull request's checkout against its base, with the live Changesets service over
 * the checkout's `.changeset/` and the world's git (with the case's overrides), and gives its exit.
 */
export const checkIn = (pull: PullRequestCheckout, options: CheckOptions = {}) => {
  return repositoryCheck(options.folder ?? pull.root, options.base ?? BASE_COMMIT).pipe(Effect.provideServiceEffect(Changesets, Changesets.make), withWorldPlatforms(pull.world, options.overrides), Effect.exit);
};

/**
 * What the command line prints for a failed run (its message and fix), the empty text for a passed one.
 */
export const messageOf = <Value, Failure>(exit: Exit.Exit<Value, Failure>) => {
  return Exit.match(exit, {
    onFailure: (cause) => {
      const failure = Cause.squash(cause);

      if (!Predicate.hasProperty(failure, CliError.userMessage)) {
        return String(cause);
      }

      return Inspectable.toStringUnknown(failure[CliError.userMessage]);
    },
    onSuccess: Function.constant(''),
  });
};

/**
 * A changeset bumping the given package by a patch.
 */
export const patchChangeset = (name: string) => {
  return `---\n'${name}': patch\n---\n\nA change.\n`;
};

/**
 * An empty changeset, written by `changeset add --empty`.
 */
export const EMPTY_CHANGESET = '---\n---\n\nNothing to release.\n';
