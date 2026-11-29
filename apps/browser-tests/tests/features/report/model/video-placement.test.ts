import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { ByteSize, Option } from 'effect';

import { placeVideo } from '#src/features/report/model/video-placement.ts';

/**
 * URL of an uploaded recording.
 */
const UPLOADED = Option.some('https://github.com/user-attachments/assets/abc');

/**
 * URL of the run's artifact.
 */
const ARTIFACT = Option.some('https://github.com/o/r/actions/runs/1/artifacts/2');

describe('Video placement', () => {
  it('plays an uploaded recording within the size limit inline', () => {
    assertSome(
      placeVideo({
        artifactUrl: ARTIFACT,
        size: ByteSize.megabytes(10),
        uploadedUrl: UPLOADED,
      }),
      {
        kind: 'inline',
        url: 'https://github.com/user-attachments/assets/abc',
      },
    );
  });

  it('links an oversized recording to the artifact even when it was uploaded', () => {
    assertSome(
      placeVideo({
        artifactUrl: ARTIFACT,
        size: ByteSize.megabytes(11),
        uploadedUrl: UPLOADED,
      }),
      {
        kind: 'artifact',
        url: 'https://github.com/o/r/actions/runs/1/artifacts/2',
      },
    );
  });

  it('links a recording that was not uploaded to the artifact', () => {
    assertSome(
      placeVideo({
        artifactUrl: ARTIFACT,
        size: ByteSize.megabytes(1),
        uploadedUrl: Option.none(),
      }),
      {
        kind: 'artifact',
        url: 'https://github.com/o/r/actions/runs/1/artifacts/2',
      },
    );
  });

  it('places a recording nowhere when it is neither uploaded nor part of an artifact', () => {
    assertNone(
      placeVideo({
        artifactUrl: Option.none(),
        size: ByteSize.megabytes(1),
        uploadedUrl: Option.none(),
      }),
    );
  });
});
