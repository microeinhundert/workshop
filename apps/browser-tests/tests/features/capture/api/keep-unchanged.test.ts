import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { keepUnchanged } from '#src/features/capture/api/keep-unchanged.ts';

/**
 * The files of one screenshot: the baseline's, which holds `baseline` when it is given, and the capture's.
 */
const screenshotFiles = Effect.fnUntraced(function* (baseline: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const baselineFile = path.join(folder, 'baseline.png');

  yield* Option.match(baseline, {
    onNone: () => {
      return Effect.void;
    },
    onSome: (content) => {
      return fileSystem.writeFileString(baselineFile, content);
    },
  });

  return {
    baseline: baselineFile,
    captured: path.join(folder, 'captured.png'),
  };
});

/**
 * Keeps the screenshot or takes a new one, the page matching the baseline's or not, and returns what the capture holds.
 */
const captureScreenshot = Effect.fnUntraced(function* (baseline: Option.Option<string>, matches: Effect.Effect<boolean>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* screenshotFiles(baseline);

  yield* keepUnchanged({
    ...files,
    matches,
    take: fileSystem.writeFileString(files.captured, 'new'),
  });

  return yield* fileSystem.readFileString(files.captured);
});

layer(NodeServices.layer)('Keep unchanged screenshots', (it) => {
  it.effect('copies the baseline byte for byte when the page matches it', () => {
    return Effect.gen(function* () {
      const held = yield* captureScreenshot(Option.some('baseline'), Effect.succeed(true));

      assert.strictEqual(held, 'baseline');
    });
  });

  it.effect('takes a new screenshot when the page differs from the baseline beyond the tolerance', () => {
    return Effect.gen(function* () {
      const held = yield* captureScreenshot(Option.some('baseline'), Effect.succeed(false));

      assert.strictEqual(held, 'new');
    });
  });

  it.effect('takes a new screenshot without comparing when the baseline has none', () => {
    return Effect.gen(function* () {
      const held = yield* captureScreenshot(Option.none(), Effect.die('nothing to compare with'));

      assert.strictEqual(held, 'new');
    });
  });
});
