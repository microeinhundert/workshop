import { Effect, FileSystem } from 'effect';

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
