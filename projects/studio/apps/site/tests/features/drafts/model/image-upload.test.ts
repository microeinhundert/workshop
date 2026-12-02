import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect } from 'effect';

import { ImageUpload } from '#src/features/drafts/model/image-upload.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

describe('Image uploads', () => {
  it.effect('identifies an undersized image as validation failure', () => {
    return Effect.gen(function* () {
      const upload = ImageUpload.requireImageUpload({
        data: png({
          width: 128,
        }),
        mime: 'image/png',
        role: 'scene',
      });

      const failure = yield* upload.pipe(Effect.fromResult, Effect.flip);

      assert.instanceOf(failure, ValidationError);
    });
  });
});
