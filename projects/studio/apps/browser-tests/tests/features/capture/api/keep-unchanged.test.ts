import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Function, Layer, Option, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { keepUnchanged, recordText, textDifference, textUnchanged } from '#src/features/capture/api/keep-unchanged.ts';

/**
 * The files of one screenshot: the baseline's, which holds `baseline` when it is given, and the capture's.
 */
const screenshotFiles = Effect.fnUntraced(function* (baseline: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const baselineFile = path.join(folder, 'baseline.png');

  yield* Option.match(baseline, {
    onNone: Function.constant(Effect.void),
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
 * The bytes of the screenshot the texts below are recorded with.
 */
const SCREENSHOT = 'PNG bytes';

/**
 * The SHA-256 of {@link SCREENSHOT} followed by the text `GROUP 2 images`, as `sha256sum` prints it.
 */
const GROUP_SEAL = '1e98dd28b88f6201c43dc5b38d95a3cb805a5be400cc5d20ecfc029608b2e22a';

/**
 * The problem `verify` reports for a page whose text is not the recorded one.
 */
const OTHER_TEXT = 'text: the page shows other text than the one recorded beside the baseline screenshot';

/**
 * The problem `verify` reports for a baseline screenshot without a text recorded with it.
 */
const UNSEALED = 'text: no text was recorded with the baseline screenshot as it is; capture it again';

/**
 * A baseline screenshot holding {@link SCREENSHOT} and the path of the record beside it, which holds nothing yet.
 */
const recordedScreenshot = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const screenshot = path.join(folder, 'page.390.png');

  yield* fileSystem.writeFileString(screenshot, SCREENSHOT);

  return {
    record: path.join(folder, 'page.390.txt'),
    screenshot,
  };
});

/**
 * A baseline screenshot with `GROUP 2 images` recorded beside it, as `capture` records it.
 */
const groupScreenshot = Effect.gen(function* () {
  const files = yield* recordedScreenshot;

  yield* recordText(files, 'GROUP 2 images');

  return files;
});

/**
 * A baseline screenshot whose record was edited by hand to `Monday 3 images` after `capture` recorded `GROUP 2 images`.
 */
const editedScreenshot = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* groupScreenshot;

  yield* fileSystem.writeFileString(files.record, `sha256:${GROUP_SEAL}\nMonday 3 images`);

  return files;
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('Keep unchanged screenshots', (it) => {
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

  it.effect('records the text under the SHA-256 of the screenshot followed by the text', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { record } = yield* groupScreenshot;

      const content = yield* fileSystem.readFileString(record);

      assert.strictEqual(content, `sha256:${GROUP_SEAL}\nGROUP 2 images`);
    });
  });

  it.effect('is unchanged when the page shows the text recorded with the screenshot', () => {
    return Effect.gen(function* () {
      const files = yield* groupScreenshot;

      const isUnchanged = yield* textUnchanged(files, 'GROUP 2 images');

      assert.isTrue(isUnchanged);
    });
  });

  it.effect('has changed when the page shows other text than the one recorded', () => {
    return Effect.gen(function* () {
      const files = yield* groupScreenshot;

      const isUnchanged = yield* textUnchanged(files, 'Monday 3 images');

      assert.isFalse(isUnchanged);
    });
  });

  it.effect('has changed when the recorded text was edited after the screenshot was taken, even to the text the page shows', () => {
    return Effect.gen(function* () {
      const files = yield* editedScreenshot;

      const isUnchanged = yield* textUnchanged(files, 'Monday 3 images');

      assert.isFalse(isUnchanged);
    });
  });

  it.effect('has changed when the screenshot was replaced after its text was recorded', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const files = yield* groupScreenshot;
      yield* fileSystem.writeFileString(files.screenshot, 'other PNG bytes');

      const isUnchanged = yield* textUnchanged(files, 'GROUP 2 images');

      assert.isFalse(isUnchanged);
    });
  });

  it.effect('has changed when no text was recorded beside the screenshot', () => {
    return Effect.gen(function* () {
      const files = yield* recordedScreenshot;

      const isUnchanged = yield* textUnchanged(files, 'GROUP 2 images');

      assert.isFalse(isUnchanged);
    });
  });

  it.effect('reports no problem when the page shows the text recorded with the screenshot', () => {
    return Effect.gen(function* () {
      const files = yield* groupScreenshot;

      const problems = yield* textDifference(files, 'GROUP 2 images');

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('reports a problem when the page shows other text than the one recorded', () => {
    return Effect.gen(function* () {
      const files = yield* groupScreenshot;

      const problems = yield* textDifference(files, 'Monday 3 images');

      assert.deepStrictEqual(problems, [OTHER_TEXT]);
    });
  });

  it.effect('reports a problem when the recorded text was edited after the screenshot was taken', () => {
    return Effect.gen(function* () {
      const files = yield* editedScreenshot;

      const problems = yield* textDifference(files, 'Monday 3 images');

      assert.deepStrictEqual(problems, [UNSEALED]);
    });
  });

  it.effect('reports a problem when no text was recorded beside the screenshot', () => {
    return Effect.gen(function* () {
      const files = yield* recordedScreenshot;

      const problems = yield* textDifference(files, 'GROUP 2 images');

      assert.deepStrictEqual(problems, [UNSEALED]);
    });
  });

  it.effect('reports a problem when the record lies beside no screenshot', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const files = yield* groupScreenshot;
      yield* fileSystem.remove(files.screenshot);

      const problems = yield* textDifference(files, 'GROUP 2 images');

      assert.deepStrictEqual(problems, [UNSEALED]);
    });
  });
});
