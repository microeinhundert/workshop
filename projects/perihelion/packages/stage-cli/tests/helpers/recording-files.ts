import { assert } from '@effect/vitest';
import { runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Number, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { BEAT_RATE } from '#src/features/sync/model/click-track.ts';
import { wavFile } from '#src/shared/model/wav-file.ts';
import { LEAD, madeFrames, type MadeRecording, madeSound, noiseAt, shownAtExpression } from '#tests/helpers/made-recordings.ts';

/**
 * How many pixels wide and high the picture of a recording is.
 */
const PICTURE = {
  height: 18,
  width: 32,
};

/**
 * How many samples a second the sound of a recording has.
 */
const SOUND_RATE = 16_000;

/**
 * How long a recording may take to write: about 6 seconds alone.
 */
const WRITING_DEADLINE = Duration.minutes(1);

/**
 * The second from which on a recording lacks a piece of its sound of less than a
 * tenth of a second, between two clicks, as where a recorder was too busy to keep up.
 */
const LOST_SOUND = LEAD + 20 / BEAT_RATE + 0.15;

/**
 * The pixels of every frame of a recording, a byte of grey each, as noisy as a sensor in a dim room where it is a film.
 */
const pixelsOf = (made: MadeRecording) => {
  const frames = madeFrames(made);
  const pixels = PICTURE.width * PICTURE.height;
  const noise = made.isInRoom ? 12 : 0;

  return new Uint8Array(frames.length * pixels).map((_, place) => {
    const level = frames[Math.floor(place / pixels)]?.level ?? 0;

    return Number.clamp(Math.round(level + noise * noiseAt(place)), {
      maximum: 255,
      minimum: 0,
    });
  });
};

/**
 * The command that makes a file of a recording's picture and sound in its folder:
 * the picture as H.264 with each frame at its own time, and the sound as AAC.
 */
const encoding = (made: MadeRecording, folder: string, name: string) => {
  const picture = ['-f', 'rawvideo', '-pix_fmt', 'gray', '-video_size', `${PICTURE.width}x${PICTURE.height}`, '-framerate', `${made.frameRate}`, '-i', 'picture.raw'];
  const filters = ['-vf', `settb=1/600,setpts='(${shownAtExpression(made)})/TB'`, '-fps_mode', 'passthrough', '-af', `atrim=start=0.2,aselect='not(between(t,${LOST_SOUND},${LOST_SOUND + 0.06}))'`];
  const codecs = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-enc_time_base:v', '1/600', '-video_track_timescale', '600', '-c:a', 'aac'];

  return ChildProcess.make('ffmpeg', ['-v', 'error', '-xerror', ...picture, '-i', 'sound.wav', ...filters, ...codecs, name], {
    cwd: folder,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });
};

/**
 * Writes a recording as a file of its name's kind in a folder of its own and gives its path. The first
 * fifth of a second of its sound is missing, as a telephone's microphone often starts after its camera.
 */
export const writeRecording = Effect.fn('writeRecording')(function* (made: MadeRecording, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();

  yield* fileSystem.writeFile(path.join(folder, 'picture.raw'), pixelsOf(made));
  yield* fileSystem.writeFile(path.join(folder, 'sound.wav'), wavFile(madeSound(made, SOUND_RATE), SOUND_RATE));

  const { exitCode, stderr } = yield* runBoundedProcess(encoding(made, folder, name), WRITING_DEADLINE);
  assert.strictEqual(stderr, '');
  assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(0));

  return path.join(folder, name);
});
