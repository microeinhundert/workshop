import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Deferred, Effect, Fiber, FileSystem, Option, String } from 'effect';
import { TestConsole } from 'effect/testing';

import type { PluginPin } from '#src/features/plugin/model/plugin-pin.ts';
import { ARRIVAL, fetched, heldBy, LANTERN, PATCH, PLUGIN_HELD } from '#tests/helpers/stand-in-plugin-source.ts';

/**
 * Another plugin, from the same archive, which needs no patch.
 */
const PROMPTER: PluginPin = {
  ...LANTERN,
  name: 'Prompter',
  patch: Option.none(),
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Fetching a plugin', (it) => {
  it.effect('unpacks the entries of the archive that are kept, patches them, puts them in their place and leaves nothing else', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);
      const { asked, lines, result } = yield* fetched(root);
      const printed = yield* TestConsole.logLines;
      const held = yield* heldBy(root);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(asked, [LANTERN.address]);
      assert.deepStrictEqual(lines, [
        `/usr/bin/tar -xpf ${root}/${ARRIVAL}/plugin.zip -C ${root}/${ARRIVAL}/Lantern --include Lantern.uplugin --include Source/*`,
        `/usr/bin/patch -p1 -F0 -N -t -s -d ${root}/${ARRIVAL}/Lantern -i ${root}/tooling/lantern/lantern.patch`,
      ]);
      assert.deepStrictEqual(held, PLUGIN_HELD);
      assert.deepStrictEqual(printed, [`fetched the plugin Lantern 2.1.0 into ${root}/Plugins/Lantern`]);
    });
  });

  it.effect('patches nothing where the plugin needs no patch', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const { lines, result } = yield* fetched(root, {
        pin: PROMPTER,
      });

      assertSuccess(result, undefined);
      assert.isTrue(Array.every(lines, String.startsWith('/usr/bin/tar ')));
      assert.lengthOf(lines, 1);
    });
  });

  it.effect('leaves the folders of another plugin as they are', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        ...PATCH,
        'Intermediate/LanternPlugin.earlier/left': '',
        'Intermediate/LanternPlugin/plugin.zip': 'half an arch',
      });

      const { result } = yield* fetched(root, {
        pin: PROMPTER,
      });

      const plugins = yield* fileSystem.readDirectory(`${root}/Plugins`);
      const arriving = yield* fileSystem.readDirectory(`${root}/Intermediate`);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(plugins, ['Prompter']);
      assert.sameMembers(arriving, ['LanternPlugin', 'LanternPlugin.earlier']);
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

  it.effect('fetches the plugin again where other entries of it are kept', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      yield* fetched(root);

      const { asked } = yield* fetched(root, {
        pin: {
          ...LANTERN,
          entries: ['Lantern.uplugin'],
        },
      });

      assert.deepStrictEqual(asked, [LANTERN.address]);
    });
  });

  it.effect('fetches the plugin again where its patch has changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* temporaryDirectory(PATCH);

      yield* fetched(root);
      yield* fileSystem.writeFileString(`${root}/tooling/lantern/lantern.patch`, 'another patch');

      const { asked } = yield* fetched(root);

      assert.deepStrictEqual(asked, [LANTERN.address]);
    });
  });

  it.effect('removes the archive a run left that was ended as it finished', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* temporaryDirectory(PATCH);

      yield* fetched(root);
      yield* fileSystem.makeDirectory(`${root}/${ARRIVAL}`);
      yield* fileSystem.writeFileString(`${root}/${ARRIVAL}/plugin.zip`, 'an archive');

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
        'Plugins/Lantern/left': '',
      });

      // The new plugin moves in only once the run has been told to stop.
      const waiting = FileSystem.FileSystem.of({
        ...fileSystem,
        rename: Effect.fnUntraced(function* (from, to) {
          if (String.endsWith(from, `${ARRIVAL}/Lantern`)) {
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
        'Intermediate/LanternPlugin/Lantern/left': '',
        'Intermediate/LanternPlugin/plugin.zip': 'half an arch',
        'Plugins/Lantern/left': '',
      });

      const { result } = yield* fetched(root);
      const held = yield* heldBy(root);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(held, PLUGIN_HELD);
    });
  });
});
