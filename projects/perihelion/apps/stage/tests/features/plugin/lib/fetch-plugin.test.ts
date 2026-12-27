import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Deferred, Effect, Fiber, FileSystem, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { ARCHIVE, ARRIVAL, fetched, heldBy, PATCH, PLUGIN_HELD } from '#tests/helpers/plugin-fixtures.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Fetching the plugin', (it) => {
  it.effect('unpacks what the Mac needs of the archive, patches it, puts it in its place and leaves nothing else', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);
      const { asked, lines, result } = yield* fetched(root);
      const printed = yield* TestConsole.logLines;
      const held = yield* heldBy(root);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(asked, [ARCHIVE.address]);
      assert.deepStrictEqual(lines, [
        `/usr/bin/tar -xpf ${root}/${ARRIVAL}/plugin.zip -C ${root}/${ARRIVAL}/Sentry --include LICENSE --include Sentry.uplugin --include Source/Sentry/* --include Source/ThirdParty/Mac/Native/*`,
        `/usr/bin/patch -p1 -F0 -N -t -s -d ${root}/${ARRIVAL}/Sentry -i ${root}/tooling/sentry/sentry-unreal.patch`,
      ]);
      assert.deepStrictEqual(held, PLUGIN_HELD);
      assert.deepStrictEqual(printed, [`fetched Sentry's plugin 1.29.0 into ${root}/Plugins/Sentry`]);
    });
  });

  it.effect('fetches nothing where the same plugin with the same patch is there', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      yield* fetched(root);

      const { asked, lines } = yield* fetched(root);

      assert.deepStrictEqual(asked, []);
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('fetches the plugin again where its patch has changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* temporaryDirectory(PATCH);

      yield* fetched(root);
      yield* fileSystem.writeFileString(`${root}/tooling/sentry/sentry-unreal.patch`, 'another patch');

      const { asked } = yield* fetched(root);

      assert.deepStrictEqual(asked, [ARCHIVE.address]);
    });
  });

  it.effect('removes the archive a run left that was ended as it finished', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* temporaryDirectory(PATCH);

      yield* fetched(root);
      yield* fileSystem.makeDirectory(`${root}/${ARRIVAL}`);
      yield* fileSystem.writeFileString(`${root}/${ARRIVAL}/plugin.zip`, ARCHIVE.version);

      const { asked } = yield* fetched(root);
      const held = yield* heldBy(root);

      assert.deepStrictEqual(asked, []);
      assert.deepStrictEqual(held, PLUGIN_HELD);
    });
  });

  it.effect('finishes the change of plugins where it is stopped in the middle of it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const isMoving = yield* Deferred.make<void>();
      const mayMove = yield* Deferred.make<void>();

      const root = yield* temporaryDirectory({
        ...PATCH,
        'Plugins/Sentry/left': '',
      });

      // The new plugin moves in only once the run has been told to stop.
      const waiting = FileSystem.FileSystem.of({
        ...fileSystem,
        rename: Effect.fnUntraced(function* (from, to) {
          if (String.endsWith(from, `${ARRIVAL}/Sentry`)) {
            yield* Deferred.succeed(isMoving, undefined);
            yield* Deferred.await(mayMove);
          }

          yield* fileSystem.rename(from, to);
        }),
      });

      const run = yield* Effect.forkChild(Effect.provideService(fetched(root), FileSystem.FileSystem, waiting));

      yield* Deferred.await(isMoving);

      const stop = yield* Effect.forkChild(Fiber.interrupt(run), {
        startImmediately: true,
      });

      yield* Deferred.succeed(mayMove, undefined);
      yield* Fiber.join(stop);

      const held = yield* heldBy(root);

      assert.deepStrictEqual(held, PLUGIN_HELD);
    });
  });

  it.effect('starts anew where an earlier run was stopped, and replaces a plugin that has no receipt', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...PATCH,
        'Intermediate/SentryPlugin/plugin.zip': 'half an arch',
        'Intermediate/SentryPlugin/Sentry/left': '',
        'Plugins/Sentry/left': '',
      });

      const { result } = yield* fetched(root);
      const held = yield* heldBy(root);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(held, PLUGIN_HELD);
    });
  });
});
