import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { png } from '#tests/helpers/png-images.ts';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { ValidationError } from '@/shared/model/studio-failures';

describe('Image uploads', () => {
  it.effect('identifies an undersized image as validation failure', () => {
    return Effect.gen(function* () {
      const upload = ImageUpload.make({ data: png({ width: 128 }), mime: 'image/png', role: 'scene' });
      const failure = yield* Effect.flip(Effect.fromResult(upload));
      assertInstanceOf(failure, ValidationError);
    });
  });
});
