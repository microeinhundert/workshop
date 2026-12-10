import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertExitSuccess } from '@effect/vitest/utils';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { failing, printing, type ProcessAnswer } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Exit, FileSystem, Function, Match, Option, Path, pipe, Predicate, String } from 'effect';

import { withNpmReadme } from '#src/shared/api/npm-packing.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedNpm, withNpmVersion } from '#tests/helpers/scripted-npm.ts';

/**
 * The commit the workspace's checkout is on.
 */
const COMMIT = 'c0ffee0000000000000000000000000000000001';

/**
 * A registry no case reads.
 */
const UNREAD_REGISTRY = respondWith(() => {
  return jsonResponse(500, {});
});

/**
 * Answers `git rev-parse HEAD` with {@link COMMIT} and every other command with the given answer.
 */
const withCommit = (answer: ProcessAnswer) => {
  return (line: string) => {
    return Match.value(line).pipe(
      Match.when('git rev-parse HEAD', () => {
        return printing(`${COMMIT}\n`);
      }),
      Match.orElse(Function.constant(answer)),
    );
  };
};

/**
 * What `npm pack --json` prints for the widgets workspace.
 */
const PACKED = '[{ "filename": "acme-widgets-1.3.0.tgz", "integrity": "sha512-widgets", "name": "@acme/widgets", "shasum": "sha1-widgets", "version": "1.3.0" }]';

/**
 * The workspace's manifest as the checkout has it.
 */
const MANIFEST = {
  name: '@acme/widgets',
  version: '1.3.0',
};

layer(NodeServices.layer)('npm pack', (it) => {
  it.effect('packs the workspace with the commit it was packed from, and leaves its manifest as it was', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'package.json': MANIFEST,
      });

      const manifestFile = path.join(folder, 'package.json');
      const before = yield* fileSystem.readFileString(manifestFile);

      const run = yield* overScriptedNpm(withNpmVersion(withCommit(printing(PACKED))), UNREAD_REGISTRY, (npm) => {
        return npm.pack(folder, Option.none());
      });

      assertExitSuccess(run.exit, {
        file: path.join(folder, 'acme-widgets-1.3.0.tgz'),
        gitHead: COMMIT,
        integrity: 'sha512-widgets',
        name: '@acme/widgets',
        shasum: 'sha1-widgets',
        version: '1.3.0',
      });
      assert.deepStrictEqual(run.lines, ['git rev-parse HEAD', 'npm --version', 'npm pack --json']);
      const after = yield* fileSystem.readFileString(manifestFile);

      assert.strictEqual(after, before);
    });
  });

  it.effect('restores the manifest where packing fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'package.json': MANIFEST,
      });

      const manifestFile = path.join(folder, 'package.json');
      const before = yield* fileSystem.readFileString(manifestFile);

      const run = yield* overScriptedNpm(withNpmVersion(withCommit(failing('npm error code EJSONPARSE\n'))), UNREAD_REGISTRY, (npm) => {
        return npm.pack(folder, Option.none());
      });

      const after = yield* fileSystem.readFileString(manifestFile);

      assert.strictEqual(after, before);
      const failure = Exit.findErrorOption(run.exit);

      assert.isTrue(
        Option.exists(failure, (failed) => {
          return pipe(failed.message, String.includes('EJSONPARSE'));
        }),
      );
    });
  });

  it.effect("packs the README written for npm in the workspace's place, and puts the workspace's back", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'npm/README.md': '# widgets\n\nFolds flat.\n',
        'package.json': MANIFEST,
        'README.md': '# widgets\n\nSee [the docs](../../docs).\n',
      });

      const packed = yield* withNpmReadme(fileSystem, path)(folder, Option.some('npm/README.md'))(fileSystem.readFileString(path.join(folder, 'README.md')));
      const after = yield* fileSystem.readFileString(path.join(folder, 'README.md'));

      assert.deepStrictEqual([packed, after], ['# widgets\n\nFolds flat.\n', '# widgets\n\nSee [the docs](../../docs).\n']);
    });
  });

  it.effect('puts the workspace README back where packing fails, and removes one the workspace did not have', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'npm.md': '# widgets\n',
        'package.json': MANIFEST,
      });

      const exit = yield* withNpmReadme(fileSystem, path)(folder, Option.some('npm.md'))(Effect.fail('pack failed')).pipe(Effect.exit);
      const left = yield* fileSystem.exists(path.join(folder, 'README.md'));

      assert.deepStrictEqual(Exit.findErrorOption(exit), Option.some('pack failed'));
      assert.isFalse(left);
    });
  });

  it.effect('fails naming the README written for npm where the workspace lacks it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'package.json': MANIFEST,
      });

      const exit = yield* withNpmReadme(fileSystem, path)(folder, Option.some('npm/README.md'))(Effect.void).pipe(Effect.exit);
      const failure = Exit.findErrorOption(exit);

      assert.isTrue(
        Option.exists(failure, (failed) => {
          return Predicate.hasProperty(failed, 'message') && pipe(globalThis.String(failed.message), String.includes('npm/README.md'));
        }),
      );
    });
  });

  it.effect('leaves the workspace README alone where the target names none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'package.json': MANIFEST,
        'README.md': '# widgets\n',
      });

      const packed = yield* withNpmReadme(fileSystem, path)(folder, Option.none())(fileSystem.readFileString(path.join(folder, 'README.md')));

      assert.strictEqual(packed, '# widgets\n');
    });
  });
});
