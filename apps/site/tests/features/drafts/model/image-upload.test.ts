import { assert, describe, it } from '@effect/vitest';
import { ValidationError } from '@studio/shared/model/studio-failures.ts';
import { png } from '@studio/test-kit/png-images.ts';
import { Effect } from 'effect';

import { ImageUpload } from '#src/features/drafts/model/image-upload.ts';

describe('Image uploads', () => {
  it.effect('identifies an undersized image as validation failure', () => {
    return Effect.gen(function* () {
      const upload = ImageUpload.make({ data: png({ width: 128 }), mime: 'image/png', role: 'scene' });

      const failure = yield* Effect.flip(Effect.fromResult(upload));

      assert.instanceOf(failure, ValidationError);
    });
  });
});
