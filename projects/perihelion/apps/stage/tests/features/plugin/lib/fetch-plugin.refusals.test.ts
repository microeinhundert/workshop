import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, forkUntilSleeping, HANGING, printing, temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, FileSystem, Function, Match, Stream, String } from 'effect';
import { TestClock } from 'effect/testing';

import { PluginArchiveRefused, PluginUnreachable, PluginUnusable } from '#src/features/plugin/model/plugin-failures.ts';
import { ARCHIVE_TEXT, ARRIVAL, heldBy, LANTERN, NOTHING_HELD, PATCH, PATIENCE, refused } from '#tests/helpers/plugin-fixtures.ts';

layer(NodeServices.layer)('Refusing a plugin', (it) => {
  it.effect('refuses an archive with another hash before it unpacks anything', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      const { failure, lines } = yield* refused(root, {
        answer: () => {
          return new Response(String.toUpperCase(ARCHIVE_TEXT));
        },
      });

      const held = yield* heldBy(root);

      assert.instanceOf(failure, PluginArchiveRefused);
      assert.include(failure.message, 'is another file than the one pinned');
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(held, NOTHING_HELD);
    });
  });

  it.effect('refuses an archive that is longer than the one pinned', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      const { failure, lines } = yield* refused(root, {
        answer: () => {
          return new Response(`${ARCHIVE_TEXT} and more`);
        },
      });

      const held = yield* heldBy(root);

      assert.instanceOf(failure, PluginArchiveRefused);
      assert.include(failure.message, `more than its ${LANTERN.size} bytes`);
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(held, NOTHING_HELD);
    });
  });

  it.effect('refuses an archive that ended early', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      const { failure } = yield* refused(root, {
        answer: () => {
          return new Response('an archive');
        },
      });

      assert.instanceOf(failure, PluginArchiveRefused);
      assert.include(failure.message, `ended after 10 of ${LANTERN.size} bytes`);
    });
  });

  it.effect('fails where the source answers with an error, naming its status', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      const { failure } = yield* refused(root, {
        answer: () => {
          return new Response('', {
            status: 404,
          });
        },
      });

      const held = yield* heldBy(root);

      assert.instanceOf(failure, PluginUnreachable);
      assert.include(failure.message, '404');
      assert.deepStrictEqual(held, NOTHING_HELD);
    });
  });

  it.effect('refuses to be sent on to an address that is not https', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      const { asked, failure } = yield* refused(root, {
        answer: () => {
          return new Response('', {
            headers: {
              location: 'http://plugin.invalid/lantern.zip',
            },
            status: 302,
          });
        },
      });

      assert.instanceOf(failure, PluginUnreachable);
      assert.include(failure.message, 'http://plugin.invalid');
      assert.deepStrictEqual(asked, [LANTERN.address]);
    });
  });

  it.effect('gives up on a source that sends nothing more for half a minute', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);

      const run = yield* forkUntilSleeping(
        refused(root, {
          answer: () => {
            return new Response(Stream.toReadableStream(Stream.never));
          },
        }),
        PATIENCE,
      );

      yield* TestClock.adjust(PATIENCE);

      const { failure } = yield* Fiber.join(run);

      assert.instanceOf(failure, PluginUnreachable);
      assert.include(failure.message, 'silent for 30s');
    });
  });

  it.effect('leaves the plugin that is there where the new one cannot be patched, giving the reason', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...PATCH,
        'Plugins/Lantern/left': '',
      });

      const { failure } = yield* refused(root, {
        processes: (line) => {
          return Match.value(line).pipe(Match.when(String.startsWith('/usr/bin/patch'), Function.constant(failing('1 out of 1 hunks failed\n'))), Match.orElse(Function.constant(printing(''))));
        },
      });

      const held = yield* heldBy(root);

      assert.instanceOf(failure, PluginUnusable);
      assert.include(failure.message, '1 out of 1 hunks failed');
      assert.deepStrictEqual(held, {
        arrival: false,
        earlier: true,
        plugin: true,
      });
    });
  });

  it.effect('puts the earlier plugin back where the new one cannot take its place', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        ...PATCH,
        'Plugins/Lantern/left': '',
      });

      // The move of the new plugin fails as one from a folder that is not there.
      const unmoving = FileSystem.FileSystem.of({
        ...fileSystem,
        rename: (from, to) => {
          return fileSystem.rename(String.replace(from, `${ARRIVAL}/Lantern`, `${ARRIVAL}/missing`), to);
        },
      });

      const { failure } = yield* Effect.provideService(refused(root, {}), FileSystem.FileSystem, unmoving);

      const held = yield* heldBy(root);

      assert.include(failure.message, 'missing');
      assert.deepStrictEqual(held, {
        arrival: false,
        earlier: true,
        plugin: true,
      });
    });
  });

  it.effect('puts back the plugin a run had set aside when it was ended', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...PATCH,
        'Intermediate/LanternPlugin.earlier/left': '',
      });

      yield* refused(root, {
        processes: Function.constant(failing('')),
      });

      const held = yield* heldBy(root);

      assert.deepStrictEqual(held, {
        arrival: false,
        earlier: true,
        plugin: true,
      });
    });
  });

  it.effect('stops an unpacking that does not end', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(PATCH);
      const deadline = Duration.minutes(5);

      const run = yield* forkUntilSleeping(
        refused(root, {
          processes: Function.constant(HANGING),
        }),
        deadline,
      );

      yield* TestClock.adjust(deadline);

      const { failure } = yield* Fiber.join(run);

      assert.instanceOf(failure, PluginUnusable);
      assert.include(failure.message, '/usr/bin/tar');
    });
  });
});
