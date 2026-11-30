import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Option, Path } from 'effect';

import { openStore, readHolder, removeEntry } from '#src/features/gate/api/gate-store.ts';
import { GATE_SERVICES } from '#tests/helpers/gate-runs.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

layer(GATE_SERVICES)('Gate store', (it) => {
  it.effect('without HARNESS_KIT_GATE_DIR the store lives in the kit’s own folder of the temporary folder, owner-only', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temporary = yield* temporaryDirectory({});

      const store = yield* openStore().pipe(
        withEnvironment({
          TMPDIR: temporary,
        }),
      );

      const info = yield* fileSystem.stat(path.dirname(store.runs));

      assert.match(store.runs, /\/harness-kit-\d+\/gates\/runs$/u);
      assert.strictEqual(path.dirname(path.dirname(path.dirname(store.runs))), temporary);
      assert.strictEqual(info.mode % 0o1000, 0o700);
    });
  });

  it.effect('a store folder that is a symbolic link is refused', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temporary = yield* temporaryDirectory({});
      const elsewhere = yield* temporaryDirectory({});
      const store = path.join(temporary, 'store');

      yield* fileSystem.symlink(elsewhere, store);

      const failure = yield* openStore().pipe(
        withEnvironment({
          HARNESS_KIT_GATE_DIR: store,
        }),
        Effect.flip,
      );

      assert.strictEqual(failure._tag, 'StateEntryRefused');
    });
  });

  it.effect('a lock that is gone has no holder, and removing it again is no failure', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const temporary = yield* temporaryDirectory({});
      const lock = path.join(temporary, 'lock');

      const holder = yield* readHolder(lock);

      yield* removeEntry(lock);

      assert.deepStrictEqual(holder, Option.none());
    });
  });
});
