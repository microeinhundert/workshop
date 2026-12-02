import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { keepUnchanged, textDifference, textUnchanged } from '#src/features/capture/api/keep-unchanged.ts';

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

/**
 * Whether a page showing `current` still has the text of its baseline, which holds `recorded` when it is given.
 */
const unchangedFrom = Effect.fnUntraced(function* (recorded: Option.Option<string>, current: string) {
  const files = yield* screenshotFiles(recorded);

  return yield* textUnchanged(files.baseline, current);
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

  it.effect('is unchanged when the page shows the text the baseline recorded', () => {
    return Effect.gen(function* () {
      const isUnchanged = yield* unchangedFrom(Option.some('GROUP 2 images'), 'GROUP 2 images');

      assert.isTrue(isUnchanged);
    });
  });

  it.effect('has changed when the page shows other text than the baseline recorded', () => {
    return Effect.gen(function* () {
      const isUnchanged = yield* unchangedFrom(Option.some('GROUP 2 images'), 'Monday 3 images');

      assert.isFalse(isUnchanged);
    });
  });

  it.effect('is unchanged when the baseline recorded no text, which an older capture did not', () => {
    return Effect.gen(function* () {
      const isUnchanged = yield* unchangedFrom(Option.none(), 'Monday 3 images');

      assert.isTrue(isUnchanged);
    });
  });

  it.effect('reports a problem when the page shows other text than the baseline recorded', () => {
    return Effect.gen(function* () {
      const files = yield* screenshotFiles(Option.some('GROUP 2 images'));

      const problems = yield* textDifference(files.baseline, 'Monday 3 images');

      assert.deepStrictEqual(problems, ['text: the page shows other text than the one recorded beside the baseline screenshot']);
    });
  });

  it.effect('reports no problem when the page shows the recorded text or the baseline recorded none', () => {
    return Effect.gen(function* () {
      const recorded = yield* screenshotFiles(Option.some('GROUP 2 images'));
      const missing = yield* screenshotFiles(Option.none());

      const same = yield* textDifference(recorded.baseline, 'GROUP 2 images');
      const unrecorded = yield* textDifference(missing.baseline, 'Monday 3 images');

      assert.deepStrictEqual(same, []);
      assert.deepStrictEqual(unrecorded, []);
    });
  });
});
