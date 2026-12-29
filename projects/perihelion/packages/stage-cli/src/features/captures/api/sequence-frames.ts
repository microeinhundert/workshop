import { Array, Effect, FileSystem, Order, pipe, String } from 'effect';

import { SequenceTooShort } from '#src/features/captures/model/capture-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The names of the frames in a sequence's folder, its PNGs in the order of their names: the first and those after it.
 * Fails with `SequenceTooShort`, naming the folder, where it holds fewer than two.
 */
export const sequenceFrames = Effect.fn('sequenceFrames')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* fileSystem.readDirectory(folder);
  const frames = pipe(files, Array.filter(String.endsWith('.png')), Array.sort(Order.String));
  const rest = Array.drop(frames, 1);

  if (!Array.isReadonlyArrayNonEmpty(frames) || !Array.isReadonlyArrayNonEmpty(rest)) {
    return yield* SequenceTooShort.make({
      message: `${folder} holds ${counted(frames.length, 'frame')} (.png), and a sequence takes two: write one with \`npm run unreal:capture -- --sequence <frames>\`.`,
    });
  }

  return {
    first: Array.headNonEmpty(frames),
    rest,
  };
});
