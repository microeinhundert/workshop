import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { ByteSize, Duration, Effect, FileSystem, Option } from 'effect';
import { ChildProcess } from 'effect/process';
import ffmpegPath from 'ffmpeg-static';

import { VIDEO_FRAME } from '#src/features/report/model/video-frame.ts';
import { checkSuccess, runTool } from '#src/shared/api/tool-run.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Largest MP4 a pull request comment plays inline for every account.
 */
export const VIDEO_SIZE_LIMIT = ByteSize.megabytes(10);

/**
 * H.264 quality settings (CRF) tried in order, from visually clean to the coarsest the codec offers; a recording is
 * re-encoded at the next one while it is over the size limit.
 */
const QUALITY_LADDER = [28, 34, 40, 46, 51];

/**
 * The frame every MP4 has, whatever the recording's own size.
 */
const FRAME = `scale=${VIDEO_FRAME.width}:${VIDEO_FRAME.height}`;

/**
 * What an encoding reads and writes.
 */
interface Encoding {
  readonly source: string;
  readonly target: string;
}

/**
 * The ffmpeg executable this package installs.
 */
const ffmpeg = Effect.fromNullishOr(ffmpegPath).pipe(
  Effect.mapError(() => {
    return ToolFailed.make({
      message: 'ffmpeg is not installed; run npm ci in the repository root.',
      output: '',
    });
  }),
);

/**
 * Encodes the recording as a silent H.264 MP4 at one quality, playable in browsers from its first bytes.
 */
const encodeAt = Effect.fnUntraced(function* ({ source, target }: Encoding, quality: number) {
  const settings = ['-vf', FRAME, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', `${quality}`, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an'];
  const executable = yield* ffmpeg;

  const command = ChildProcess.make(executable, ['-y', '-loglevel', 'error', '-i', source, ...settings, target], {
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  // No deadline of its own: the encoding takes as long as the recording, which the run's time limit bounds.
  yield* Effect.flatMap(runTool('ffmpeg', command, Duration.infinity), checkSuccess);
});

/**
 * Whether the file is within the size limit.
 */
const isWithinLimit = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.stat(file);

  return ByteSize.isLessThanOrEqualTo(info.size, VIDEO_SIZE_LIMIT);
});

/**
 * Encodes a browser recording as a 1280×720 MP4 within the size limit, lowering the quality step by step until it
 * fits.
 */
export const encodeMp4 = Effect.fn('encodeMp4')(function* (encoding: Encoding) {
  const fitting = yield* Effect.findFirst(QUALITY_LADDER, (quality) => {
    return Effect.andThen(encodeAt(encoding, quality), isWithinLimit(encoding.target));
  }).pipe(
    Effect.catchTag('PlatformError', (cause) => {
      return Effect.fail(
        ToolFailed.make({
          message: `Could not read the encoded video: ${cause.message}`,
          output: '',
        }),
      );
    }),
  );

  if (Option.isNone(fitting)) {
    return yield* ToolFailed.make({
      message: `The recording is over ${ByteSize.format(VIDEO_SIZE_LIMIT)} even at the lowest quality.`,
      output: '',
    });
  }

  return encoding.target;
});
