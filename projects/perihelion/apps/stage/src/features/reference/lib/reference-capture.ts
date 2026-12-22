import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Option, Order, Path, Schema } from 'effect';

import { openedReferencePage } from '#src/features/reference/lib/patched-page.ts';
import { unusableFiles } from '#src/features/reference/lib/unusable-files.ts';
import type { ReferencePage } from '#src/features/reference/model/reference-browser-port.ts';
import type { ReferenceLayout } from '#src/features/reference/model/reference-layout.ts';
import { type ReferenceFrame, ReferenceManifest } from '#src/features/reference/model/reference-manifest.ts';
import type { ReferenceShot } from '#src/features/reference/model/reference-shot.ts';
import { viewIndex } from '#src/features/reference/model/reference-views.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The manifest as the JSON text of its file, indented by two spaces.
 */
const ManifestText = Schema.fromJsonString(ReferenceManifest, {
  space: 2,
});

/**
 * Decodes the manifest's file.
 */
const decodeManifest = Schema.decodeEffect(ManifestText);

/**
 * Encodes the manifest as its file's text.
 */
const encodeManifest = Schema.encodeEffect(ManifestText);

/**
 * Frames in the order of the views, then of the score.
 */
const FRAME_ORDER = Order.combine(
  Order.mapInput(Order.Number, (frame: ReferenceFrame) => {
    return viewIndex(frame.view);
  }),
  Order.mapInput(Order.Number, (frame: ReferenceFrame) => {
    return frame.seconds;
  }),
);

/**
 * What a capture of the reference frames is asked for: the shots, the size of the frames and whether the browser's
 * window shows.
 */
interface ReferenceCapture {
  readonly headed: boolean;
  readonly resolution: Resolution;
  readonly shots: readonly ReferenceShot[];
}

/**
 * The failure of frames that could not be written, naming the file and why.
 */
const unwrittenFrames = unusableFiles('The reference frames could not be written');

/**
 * Captures shots of the page at a resolution into a folder: draws each shot and writes its screenshot as
 * `<shot>.png`, answering the frame's entry of the manifest.
 */
const shotCapture = (page: ReferencePage, frames: string, resolution: Resolution) => {
  return Effect.fnUntraced(function* (shot: ReferenceShot) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(frames, `${shot.name}.png`);

    yield* page.frame(viewIndex(shot.view), shot.seconds);

    const png = yield* page.screenshot;

    yield* Effect.mapError(fileSystem.writeFile(file, png), unwrittenFrames);
    yield* Console.log(`captured ${file}`);

    const frame: ReferenceFrame = {
      renderer: page.renderer,
      resolution,
      seconds: shot.seconds,
      shot: shot.name,
      view: shot.view,
    };

    return frame;
  });
};

/**
 * Writes the manifest with the frames just captured in place of the entries of the same shots, the other entries kept,
 * in the order of the views and the score.
 */
const writeManifest = Effect.fnUntraced(function* (layout: ReferenceLayout, captured: readonly ReferenceFrame[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* absentWhenMissing(fileSystem.readFileString(layout.manifest));
  const earlier = yield* Effect.transposeOption(Option.map(text, decodeManifest));

  const kept = Array.filter(
    Option.match(earlier, {
      onNone: () => {
        return Array.empty<ReferenceFrame>();
      },
      onSome: ({ frames }) => {
        return frames;
      },
    }),
    (frame) => {
      return !Array.some(captured, (recaptured) => {
        return recaptured.shot === frame.shot;
      });
    },
  );

  const encoded = yield* encodeManifest({
    frames: Array.sort([...kept, ...captured], FRAME_ORDER),
  });

  yield* fileSystem.writeFileString(layout.manifest, `${encoded}\n`);
});

/**
 * Captures the reference frames: opens a patched copy of the vendored page, draws each shot and writes its screenshot
 * to `Saved/Reference/frames/<shot>.png`, then records them in `Saved/Reference/manifest.json`. Fails with
 * `ReferenceFilesUnusable` where one of these files cannot be read or written.
 */
export const captureReference = Effect.fn('captureReference')(function* ({ headed, resolution, shots }: ReferenceCapture) {
  const fileSystem = yield* FileSystem.FileSystem;

  const { layout, page } = yield* openedReferencePage({
    headed,
    resolution,
    uncapped: false,
  });

  yield* fileSystem
    .makeDirectory(layout.frames, {
      recursive: true,
    })
    .pipe(Effect.mapError(unwrittenFrames));

  const captured = yield* Effect.forEach(shots, shotCapture(page, layout.frames, resolution), {
    concurrency: 1,
  });

  yield* Effect.mapError(writeManifest(layout, captured), unusableFiles(`The manifest of the reference frames ${layout.manifest} could not be brought up to date`));
  yield* Console.log(`recorded ${layout.manifest}`);
}, Effect.scoped);
