import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ByteSize, Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess } from 'effect/process';
import ffmpegPath from 'ffmpeg-static';

import { encodeMp4, VIDEO_SIZE_LIMIT } from '#src/features/report/api/mp4-encoding.ts';
import { checkSuccess, runTool } from '#src/shared/api/tool-run.ts';

/**
 * Records one second of a moving test pattern as WebM, the format the browser records in, at a size other than the
 * MP4 frame.
 */
const recordWebm = Effect.fnUntraced(function* (target: string) {
  const executable = yield* Effect.fromNullishOr(ffmpegPath);

  const command = ChildProcess.make(executable, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=1:size=640x360:rate=25', '-c:v', 'libvpx', target], {
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  yield* Effect.flatMap(runTool('ffmpeg', command, Duration.infinity), checkSuccess);
});

/**
 * What ffmpeg reports about a video file: its streams, codecs and frame size.
 */
const describeVideo = Effect.fnUntraced(function* (file: string) {
  const executable = yield* Effect.fromNullishOr(ffmpegPath);

  const probe = yield* runTool(
    'ffmpeg',
    ChildProcess.make(executable, ['-hide_banner', '-i', file], {
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
    Duration.infinity,
  );

  return probe.output;
});

/**
 * How long one encoding case may take. Each case runs ffmpeg twice as real processes, which takes about 3 seconds
 * alone but longer than a case's default 5 seconds while the other packages' suites load the machine.
 */
const ENCODING_TIMEOUT = 30_000;

// A live clock: the deadline of `runTool` never fires on the test clock, which a real ffmpeg of about 3 seconds would
// also warn about.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('MP4 encoding', (it) => {
  it.effect(
    'encodes a recording as a silent 1280×720 H.264 MP4 within the size limit',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const folder = yield* temporaryDirectory();
        const source = path.join(folder, 'recording.webm');
        yield* recordWebm(source);

        const target = yield* encodeMp4({
          source,
          target: path.join(folder, 'case.mp4'),
        });

        const info = yield* fileSystem.stat(target);
        const description = yield* describeVideo(target);
        assert.isTrue(ByteSize.isLessThanOrEqualTo(info.size, VIDEO_SIZE_LIMIT));
        assert.match(description, /Video: h264.*1280x720/u);
        assert.notInclude(description, 'Audio:');
      });
    },
    ENCODING_TIMEOUT,
  );

  it.effect("fails with the encoder's output when the recording cannot be read", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      const failure = yield* Effect.flip(
        encodeMp4({
          source: path.join(folder, 'missing.webm'),
          target: path.join(folder, 'case.mp4'),
        }),
      );

      assert.strictEqual(failure._tag, 'ToolFailed');
      assert.include(failure.output, 'missing.webm');
    });
  });
});
