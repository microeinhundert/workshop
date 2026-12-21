import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Option, Result } from 'effect';

import { CameraUnplaced } from '#src/shared/model/capture-failures.ts';
import { type CameraFlags, requireCameraPlacement } from '#src/shared/model/capture-request.ts';

/**
 * Flags that place a camera without the point it looks at.
 */
const HALF_A_CAMERA: CameraFlags = {
  camera: Option.some({
    across: -7.6,
    toward: 2.8,
    up: 2.1,
  }),
  focalLength: Option.none(),
  target: Option.none(),
};

describe('Capture request', () => {
  it('requireCameraPlacement fails with CameraUnplaced for a camera without its target', () => {
    assertFailure(
      requireCameraPlacement(HALF_A_CAMERA),
      CameraUnplaced.make({
        message: 'A camera placed by hand needs both --camera, where it stands, and --target, what it looks at.',
      }),
    );
  });

  it('requireCameraPlacement builds a failure of its own for every call, so no failure carries the annotations of an earlier one', () => {
    const first = requireCameraPlacement(HALF_A_CAMERA).pipe(Result.flip, Result.getOrThrow);
    const second = requireCameraPlacement(HALF_A_CAMERA).pipe(Result.flip, Result.getOrThrow);

    assert.notStrictEqual(first, second);
  });
});
