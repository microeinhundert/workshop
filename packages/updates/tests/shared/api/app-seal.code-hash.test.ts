import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { failing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Path, Ref, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { AppSeal } from '#src/shared/api/app-seal.ts';
import { CODESIGN, sealed, sealedApp } from '#tests/helpers/sealed-app.ts';

/**
 * Reads the code hash of an app.
 */
const hashOf = (app: string) => {
  return AppSeal.use((appSeal) => {
    return appSeal.codeHashOf(app);
  }).pipe(provideBuilt(AppSeal.layerNoDeps));
};

/**
 * Reads the code hash of an app where the Mac's program answers so.
 */
const hashAnswered = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const spawner = scriptedSpawner(started, Function.constant(answer));
  const result = yield* Effect.result(Effect.provideService(hashOf('/apps/Editor.app'), ChildProcessSpawner.ChildProcessSpawner, spawner));
  const commands = yield* Ref.get(started);

  return {
    lines: Array.map(commands, Struct.get('line')),
    result,
  };
});

/**
 * What the Mac's program prints of an app, on its error stream, with what it says in the place of the code hash.
 */
const described = (hashLine: string): ProcessAnswer => {
  return {
    exitCode: 0,
    stderr: `Executable=/apps/Editor.app/Contents/MacOS/Editor\nIdentifier=invalid.example.editor\nCandidateCDHash sha256=1111111111111111111111111111111111111111\n${hashLine}\nSignature=adhoc\n`,
    stdout: '',
  };
};

layer(NodeServices.layer)('The code hash of an app', (it) => {
  it.effect('is told by the seal of an app, and another build has another one', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      if (!(yield* fileSystem.exists(CODESIGN))) {
        return skip();
      }

      const { app } = yield* sealedApp;
      const first = yield* hashOf(app);

      yield* fileSystem.writeFileString(path.join(app, 'Contents/Resources/en/text'), 'other\n');
      yield* sealed(app);
      const second = yield* hashOf(app);

      assert.match(first, /^[0-9a-f]{40}$/u);
      assert.match(second, /^[0-9a-f]{40}$/u);
      assert.notStrictEqual(first, second);
    });
  });

  it.effect('is the one the Mac takes the app by, among all that its program prints', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* hashAnswered(described('CDHash=0123456789abcdef0123456789abcdef01234567'));
      const hash = yield* Effect.fromResult(result);

      assert.strictEqual(hash, '0123456789abcdef0123456789abcdef01234567');
      deepStrictEqual(lines, [`${CODESIGN} --display --verbose=4 /apps/Editor.app`]);
    });
  });

  it.effect('is missing from an app that was never sealed', () => {
    return Effect.gen(function* () {
      const { result } = yield* hashAnswered(failing('/apps/Editor.app: code object is not signed at all\n'));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'SealBroken');
      assert.strictEqual(failure.message, 'code object is not signed at all');
    });
  });

  it.effect('is unread where the program says none', () => {
    return Effect.gen(function* () {
      const { result } = yield* hashAnswered(described('CDHash='));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'SealUnchecked');
      assert.strictEqual(failure.message, `${CODESIGN} names no code hash`);
    });
  });
});
