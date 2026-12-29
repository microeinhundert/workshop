import { NodeRuntime } from '@effect/platform-node';
import { Config, Effect, FileSystem, Path } from 'effect';

import { EDITOR } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { startedStandIn } from '#tests/helpers/stand-in-starts.ts';

/**
 * An app that is opened, does what its start says and ends at once: a script that waits for
 * the app that started it can only be tested with one that quits. It runs from `EDITOR_BUNDLE`
 * as build `EDITOR_VERSION`, in the folder `EDITOR_ROOT` that `standInPlaces` has made.
 */
const opened = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const bundle = yield* Config.String('EDITOR_BUNDLE');
  const root = yield* Config.String('EDITOR_ROOT');
  const version = yield* Config.String('EDITOR_VERSION');
  const from = yield* Config.String('EDITOR_FROM');
  const folder = path.join(root, 'kept');

  const { _tag } = yield* startedStandIn({
    from,
    places: {
      aside: path.join(folder, 'aside', EDITOR.bundle),
      bundle,
      folder,
      opener: path.join(root, 'open'),
      record: path.join(folder, 'hand-over'),
      root,
      staged: path.join(folder, 'versions', '1.5.0', 'content', EDITOR.bundle),
    },
    version,
  });

  yield* fileSystem.writeFileString(path.join(root, 'started'), _tag);
});

opened.pipe(Effect.provide(INSTALL_PLATFORM), NodeRuntime.runMain());
