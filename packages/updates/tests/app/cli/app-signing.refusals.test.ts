import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option } from 'effect';

import { type AppFacts, AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { ManifestUnread } from '#src/shared/model/manifest-failures.ts';
import { SealUnchecked } from '#src/shared/model/seal-failures.ts';
import { editorArguments, editorManifest, packedEditor, runSignEditor } from '#tests/helpers/app-signing-runs.ts';
import { COMMAND_PLATFORM, createdKey } from '#tests/helpers/command-platform.ts';
import { BROKEN_SEAL, WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * Signs the editor where that is refused: gives what the command says, and its archive. Nothing is written then.
 */
const refusedSigning = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const { file } = yield* createdKey;
  const archive = yield* packedEditor;
  const { args, list } = yield* editorArguments(file, archive);
  const { message } = yield* Effect.flip(runSignEditor(args));
  const isWritten = yield* fileSystem.exists(list);

  assert.isFalse(isWritten);

  return {
    archive,
    message,
  };
});

/**
 * What an app says of itself that is another one than what is signed.
 */
interface OtherFacts {
  readonly differences: string;
  /**
   * What differs of the facts that are signed.
   */
  readonly facts: Partial<AppFacts>;
}

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('What the signing command of an app of macOS refuses', (it) => {
  it.effect.each<OtherFacts>([
    {
      differences: 'its identifier is invalid.example.other where invalid.example.editor is to be signed',
      facts: {
        identifier: Option.some('invalid.example.other'),
      },
    },
    {
      differences: 'its version is 1.3.0 where 1.4.0 is to be signed',
      facts: {
        version: Option.some('1.3.0'),
      },
    },
    {
      differences: 'its minimum system is 14.0 where 13.0 is to be signed',
      facts: {
        minimumSystem: Option.some('14.0'),
      },
    },
    {
      differences: 'its minimum system is not named where 13.0 is to be signed',
      facts: {
        minimumSystem: Option.none(),
      },
    },
    {
      differences: 'its identifier is not named where invalid.example.editor is to be signed; its version is 2.0.0 where 1.4.0 is to be signed',
      facts: {
        identifier: Option.none(),
        version: Option.some('2.0.0'),
      },
    },
  ])('refuses an app that is another one than it is told of: $differences', ({ differences, facts }) => {
    return Effect.gen(function* () {
      const { archive, message } = yield* Effect.provideService(refusedSigning, AppManifest, editorManifest(facts));

      assert.strictEqual(message, `Editor.app in ${archive} is not the app that is to be signed: ${differences}`);
    });
  });

  it.effect('refuses an app that does not say what it is', () => {
    return Effect.gen(function* () {
      const manifest = AppManifest.of({
        read: () => {
          return Effect.fail(
            ManifestUnread.make({
              cause: undefined,
              message: '/usr/bin/plutil cannot read its Info.plist',
            }),
          );
        },
      });

      const { archive, message } = yield* Effect.provideService(refusedSigning, AppManifest, manifest);

      assert.strictEqual(message, `What Editor.app in ${archive} says of itself could not be read: /usr/bin/plutil cannot read its Info.plist`);
    });
  });

  it.effect('refuses an app whose seal is broken before it reads anything else of it', () => {
    return Effect.gen(function* () {
      const other = editorManifest({
        version: Option.some('1.3.0'),
      });

      const { archive, message } = yield* refusedSigning.pipe(Effect.provideService(AppSeal, BROKEN_SEAL), Effect.provideService(AppManifest, other));

      assert.include(message, `${archive} holds a Editor.app whose seal does not hold: a sealed resource is missing or invalid.`);
    });
  });

  it.effect('refuses an app whose code hash the Mac does not tell', () => {
    return Effect.gen(function* () {
      const seal = AppSeal.of({
        ...WHOLE_SEAL,
        codeHashOf: () => {
          return Effect.fail(
            SealUnchecked.make({
              message: '/usr/bin/codesign names no code hash',
            }),
          );
        },
      });

      const { archive, message } = yield* refusedSigning.pipe(Effect.provideService(AppSeal, seal), Effect.provideService(AppManifest, editorManifest()));

      assert.strictEqual(message, `The code hash of Editor.app in ${archive} could not be read: /usr/bin/codesign names no code hash`);
    });
  });

  it.effect.each([
    {
      minimumSystem: 'Ventura',
    },
    {
      minimumSystem: '13.',
    },
  ])('refuses $minimumSystem as the name of a system', ({ minimumSystem }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const archive = yield* packedEditor;

      const { args, list } = yield* editorArguments(file, archive, {
        minimumSystem,
      });

      const { errorText } = yield* printedBy(Effect.flip(Effect.provideService(runSignEditor(args), AppManifest, editorManifest())));
      const isWritten = yield* fileSystem.exists(list);

      assert.include(errorText, 'the number of a macOS such as 13.0');
      assert.isFalse(isWritten);
    });
  });
});
