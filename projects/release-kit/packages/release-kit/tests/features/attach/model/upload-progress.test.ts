import { assert, describe, it } from '@effect/vitest';
import { ByteSize, Duration, Effect } from 'effect';

import { progressLine, sentTenths } from '#src/features/attach/model/upload-progress.ts';

/**
 * One and a half gibibytes.
 */
const SIZE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1536));

describe('Upload progress', () => {
  it.effect.each<{
    readonly sent: number;
    readonly tenths: number;
  }>([
    {
      sent: 1,
      tenths: 0,
    },
    {
      sent: SIZE / 10 - 1,
      tenths: 0,
    },
    {
      sent: SIZE / 2,
      tenths: 5,
    },
    {
      sent: SIZE - 1,
      tenths: 9,
    },
    {
      sent: SIZE,
      tenths: 10,
    },
  ])('counts $tenths whole tenths once $sent bytes are sent', ({ sent, tenths }) => {
    return Effect.sync(() => {
      assert.strictEqual(
        sentTenths({
          sent,
          size: SIZE,
        }),
        tenths,
      );
    });
  });

  it.effect.each<{
    readonly elapsed: Duration.Duration;
    readonly line: string;
    readonly sent: number;
    readonly title: string;
  }>([
    {
      elapsed: Duration.seconds(30),
      line: 'Uploading widgets.dmg: 20 % (307.2 MiB of 1.5 GiB, 10.2 MiB/s, 2m left)',
      sent: SIZE / 5,
      title: 'names how much is sent, how fast and what is left',
    },
    {
      elapsed: Duration.seconds(150),
      line: 'Uploading widgets.dmg: 100 % (1.5 GiB of 1.5 GiB, 10.2 MiB/s)',
      sent: SIZE,
      title: 'names nothing left once everything is sent',
    },
    {
      elapsed: Duration.zero,
      line: 'Uploading widgets.dmg: 50 % (768 MiB of 1.5 GiB)',
      sent: SIZE / 2,
      title: 'names no pace before any time has passed',
    },
  ])('$title', ({ elapsed, line, sent }) => {
    return Effect.sync(() => {
      assert.strictEqual(
        progressLine(
          'widgets.dmg',
          {
            sent,
            size: SIZE,
          },
          elapsed,
        ),
        line,
      );
    });
  });
});
