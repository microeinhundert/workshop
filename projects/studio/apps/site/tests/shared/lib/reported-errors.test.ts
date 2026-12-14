import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { HydrationChunkUnavailable } from '#src/app/ui/hydration-chunk-failures.ts';
import { ReloadMarkUnavailable } from '#src/app/ui/reload-mark-failures.ts';
import { PhotoUploadFailed } from '#src/app/ui/widget-app/photo-upload-failures.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { PhotoNotEncoded } from '#src/shared/client/photo-encoding-failures.ts';
import { exportedErrorName } from '#src/shared/lib/reported-errors.ts';

/**
 * What a failure says, as every Studio failure carries it.
 */
const FAILED = {
  cause: new Error('failed'),
  message: 'Something failed.',
};

/**
 * The tagged failures the widget reports through its error reporters.
 */
const WIDGET_FAILURE_TAGS = Array.map(
  [
    HostRequestFailed.make(FAILED),
    HydrationChunkUnavailable.make(FAILED),
    PhotoNotEncoded.make(FAILED),
    PhotoUploadFailed.make({
      chosenSize: 4_000_000,
      chosenType: 'image/heic',
      hostError: 'None',
      sentSize: 400_000,
      sentType: 'image/jpeg',
    }),
    ReloadMarkUnavailable.make(FAILED),
  ],
  (failure) => {
    return failure._tag;
  },
);

describe('exportedErrorName', () => {
  it('keeps the tag of a failure the widget reports', () => {
    assert.deepStrictEqual(Array.map(WIDGET_FAILURE_TAGS, exportedErrorName), WIDGET_FAILURE_TAGS);
  });

  it('keeps the name of a built-in error class', () => {
    assert.strictEqual(exportedErrorName('TypeError'), 'TypeError');
  });

  it('names any other error Unknown', () => {
    assert.strictEqual(exportedErrorName('user@example.com uploaded IMG_0001.HEIC'), 'Unknown');
  });
});
