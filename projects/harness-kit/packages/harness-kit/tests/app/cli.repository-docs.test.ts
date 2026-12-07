import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Cause, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Record, Result, Schema, String } from 'effect';

import { matchesAnyGlob } from '#src/shared/model/glob-match.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { repositoryPath } from '#tests/helpers/repository-files.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { checkAnswer, touchedClone } from '#tests/helpers/stop-command-world.ts';
import { uncoveredSurfaceMessage } from '#tests/helpers/surface-message.ts';
import { unmatchedEntriesMessage, unmatchedLiteralEntries } from '#tests/helpers/unmatched-entries.ts';

/**
 * The package's folder, two folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..'];

/**
 * The modules the docs site's reference is generated from, which name the kit's public surface: the reference itself,
 * the command tree, the protocol's contracts and the built-in Policies.
 */
const REFERENCE_SEEDS = ['tooling/reference/reference-model.ts', 'tooling/reference/command-reference.ts', 'src/app/cli/harness-kit-command.ts', 'src/app/cli/protocol-command.ts', 'src/features/config/model/built-in-constructors.ts'];

/**
 * Files of the kit that are not its public surface, among them files a wider list once matched.
 */
const INTERNAL_FILES = [
  'projects/harness-kit/packages/harness-kit/package.json',
  'projects/harness-kit/packages/harness-kit/src/app/bin.ts',
  'projects/harness-kit/packages/harness-kit/src/app/cli/command-line.ts',
  'projects/harness-kit/packages/harness-kit/src/features/config/lib/built-in-constructor.ts',
  'projects/harness-kit/packages/harness-kit/src/features/config/model/policy-constructor.ts',
  'projects/harness-kit/packages/harness-kit/src/features/hook/lib/hook-dispatch.ts',
];

/**
 * A value import of a module of the kit's source: the names it imports and the module's path below `src/`.
 */
const SOURCE_IMPORT = /^import \{(?<names>[^}]*)\} from '#src\/(?<module>[^']+)';/gmu;

/**
 * The entries of a configuration module's default export, as data.
 */
const decodeEntries = Schema.decodeUnknownEffect(
  Schema.Struct({
    default: Schema.Struct({
      policies: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          options: Schema.optionalKey(Schema.Json),
        }),
      ),
    }),
  }),
);

/**
 * The globs of the changed files the reminder runs for.
 */
const decodeWhenChanged = Schema.decodeUnknownEffect(
  Schema.Struct({
    whenChanged: Schema.String.pipe(Schema.Array),
  }),
);

/**
 * The options of the repository configuration's reminder to update harness-kit's docs.
 */
const reminderOptions = Effect.gen(function* () {
  const configPath = yield* repositoryPath('harness.config.ts');

  // A configuration that cannot be imported is a defect of the repository, which the test reports as one.
  const loaded: unknown = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return import(configPath);
    },
  }).pipe(Effect.catch(Effect.failCause));

  const { default: config } = yield* decodeEntries(loaded);

  const entry = yield* Effect.fromOption(
    Array.findFirst(config.policies, (policy) => {
      return policy.id === 'harness-kit-docs';
    }),
  );

  return yield* Effect.fromNullishOr(entry.options);
});

/**
 * One value import of a module of the package: the module below `src/` and the names it imports from it.
 */
interface SourceImport {
  readonly module: string;
  readonly names: string;
}

/**
 * The value imports of a module of the package.
 */
const sourceImports = Effect.fn('sourceImports')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...PACKAGE_ROOT, file));

  return pipe(
    text,
    String.matchAll(SOURCE_IMPORT),
    Array.fromIterable,
    Array.flatMap((match) => {
      return pipe(
        Option.fromUndefinedOr(match.groups),
        Option.map(({ module = '', names = '' }): SourceImport => {
          return {
            module: `src/${module}`,
            names,
          };
        }),
        Option.toArray,
      );
    }),
  );
});

/**
 * Whether a module a surface module imports is surface too: the module of a constructor's options Schema, or a flag.
 */
const isSurfaceImport = ({ module, names }: SourceImport) => {
  return /OptionsSchema\b/u.test(names) || pipe(module, String.endsWith('-flag.ts'));
};

/**
 * The modules of the kit's public surface, as the reference reads it: the seeds of the reference that lie in `src/`,
 * every module they import, and the modules those import an options Schema or a flag from; each by its path from the
 * repository root.
 */
const referencedSurface = Effect.gen(function* () {
  const seeded = yield* Effect.forEach(REFERENCE_SEEDS, sourceImports, {
    concurrency: 1,
  });

  const direct = Array.flatten(seeded);

  const nested = yield* Effect.forEach(
    direct,
    Effect.fnUntraced(function* ({ module }: SourceImport) {
      const imports = yield* sourceImports(module);

      return Array.filterMap(imports, (imported) => {
        return Result.liftPredicate(imported, isSurfaceImport, Function.constVoid);
      });
    }),
    {
      concurrency: 1,
    },
  );

  const modules = Array.map([...direct, ...Array.flatten(nested)], (imported) => {
    return imported.module;
  });

  return Array.map(Array.dedupe([...Array.filter(REFERENCE_SEEDS, String.startsWith('src/')), ...modules]), (module) => {
    return `projects/harness-kit/packages/harness-kit/${module}`;
  });
});

/**
 * The reminder's answer to a stop of a session in the given clone once it has changed the given files.
 */
const answerIn = Effect.fnUntraced(function* (clone: { readonly root: string; readonly tools: string }, files: { readonly [File in string]: string }) {
  const options = yield* reminderOptions;

  yield* writeFiles(clone.root, files);

  return yield* checkAnswer(clone.root, clone.tools, options);
});

/**
 * The reminder's answer to a stop of a session that changed the given files of a clone of the repository.
 */
const answerAfter = Effect.fnUntraced(function* (files: { readonly [File in string]: string }) {
  const clone = yield* touchedClone('');

  return yield* answerIn(clone, files);
});

layer(SESSION_STATE_LAYER)("The repository's reminder to update harness-kit's docs", (it) => {
  it.effect(
    "blocks a stop once harness-kit's public surface changed and its docs did not, naming the changed files",
    () => {
      return Effect.gen(function* () {
        const decision = yield* answerAfter({
          'projects/harness-kit/packages/harness-kit/src/app/cli/lint-command.ts': 'export {};',
        });

        assert.strictEqual(decision._tag, 'BlockStop');
        assert.include(blockText(decision), "harness-kit's public surface changed, but projects/harness-kit/packages/harness-kit/docs did not");
        assert.include(blockText(decision), 'projects/harness-kit/packages/harness-kit/src/app/cli/lint-command.ts');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'blocks again once another surface file changes, and not twice for the same change',
    () => {
      return Effect.gen(function* () {
        const clone = yield* touchedClone('');

        const first = yield* answerIn(clone, {
          'projects/harness-kit/packages/harness-kit/src/app/cli/lint-command.ts': 'export {};',
        });

        const repeated = yield* answerIn(clone, {});

        const second = yield* answerIn(clone, {
          'projects/harness-kit/packages/harness-kit/src/features/git/model/push-target.ts': 'export {};',
        });

        assert.strictEqual(first._tag, 'BlockStop');
        assert.strictEqual(repeated._tag, 'Allow');
        assert.strictEqual(second._tag, 'BlockStop');
        assert.include(blockText(second), 'projects/harness-kit/packages/harness-kit/src/features/git/model/push-target.ts');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'lets a stop through once the docs changed with the public surface',
    () => {
      return Effect.gen(function* () {
        const decision = yield* answerAfter({
          'projects/harness-kit/packages/harness-kit/docs/lint.md': '# Lint\n',
          'projects/harness-kit/packages/harness-kit/src/features/stop-command/lib/stop-command-constructor.ts': 'export {};',
        });

        assert.strictEqual(decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    "lets a stop through when only the kit's internals changed, the files a wider list once matched among them",
    () => {
      return Effect.gen(function* () {
        const files = Record.fromEntries(
          Array.map(INTERNAL_FILES, (file) => {
            return [file, 'changed\n'];
          }),
        );

        const decision = yield* answerAfter(files);

        assert.strictEqual(decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect('lists every module the docs reference is generated from as public surface, and none of the internal files', () => {
    return Effect.gen(function* () {
      const options = yield* reminderOptions;
      const { whenChanged } = yield* decodeWhenChanged(options);
      const surface = yield* referencedSurface;
      const covered = matchesAnyGlob(whenChanged);

      assert.isAbove(surface.length, 40);
      const missing = Array.filter(surface, Predicate.not(covered));

      assert.deepStrictEqual(missing, [], uncoveredSurfaceMessage(missing));
      assert.deepStrictEqual(Array.filter(INTERNAL_FILES, covered), []);
    });
  });

  it.effect('lists no public-surface entry that is a path matching no file, as a renamed file would leave it (#1452)', () => {
    return Effect.gen(function* () {
      const options = yield* reminderOptions;
      const { whenChanged } = yield* decodeWhenChanged(options);
      const root = yield* repositoryPath('');
      const unmatched = yield* unmatchedLiteralEntries(root, whenChanged);

      assert.deepStrictEqual(unmatched, [], unmatchedEntriesMessage(unmatched));
    });
  });
});
