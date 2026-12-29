import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Option } from 'effect';

import { coveredRelease } from '#src/app/vite/covered-release.ts';

/**
 * A repository in a temporary folder whose workspaces are a public package at 1.4.0 and its docs app.
 */
const repository = Effect.gen(function* () {
  const root = yield* temporaryDirectory();

  yield* writeFiles(root, {
    'package.json': '{"workspaces":["projects/*/apps/*","projects/*/packages/*"]}',
    'projects/widgets/apps/docs/package.json': '{"name":"@acme/widgets-docs","private":true}',
    'projects/widgets/packages/widgets/package.json': '{"name":"@acme/widgets","version":"1.4.0"}',
  });

  return root;
});

layer(NodeServices.layer)('coveredRelease', (it) => {
  it.effect('names the package the profile names and the version its manifest has in this checkout', () => {
    return Effect.gen(function* () {
      const root = yield* repository;

      const covered = yield* coveredRelease(root, {
        description: 'Widgets for everyone',
        package: '@acme/widgets',
        title: 'Widgets',
      });

      assert.deepStrictEqual(
        covered,
        Option.some({
          package: '@acme/widgets',
          version: '1.4.0',
        }),
      );
    });
  });

  it.effect('covers no release for a project that names no package', () => {
    return Effect.gen(function* () {
      const root = yield* repository;

      const covered = yield* coveredRelease(root, {
        description: 'A show',
        title: 'Show',
      });

      assert.isTrue(Option.isNone(covered));
    });
  });

  it.effect('fails for a package no workspace of the repository is, naming it', () => {
    return Effect.gen(function* () {
      const root = yield* repository;

      const failure = yield* Effect.flip(
        coveredRelease(root, {
          description: 'Gadgets',
          package: '@acme/gadgets',
          title: 'Gadgets',
        }),
      );

      assert.strictEqual(failure._tag, 'DocumentedPackageMissing');
      assert.include(failure.message, '@acme/gadgets');
    });
  });
});
