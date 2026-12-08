import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertExitSuccess } from '@effect/vitest/utils';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Exit, FileSystem, Function, Match, Option, Path, pipe, String } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedNpm, withNpmVersion } from '#tests/helpers/scripted-npm.ts';
import { failing, printing, type ProcessAnswer } from '#tests/helpers/scripted-processes.ts';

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
const PACKED = '[{ "filename": "acme-widgets-1.3.0.tgz", "integrity": "sha512-widgets", "name": "@acme/widgets", "version": "1.3.0" }]';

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
        return npm.pack(folder);
      });

      assertExitSuccess(run.exit, {
        file: path.join(folder, 'acme-widgets-1.3.0.tgz'),
        gitHead: COMMIT,
        integrity: 'sha512-widgets',
        name: '@acme/widgets',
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
        return npm.pack(folder);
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
});
