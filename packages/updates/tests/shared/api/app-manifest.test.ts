import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { failing, hangingSpawner, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Function, Option, Ref, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { AppManifest } from '#src/shared/api/app-manifest.ts';
import { CODESIGN, sealedApp } from '#tests/helpers/sealed-app.ts';

/**
 * Reads what an app says of itself.
 */
const readOf = (app: string) => {
  return AppManifest.use((appManifest) => {
    return appManifest.read(app);
  }).pipe(provideBuilt(AppManifest.layerNoDeps));
};

/**
 * Reads what an app says of itself where the Mac's program answers so.
 */
const readAnswered = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const spawner = scriptedSpawner(started, Function.constant(answer));
  const result = yield* Effect.result(Effect.provideService(readOf('/apps/Editor.app'), ChildProcessSpawner.ChildProcessSpawner, spawner));
  const commands = yield* Ref.get(started);

  return {
    lines: Array.map(commands, Struct.get('line')),
    result,
  };
});

layer(NodeServices.layer)('AppManifest', (it) => {
  it.effect('tells what a real app says of itself', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      if (!(yield* fileSystem.exists(CODESIGN))) {
        return skip();
      }

      const { app } = yield* sealedApp;
      const facts = yield* readOf(app);

      deepStrictEqual(facts, {
        identifier: Option.some('invalid.example.editor'),
        minimumSystem: Option.some('13.0'),
        version: Option.some('1.4.0'),
      });
    });
  });

  it.effect('leaves out what an app does not say', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* readAnswered(printing('{"CFBundleIdentifier":"invalid.example.editor","CFBundleExecutable":"Editor"}'));
      const facts = yield* Effect.fromResult(result);

      deepStrictEqual(facts, {
        identifier: Option.some('invalid.example.editor'),
        minimumSystem: Option.none(),
        version: Option.none(),
      });
      deepStrictEqual(lines, ['/usr/bin/plutil -convert json -o - /apps/Editor.app/Contents/Info.plist']);
    });
  });

  it.effect.each([
    {
      answer: failing('/apps/Editor.app/Contents/Info.plist: file does not exist or is not readable or is not a regular file\n'),
      message: '/usr/bin/plutil cannot read its Info.plist: file does not exist or is not readable or is not a regular file',
      what: 'has no manifest',
    },
    {
      answer: Struct.assign(printing('/apps/Editor.app/Contents/Info.plist: invalid object in plist for destination format\n'), {
        exitCode: 1,
      }),
      message: '/usr/bin/plutil cannot read its Info.plist: invalid object in plist for destination format',
      what: 'has one with a date in it',
    },
    {
      answer: failing(''),
      message: '/usr/bin/plutil cannot read its Info.plist: it does not say why',
      what: 'has one the program says nothing of',
    },
  ])('says what is wrong with it where an app $what', ({ answer, message }) => {
    return Effect.gen(function* () {
      const { result } = yield* readAnswered(answer);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ManifestBroken');
      assert.strictEqual(failure.message, message);
    });
  });

  it.effect.each([
    {
      answer: printing('no json'),
      cause: 'JSON',
      what: 'that are no text of keys',
    },
    {
      answer: printing('{"CFBundleIdentifier":7}'),
      cause: 'CFBundleIdentifier',
      what: 'with a number in the place of a word',
    },
  ])('keeps what is wrong with keys $what', ({ answer, cause }) => {
    return Effect.gen(function* () {
      const { result } = yield* readAnswered(answer);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ManifestBroken');
      assert.strictEqual(failure.message, 'its Info.plist does not say in words what it is');
      assert.include(String(failure.cause), cause);
    });
  });

  it.effect('is unread where the machine has no program for it', () => {
    return Effect.gen(function* () {
      const failure = yield* readOf('/apps/Editor.app').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      assert.strictEqual(failure._tag, 'ManifestUnread');
      assert.include(failure.message, '/usr/bin/plutil could not be run');
    });
  });

  it.effect('is unread where the program does not end', () => {
    return Effect.gen(function* () {
      const fiber = yield* readOf('/apps/Editor.app').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner), Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(Duration.minutes(2));
      const failure = yield* Fiber.join(fiber);

      assert.strictEqual(failure._tag, 'ManifestUnread');
    });
  });
});
