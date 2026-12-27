import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Duration, Effect, Function, Option } from 'effect';

import { startedUpload, toldAfter } from '#src/features/attach/model/upload-progress.ts';

/**
 * One and a half gibibytes.
 */
const SIZE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1536));

/**
 * A piece of the file sent: when, from the start of the upload, and how many bytes are sent with it.
 */
interface Piece {
  readonly after: Duration.Duration;
  readonly sent: number;
}

/**
 * The lines told of the pieces of an upload, in turn.
 */
const linesOf = (pieces: readonly Piece[]) => {
  const [, lines] = Array.mapAccum(pieces, startedUpload(0n), (told, { after, sent }) => {
    const [line, next] = toldAfter(told, {
      name: 'widgets.dmg',
      now: Option.getOrElse(Duration.toNanos(after), Function.constant(0n)),
      progress: {
        sent,
        size: SIZE,
      },
    });

    return [next, line];
  });

  return Array.getSomes(lines);
};

describe('Upload progress', () => {
  it.effect.each<{
    readonly lines: readonly string[];
    readonly pieces: readonly Piece[];
    readonly title: string;
  }>([
    {
      lines: ['Uploading widgets.dmg: 20 % (307.2 MiB of 1.5 GiB, 10.2 MiB/s, 2m left)'],
      pieces: [
        {
          after: Duration.seconds(30),
          sent: SIZE / 5,
        },
      ],
      title: 'names how much is sent, how fast and what is left',
    },
    {
      lines: ['Uploading widgets.dmg: 100 % (1.5 GiB of 1.5 GiB, 10.2 MiB/s)'],
      pieces: [
        {
          after: Duration.seconds(150),
          sent: SIZE,
        },
      ],
      title: 'names nothing left once everything is sent',
    },
    {
      lines: ['Uploading widgets.dmg: 50 % (768 MiB of 1.5 GiB)'],
      pieces: [
        {
          after: Duration.zero,
          sent: SIZE / 2,
        },
      ],
      title: 'names no pace before any time has passed',
    },
    {
      lines: ['Uploading widgets.dmg: 50 % (768 MiB of 1.5 GiB, 768 MiB/s, 1s left)'],
      pieces: [
        {
          after: Duration.seconds(1),
          sent: SIZE / 10 - 1,
        },
        {
          after: Duration.seconds(1),
          sent: SIZE / 2,
        },
        {
          after: Duration.seconds(2),
          sent: (SIZE / 10) * 6 - 1,
        },
      ],
      title: 'says nothing of a piece that completes no further tenth',
    },
    {
      lines: ['Uploading widgets.dmg: 50 % (768 MiB of 1.5 GiB, 7.7 MiB/s, 1m 40s left)', 'Uploading widgets.dmg: 10 % (153.6 MiB of 1.5 GiB)', 'Uploading widgets.dmg: 20 % (307.2 MiB of 1.5 GiB, 30.7 MiB/s, 40s left)'],
      pieces: [
        {
          after: Duration.seconds(100),
          sent: SIZE / 2,
        },
        {
          after: Duration.seconds(200),
          sent: SIZE / 10,
        },
        {
          after: Duration.seconds(210),
          sent: SIZE / 5,
        },
      ],
      title: 'tells an upload that starts over from its first tenth, at the pace of its own time',
    },
    {
      lines: ['Uploading widgets.dmg: 100 % (1.5 GiB of 1.5 GiB, 1.5 GiB/s)', 'Uploading widgets.dmg: 100 % (1.5 GiB of 1.5 GiB)'],
      pieces: [
        {
          after: Duration.seconds(1),
          sent: SIZE,
        },
        {
          after: Duration.seconds(2),
          sent: SIZE,
        },
      ],
      title: 'tells a file sent in one piece again where its upload starts over',
    },
  ])('$title', ({ lines, pieces }) => {
    return Effect.sync(() => {
      const told = linesOf(pieces);

      assert.deepStrictEqual(told, lines);
    });
  });
});
