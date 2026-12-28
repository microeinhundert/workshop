import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';

import { InnerPath } from '#src/features/version-list/model/version.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { SealBroken, SealUnchecked } from '#src/shared/model/seal-failures.ts';
import { COMMAND_PLATFORM, createdKey } from '#tests/helpers/command-platform.ts';
import { runSignViewer, signingArguments, viewerArguments } from '#tests/helpers/signing-runs.ts';

/**
 * A seal that is broken, as the Mac tells of it.
 */
const BROKEN = AppSeal.of({
  check: () => {
    return Effect.fail(
      SealBroken.make({
        message: 'a sealed resource is missing or invalid',
      }),
    );
  },
});

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('The seal of an app that is signed for', (it) => {
  it.effect('has to hold once the archive is unpacked, and the refusal says how to make the archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { archive, args, list } = yield* viewerArguments(file);
      const { message } = yield* Effect.flip(Effect.provideService(runSignViewer(args), AppSeal, BROKEN));
      const isWritten = yield* fileSystem.exists(list);

      assert.include(message, `${archive} holds a Viewer.app whose seal does not hold: a sealed resource is missing or invalid.`);
      assert.include(message, `tar --no-xattrs --no-mac-metadata -czf 'viewer 1.4.0.tar.gz' 'Viewer.app'`);
      assert.isFalse(isWritten);
    });
  });

  it.effect('has to be checked: nothing is signed where it cannot be', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { archive, args, list } = yield* viewerArguments(file);

      const unchecked = AppSeal.of({
        check: () => {
          return Effect.fail(
            SealUnchecked.make({
              message: '/usr/bin/codesign could not be run: not found',
            }),
          );
        },
      });

      const { message } = yield* Effect.flip(Effect.provideService(runSignViewer(args), AppSeal, unchecked));
      const isWritten = yield* fileSystem.exists(list);

      assert.strictEqual(message, `The seal of Viewer.app in ${archive} could not be checked: /usr/bin/codesign could not be run: not found. An app of macOS is signed for on a Mac`);
      assert.isFalse(isWritten);
    });
  });

  it.effect('is asked of no product that is not an app of macOS', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const program = InnerPath.make('bin/viewer');
      const { args, list } = yield* signingArguments(file, 'viewer', program);

      yield* Effect.provideService(runSignViewer([...args, '--protocol', '3', '--program', program]), AppSeal, BROKEN);
      const isWritten = yield* fileSystem.exists(list);

      assert.isTrue(isWritten);
    });
  });
});
