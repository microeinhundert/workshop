import { Bytes, Effect, FileSystem, Function, Option } from 'effect';
import { Digest } from 'effect/crypto';

import { readRecord, writeRecord } from '#src/features/capture/model/screenshot-record.ts';

/**
 * What {@link keepUnchanged} needs: the screenshot of the baseline and the file the capture writes, whether the page
 * still matches the baseline's screenshot and how to take a new one.
 */
interface KeepUnchangedOptions<Failure, Requirements> {
  readonly baseline: string;
  readonly captured: string;
  readonly matches: Effect.Effect<boolean, Failure, Requirements>;
  readonly take: Effect.Effect<void, Failure, Requirements>;
}

/**
 * Puts the screenshot of a page at `captured`: the baseline's file, copied byte for byte, when the baseline has one and
 * the page `matches` it (within the tolerance `verify` holds the page to), else a new screenshot, which `take` writes.
 * A browser draws the antialiased edges of fixed layers in one of two variants at random, so a screenshot that still
 * matches keeps its file instead of changing it on every capture.
 */
export const keepUnchanged = Effect.fnUntraced(function* <Failure, Requirements>({ baseline, captured, matches, take }: KeepUnchangedOptions<Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const isKept = (yield* fileSystem.exists(baseline)) && (yield* matches);

  if (!isKept) {
    return yield* take;
  }

  return yield* fileSystem.copyFile(baseline, captured);
});

/**
 * A baseline screenshot and the record of its text beside it, `<page>.<width>.png` and `<page>.<width>.txt`.
 */
interface RecordedScreenshot {
  readonly record: string;
  readonly screenshot: string;
}

/**
 * The problem `verify` reports for a page whose text is not the one recorded with its baseline screenshot.
 */
const OTHER_TEXT = 'text: the page shows other text than the one recorded beside the baseline screenshot';

/**
 * The problem `verify` reports for a baseline screenshot without a text recorded with it as it is.
 */
const UNSEALED = 'text: no text was recorded with the baseline screenshot as it is; capture it again';

/**
 * The seal of a text recorded with a screenshot: the hexadecimal SHA-256 of the screenshot's bytes followed by the
 * text's UTF-8 bytes, so an edit of either breaks it.
 */
const sealOf = Effect.fnUntraced(function* (screenshot: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const digest = yield* Digest.Digest;
  const bytes = yield* fileSystem.readFile(screenshot);

  return yield* digest.digestHex(Digest.sha256, Bytes.concat([bytes, new TextEncoder().encode(text)]));
});

/**
 * The text recorded with the screenshot as it is: none when the screenshot or the record beside it is missing, the
 * record holds no seal, or its seal is not the one of the screenshot and the recorded text, as after either was edited
 * by hand.
 */
export const recordedText = Effect.fnUntraced(function* ({ record, screenshot }: RecordedScreenshot) {
  const fileSystem = yield* FileSystem.FileSystem;
  const hasBoth = (yield* fileSystem.exists(screenshot)) && (yield* fileSystem.exists(record));

  if (!hasBoth) {
    return Option.none<string>();
  }

  const content = yield* fileSystem.readFileString(record);
  const found = readRecord(content);

  if (Option.isNone(found)) {
    return Option.none<string>();
  }

  const seal = yield* sealOf(screenshot, found.value.text);

  return Option.some(found.value.text).pipe(Option.filter(Function.constant(seal === found.value.seal)));
});

/**
 * Records the text a page shows beside its screenshot, sealed to the screenshot's bytes.
 */
export const recordText = Effect.fnUntraced(function* ({ record, screenshot }: RecordedScreenshot, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const seal = yield* sealOf(screenshot, text);

  return yield* fileSystem.writeFileString(
    record,
    writeRecord({
      seal,
      text,
    }),
  );
});

/**
 * Whether the page shows the text recorded with its baseline screenshot as it is. The screenshot's tolerance hides a
 * changed heading on a page that is mostly one image, so a kept screenshot must also show the text the page shows now;
 * and a text edited by hand beside an old screenshot says nothing of that screenshot, so it keeps none.
 */
export const textUnchanged = Effect.fnUntraced(function* (screenshot: RecordedScreenshot, current: string) {
  const recorded = yield* recordedText(screenshot);

  return Option.contains(recorded, current);
});

/**
 * How the text a page shows differs from the one recorded with its baseline screenshot, as `verify` reports it: none
 * when it is the same, a problem when no text was recorded with the screenshot as it is or the page shows another.
 */
export const textDifference = Effect.fnUntraced(function* (screenshot: RecordedScreenshot, current: string) {
  const recorded = yield* recordedText(screenshot);

  if (Option.isNone(recorded)) {
    return [UNSEALED];
  }

  if (recorded.value !== current) {
    return [OTHER_TEXT];
  }

  return [];
});
