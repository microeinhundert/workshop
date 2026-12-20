import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Function, Option, Path, Predicate, Schema } from 'effect';

import { writeSideBySide } from '#src/features/comparison/api/side-by-side.ts';
import { pairedShots } from '#src/features/comparison/lib/shot-pairs.ts';
import { NothingPaired } from '#src/features/comparison/model/comparison-failures.ts';
import { type ComparisonLayout, comparisonLayout } from '#src/features/comparison/model/comparison-layout.ts';
import { ComparisonManifest } from '#src/features/comparison/model/comparison-manifest.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * Encodes the manifest as its file's text, indented by two spaces.
 */
const encodeManifest = Schema.encodeEffect(
  Schema.fromJsonString(ComparisonManifest, {
    space: 2,
  }),
);

/**
 * The files of a folder, none where it does not exist yet.
 */
const filesIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* absentWhenMissing(fileSystem.readDirectory(folder));

  return Option.getOrElse(files, Function.constant(Array.empty<string>()));
});

/**
 * Sets the two frames of a shot side by side into the comparison's folder, printing where.
 */
const compareShot = Effect.fnUntraced(function* (layout: ComparisonLayout, shot: string) {
  const path = yield* Path.Path;
  const output = path.join(layout.frames, `${shot}.png`);

  yield* writeSideBySide({
    output,
    reference: path.join(layout.reference, `${shot}.png`),
    shot,
    unreal: path.join(layout.unreal, `${shot}.png`),
  });
  yield* Console.log(`compared ${output}`);
});

/**
 * How many shots a count is, in words.
 */
const shotsText = (shots: readonly string[]) => {
  if (Predicate.isTupleOf(shots, 1)) {
    return '1 shot';
  }

  return `${Array.length(shots)} shots`;
};

/**
 * Prints the reference frames that have no Unreal capture yet, nothing where every one has.
 */
const reportUnpaired = (unpaired: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(unpaired)) {
    return Effect.void;
  }

  return Console.log(`no Unreal capture yet in Saved/Agent/ for ${shotsText(unpaired)}: ${Array.join(unpaired, ', ')}`);
};

/**
 * The reference frames paired with the Unreal captures by shot. Fails with `NothingPaired` where no shot has both.
 */
const pairsIn = Effect.fnUntraced(function* (layout: ComparisonLayout) {
  const reference = yield* filesIn(layout.reference);
  const unreal = yield* filesIn(layout.unreal);
  const pairs = pairedShots(reference, unreal);

  if (Array.isReadonlyArrayEmpty(pairs.paired)) {
    return yield* NothingPaired.make({
      message: 'No reference frame in Saved/Reference/frames/ has an Unreal capture of the same name in Saved/Agent/: capture the reference with `stage reference capture` and the same shots in Unreal with `stage capture --name <view>_<seconds>s`.',
    });
  }

  return pairs;
});

/**
 * Sets the paired shots side by side into the comparison's folder, emptied first so it holds this comparison only.
 */
const compareShots = Effect.fnUntraced(function* (layout: ComparisonLayout, paired: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(layout.frames, {
    force: true,
    recursive: true,
  });
  yield* fileSystem.makeDirectory(layout.frames, {
    recursive: true,
  });
  yield* Effect.forEach(
    paired,
    (shot) => {
      return compareShot(layout, shot);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Sets every reference frame (`Saved/Reference/frames/<shot>.png`) beside the Unreal capture of the same shot
 * (`Saved/Agent/<shot>.png`) into `Saved/Comparison/frames/<shot>.png`, replacing an earlier comparison, and lists the
 * paired and the unpaired shots in `Saved/Comparison/manifest.json`. Fails with `NothingPaired` where no shot has
 * both.
 */
export const compareFrames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stageProject = yield* StageProject;
  const layout = comparisonLayout(path, stageProject.root);
  const pairs = yield* pairsIn(layout);

  yield* compareShots(layout, pairs.paired);
  yield* reportUnpaired(pairs.unpaired);

  const text = yield* encodeManifest(pairs);

  yield* fileSystem.writeFileString(layout.manifest, `${text}\n`);
  yield* Console.log(`recorded ${layout.manifest}`);
});
